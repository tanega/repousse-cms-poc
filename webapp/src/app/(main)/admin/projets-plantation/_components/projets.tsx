"use client";
"use no memo";

import * as React from "react";

import Link from "next/link";

import { useLiveQuery } from "@tanstack/react-db";
import {
  type ColumnFiltersState,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  type PaginationState,
  type SortingState,
  useReactTable,
  type VisibilityState,
} from "@tanstack/react-table";
import { Plus, Search } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PUBLICATION_STATUS_LABELS, PUBLICATION_STATUSES } from "@/types/project";

import type { DeleteTarget } from "./delete-alert-dialog";
import { DeleteAlertDialog } from "./delete-alert-dialog";
import { projectCollection } from "./project-collection";
import { getProjetsColumns } from "./projets-columns";
import { ProjetsTable } from "./projets-table";

const ALL = "Tous";

type Era = "baobab" | "historique";

export function Projets() {
  const { data: rows } = useLiveQuery(projectCollection);
  // The ~250 projects imported from the spreadsheet would drown the ones made
  // in Baobab: they get their own tab (the client asked for "old" and "new").
  const [era, setEra] = React.useState<Era>("baobab");
  const historicalCount = React.useMemo(() => (rows ?? []).filter((p) => p.historical).length, [rows]);
  const data = React.useMemo(
    () => (rows ?? []).filter((p) => (era === "historique" ? p.historical : !p.historical)),
    [rows, era],
  );
  const [deleteTarget, setDeleteTarget] = React.useState<DeleteTarget | null>(null);

  const [sorting, setSorting] = React.useState<SortingState>([{ id: "name", desc: false }]);
  const [columnFilters, setColumnFilters] = React.useState<ColumnFiltersState>([]);
  const [columnVisibility] = React.useState<VisibilityState>({ search: false });
  const [pagination, setPagination] = React.useState<PaginationState>({
    pageIndex: 0,
    pageSize: 20,
  });

  function handleDelete(id: string) {
    projectCollection.delete([id]);
  }

  const handleStatutChange = React.useCallback((id: string, statut: (typeof PUBLICATION_STATUSES)[number]) => {
    projectCollection.update(id, (draft) => {
      draft.publication_status = statut;
    });
  }, []);

  const columns = React.useMemo(() => getProjetsColumns(setDeleteTarget, handleStatutChange), [handleStatutChange]);

  const table = useReactTable({
    data,
    columns,
    state: { sorting, columnFilters, columnVisibility, pagination },
    autoResetPageIndex: false,
    onSortingChange: setSorting,
    onColumnFiltersChange: setColumnFilters,
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const searchQuery = (table.getColumn("search")?.getFilterValue() as string) ?? "";
  const statutFilter = (table.getColumn("publication_status")?.getFilterValue() as string) ?? ALL;

  function onSearch(value: string) {
    table.getColumn("search")?.setFilterValue(value || undefined);
    table.setPageIndex(0);
  }

  function onStatutFilter(value: string) {
    table.getColumn("publication_status")?.setFilterValue(value === ALL ? undefined : value);
    table.setPageIndex(0);
  }

  const totalProjets = data.length;
  const filteredCount = table.getFilteredRowModel().flatRows.length;

  return (
    <>
      <Card>
        <CardHeader className="border-b has-data-[slot=card-action]:grid-cols-1 md:has-data-[slot=card-action]:grid-cols-[1fr_auto]">
          <CardTitle className="text-xl leading-none">Projets de plantation</CardTitle>
          <CardDescription className="max-w-sm leading-snug">
            {era === "historique"
              ? "Importés du tableur de l'association, avant Baobab. Leurs porteurs les retrouvent en se connectant avec la même adresse e-mail."
              : `${totalProjets} projet${totalProjets > 1 ? "s" : ""} · Privé → Public`}
          </CardDescription>
          <CardAction className="col-start-1 row-start-auto flex w-full flex-wrap justify-start gap-2 md:col-start-2 md:row-span-2 md:row-start-1 md:w-auto md:flex-nowrap md:justify-end md:justify-self-end">
            <InputGroup className="h-7 w-full md:w-64">
              <InputGroupAddon align="inline-start">
                <Search className="size-3.5" />
              </InputGroupAddon>
              <InputGroupInput
                className="h-7"
                placeholder="Rechercher un projet…"
                value={searchQuery}
                onChange={(e) => onSearch(e.target.value)}
              />
            </InputGroup>
            <Button size="sm" asChild>
              <Link href="/admin/projets-plantation/nouveau">
                <Plus />
                Créer un projet
              </Link>
            </Button>
          </CardAction>
        </CardHeader>

        <CardContent className="px-0">
          <Tabs
            value={era}
            onValueChange={(value) => {
              setEra(value as Era);
              table.setPageIndex(0);
            }}
            className="gap-4"
          >
            <TabsList className="mx-4">
              <TabsTrigger value="baobab">Sur Baobab ({(rows?.length ?? 0) - historicalCount})</TabsTrigger>
              <TabsTrigger value="historique">Avant Baobab ({historicalCount})</TabsTrigger>
            </TabsList>
            <TabsContent value={era} className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3 px-4">
                <Select value={statutFilter} onValueChange={onStatutFilter}>
                  <SelectTrigger size="sm">
                    <span className="text-muted-foreground">Statut :</span>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent position="popper" align="start">
                    <SelectGroup>
                      <SelectItem value={ALL}>Tous</SelectItem>
                      {PUBLICATION_STATUSES.map((s) => (
                        <SelectItem key={s} value={s}>
                          {PUBLICATION_STATUS_LABELS[s]}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>

                {(searchQuery || statutFilter !== ALL) && (
                  <span className="text-muted-foreground text-xs tabular-nums">
                    {filteredCount} résultat{filteredCount > 1 ? "s" : ""}
                  </span>
                )}
              </div>

              <ProjetsTable table={table} />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <DeleteAlertDialog target={deleteTarget} onClose={() => setDeleteTarget(null)} onConfirm={handleDelete} />
    </>
  );
}

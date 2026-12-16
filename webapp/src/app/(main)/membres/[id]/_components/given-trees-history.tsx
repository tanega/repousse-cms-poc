import { Gift } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { GivenTreeEntry } from "@/lib/api/members";

const dateFormat = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric" });

function where(entry: GivenTreeEntry): string {
  if (entry.kind === "direct") {
    return entry.project_name ? `Donné au projet « ${entry.project_name} »` : "Donné à un projet";
  }
  return entry.handed_over ? "Déposé à la Clé des Champs, remis à un adoptant" : "Déposé à la Clé des Champs";
}

/**
 * Every tree a host family passed on, as the association asked: shown to the
 * family and to the team, never to other members.
 */
export function GivenTreesHistory({ entries, isOwnProfile }: { entries: GivenTreeEntry[]; isOwnProfile: boolean }) {
  const total = entries.reduce((sum, entry) => sum + entry.quantity, 0);

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Gift aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
          {isOwnProfile ? "Les arbres que vous avez donnés" : "Arbres donnés"}
        </CardTitle>
        {entries.length > 0 && (
          <p className="text-muted-foreground text-sm">
            {total} arbre{total > 1 ? "s" : ""} au total.
            {isOwnProfile && " Merci !"}
          </p>
        )}
      </CardHeader>
      <CardContent>
        {entries.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Aucun arbre donné pour l'instant. Les dépôts à la Clé des Champs et les dons directs à un projet
            apparaîtront ici.
          </p>
        ) : (
          <ul className="divide-y">
            {entries.map((entry) => (
              <li key={entry.id} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2.5">
                <span className="min-w-0">
                  <span className="font-medium">
                    {entry.quantity} {entry.common_name ?? "arbre"}
                  </span>
                  <span className="block text-muted-foreground text-sm">{where(entry)}</span>
                </span>
                <time dateTime={entry.date} className="shrink-0 text-muted-foreground text-sm">
                  {dateFormat.format(new Date(`${entry.date}T12:00:00`))}
                </time>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

"use client";

import { useRef, useState } from "react";

import { FileText, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import {
  type AcademyAttachment,
  type AcademySlug,
  deleteAcademyAttachment,
  formatFileSize,
  uploadAcademyAttachment,
} from "@/lib/api/academy";

const ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.odt,.ods,.odp,.jpg,.jpeg,.png,.webp,.gif";

/** The documents members can open under one help page. */
export function AttachmentsEditor({
  slug,
  attachments,
  onChange,
}: {
  slug: AcademySlug;
  attachments: AcademyAttachment[];
  onChange: (attachments: AcademyAttachment[]) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    const added: AcademyAttachment[] = [];
    for (const file of Array.from(files)) {
      try {
        added.push(await uploadAcademyAttachment(slug, file));
      } catch (err) {
        toast.error(`${file.name} : ${err instanceof Error ? err.message : "échec de l'envoi."}`);
      }
    }
    if (added.length > 0) {
      onChange([...attachments, ...added]);
      toast.success(added.length > 1 ? `${added.length} documents ajoutés.` : "Document ajouté.");
    }
    setUploading(false);
    if (input.current) input.current.value = "";
  }

  async function remove(attachment: AcademyAttachment) {
    try {
      await deleteAcademyAttachment(attachment.id);
      onChange(attachments.filter((a) => a.id !== attachment.id));
      toast.success("Document retiré.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Échec de la suppression.");
    }
  }

  return (
    <div className="space-y-3">
      <div>
        <p className="font-medium text-sm">Documents</p>
        <p className="text-muted-foreground text-sm">
          PDF, Word, Excel, PowerPoint, LibreOffice ou image, 15 Mo maximum.
        </p>
      </div>
      {attachments.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {attachments.map((attachment) => (
            <li key={attachment.id} className="flex items-center gap-3 px-3 py-2">
              <FileText aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
              <a
                href={attachment.url}
                target="_blank"
                rel="noopener noreferrer"
                className="min-w-0 flex-1 break-words text-sm underline-offset-4 hover:underline"
              >
                {attachment.name}
              </a>
              <span className="text-muted-foreground text-xs tabular-nums">{formatFileSize(attachment.size)}</span>
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="ghost" size="sm">
                    <Trash2 aria-hidden="true" />
                    Retirer
                    <span className="sr-only"> {attachment.name}</span>
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Retirer « {attachment.name} » ?</AlertDialogTitle>
                    <AlertDialogDescription>
                      Les membres ne pourront plus l'ouvrir. Gardez-en une copie si vous en avez besoin.
                    </AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Garder le document</AlertDialogCancel>
                    <AlertDialogAction onClick={() => remove(attachment)}>Retirer</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </li>
          ))}
        </ul>
      )}
      <input
        ref={input}
        id={`${slug}-documents`}
        type="file"
        multiple
        accept={ACCEPT}
        className="sr-only"
        onChange={(event) => upload(event.target.files)}
      />
      <Button type="button" variant="outline" disabled={uploading} onClick={() => input.current?.click()}>
        <Upload aria-hidden="true" />
        {uploading ? "Envoi en cours…" : "Ajouter un document"}
      </Button>
    </div>
  );
}

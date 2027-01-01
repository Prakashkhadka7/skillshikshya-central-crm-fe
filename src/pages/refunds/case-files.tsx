import { FileText, Paperclip, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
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
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useAddRefundFile, useRemoveRefundFile } from "@/hooks/use-refunds";
import { apiErrorMessage } from "@/lib/api";
import { formatDateTime } from "@/lib/leads-format";
import { uploadService } from "@/services/upload.service";
import type { ApiRefundCase, ApiRefundFile } from "@/types/refunds";

/** The case's files (refund form, bank details…); whoever can work an open case adds or removes them. */
export function CaseFiles({ rc }: { rc: ApiRefundCase }) {
  const canWork = rc.can_work && rc.status === "open";
  const add = useAddRefundFile(rc.id);
  const remove = useRemoveRefundFile(rc.id);
  const input = useRef<HTMLInputElement | null>(null);
  const [name, setName] = useState("");
  const [uploading, setUploading] = useState(false);
  const [removing, setRemoving] = useState<ApiRefundFile | null>(null);

  async function pick(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    let uploaded = false;
    try {
      const up = await uploadService.upload(file, "refunds");
      uploaded = true;
      await add.mutateAsync({ file: up.url, name: name.trim() || up.filename || file.name });
      setName("");
    } catch (e) {
      // useAddRefundFile toasts its own errors; this one is the upload's.
      if (!uploaded) toast.error(apiErrorMessage(e, "Could not upload the file"));
    } finally {
      setUploading(false);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <Card className="gap-0 p-0">
      <div className="border-b px-5 py-3">
        <h2 className="font-semibold">
          Files <span className="text-muted-foreground font-normal">· {rc.files.length}</span>
        </h2>
      </div>
      <div className="space-y-3 px-5 py-3">
        {rc.files.length === 0 ? (
          <p className="text-muted-foreground text-sm">No files.</p>
        ) : (
          <ul className="divide-border divide-y">
            {rc.files.map((f) => (
              <li key={f.id} className="flex items-center justify-between gap-2 py-2">
                <a
                  href={f.file}
                  target="_blank"
                  rel="noreferrer"
                  className="flex min-w-0 items-center gap-2 text-sm font-medium hover:underline"
                >
                  <FileText className="text-muted-foreground size-4 shrink-0" />
                  <span className="truncate">{f.name || "File"}</span>
                </a>
                <div className="flex shrink-0 items-center gap-1">
                  <span className="text-muted-foreground hidden text-xs sm:inline">
                    {f.uploaded_by_name ? `${f.uploaded_by_name} · ` : ""}
                    {formatDateTime(f.uploaded_at)}
                  </span>
                  {canWork && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-muted-foreground hover:text-destructive size-8"
                      aria-label={`Remove ${f.name || "file"}`}
                      title="Remove file"
                      onClick={() => setRemoving(f)}
                    >
                      <Trash2 />
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
        {canWork && (
          <div className="flex flex-wrap items-center gap-2">
            <Input
              className="h-8 max-w-52 flex-1"
              placeholder="Name (optional)"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <input ref={input} type="file" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
            <Button size="sm" variant="outline" loading={uploading} disabled={uploading} onClick={() => input.current?.click()}>
              <Paperclip /> Add file
            </Button>
          </div>
        )}
      </div>

      <AlertDialog open={removing != null} onOpenChange={(o) => !o && setRemoving(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove {removing?.name || "this file"}?</AlertDialogTitle>
            <AlertDialogDescription>It is taken off the case.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Back</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-white"
              disabled={remove.isPending}
              onClick={() => removing && remove.mutate(removing.id, { onSuccess: () => setRemoving(null) })}
            >
              Remove file
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

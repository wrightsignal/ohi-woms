"use client";

import { useActionState } from "react";
import { CloudUpload, Trash2, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useActionResult } from "@/components/forms/form-kit";
import { useUploadQueue } from "@/components/upload-queue/use-queue";
import type { ActionState } from "@/lib/forms";
import { sameTarget, type LogTarget } from "@/lib/log-target";
import { discard } from "@/lib/upload-queue/queue";
import { deleteAttachment, deleteDailyLog } from "../log-actions";

/** Logs and files from this phone that haven't reached the server yet. */
export function PendingUploads({ target }: { target: LogTarget }) {
  const queue = useUploadQueue().filter((i) => sameTarget(i.target, target));
  if (queue.length === 0) return null;

  return (
    <div className="flex flex-col gap-2">
      {queue.map((item) => {
        const left = item.files.filter((f) => !f.done).length;
        return (
          <div
            key={item.id}
            className={`flex items-start gap-3 rounded-lg border border-dashed p-3 text-sm ${item.failed ? "border-destructive/50 bg-destructive/5" : "bg-muted/40"}`}
          >
            {item.failed ? (
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-destructive" />
            ) : (
              <CloudUpload className="mt-0.5 size-4 shrink-0 animate-pulse text-blue-700" />
            )}
            <div className="min-w-0 flex-1">
              <p className="font-medium">
                {item.failed ? `Couldn't upload: ${item.failed}` : "Waiting to upload"}
                {left > 0 && ` · ${left} file${left === 1 ? "" : "s"}`}
              </p>
              {item.log?.body && <p className="line-clamp-2 whitespace-pre-line text-muted-foreground">{item.log.body}</p>}
            </div>
            {item.failed && (
              <Button size="sm" variant="ghost" onClick={() => void discard(item.id)}>
                Discard
              </Button>
            )}
          </div>
        );
      })}
    </div>
  );
}

export function DeleteLogButton({ id }: { id: string }) {
  const [state, formAction, pending] = useActionState(deleteDailyLog, {} as ActionState);
  useActionResult(state, undefined, { toastErrors: true });
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!window.confirm("Delete this log? Its photos stay in Files.")) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="ghost" size="icon-sm" aria-label="Delete log" disabled={pending}>
        <Trash2 className="text-muted-foreground" />
      </Button>
    </form>
  );
}

export function DeleteFileButton({ id, name }: { id: string; name: string }) {
  const [state, formAction, pending] = useActionState(deleteAttachment, {} as ActionState);
  useActionResult(state, undefined, { toastErrors: true });
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!window.confirm(`Remove ${name}?`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <Button
        type="submit"
        variant="secondary"
        size="icon-xs"
        className="absolute top-1 right-1 opacity-80"
        aria-label={`Remove ${name}`}
        disabled={pending}
      >
        <Trash2 />
      </Button>
    </form>
  );
}

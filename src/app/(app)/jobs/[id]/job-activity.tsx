import { FileText } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { CurrentUser } from "@/lib/auth";
import { isStaff } from "@/lib/auth";
import { formatDate, formatTime } from "@/lib/format";
import type { LogTarget } from "@/lib/log-target";
import { splitMentions } from "@/lib/mentions";
import { createClient } from "@/lib/supabase/server";
import { AddFiles, LogComposer } from "./log-composer";
import { DeleteFileButton, DeleteLogButton, PendingUploads } from "./log-items";

const SIGNED_URL_SECONDS = 60 * 60;

type FileView = {
  id: string;
  name: string;
  url: string | null;
  isImage: boolean;
  uploadedBy: string;
};

function FileTile({ file, canDelete }: { file: FileView; canDelete: boolean }) {
  return (
    <div className="relative">
      <a
        href={file.url ?? undefined}
        target="_blank"
        rel="noreferrer"
        className="block"
        title={file.name}
      >
        {file.isImage && file.url ? (
          // eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL; next/image can't cache it
          <img
            src={file.url}
            alt={file.name}
            loading="lazy"
            className="aspect-square w-full rounded-md border object-cover"
          />
        ) : (
          <div className="flex aspect-square w-full flex-col items-center justify-center gap-1 rounded-md border p-2 text-center text-xs break-all">
            <FileText className="size-6 shrink-0" />
            <span className="line-clamp-3">{file.name}</span>
          </div>
        )}
      </a>
      {canDelete && <DeleteFileButton id={file.id} name={file.name} />}
    </div>
  );
}

/** Daily logs and files for one service call or project. */
export async function JobActivity({
  target,
  user,
  show = "both",
}: {
  target: LogTarget;
  user: CurrentUser;
  /** The project page shows logs and files in separate sections. */
  show?: "both" | "logs" | "files";
}) {
  const supabase = await createClient();
  const staff = isStaff(user.role);
  const column = target.kind === "project" ? "project_id" : "service_call_id";

  const [{ data: logs }, { data: files }, { data: people }] = await Promise.all(
    [
      supabase
        .from("daily_logs")
        .select(
          "id, log_date, body, created_at, author_id, author:profiles!daily_logs_author_id_fkey(full_name)",
        )
        .eq(column, target.id)
        .order("log_date", { ascending: false })
        .order("created_at", { ascending: false }),
      supabase
        .from("attachments")
        .select(
          "id, daily_log_id, storage_path, file_name, content_type, uploaded_by, created_at",
        )
        .eq(column, target.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("profiles")
        .select("id, full_name")
        .eq("active", true)
        .order("full_name"),
    ],
  );

  const paths = (files ?? []).map((f) => f.storage_path);
  const { data: signed } = paths.length
    ? await supabase.storage
        .from("job-files")
        .createSignedUrls(paths, SIGNED_URL_SECONDS)
    : { data: [] };
  const urlByPath = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));

  const fileViews: (FileView & { logId: string | null })[] = (files ?? []).map(
    (f) => ({
      id: f.id,
      name: f.file_name,
      url: urlByPath.get(f.storage_path) ?? null,
      isImage: Boolean(f.content_type?.startsWith("image/")),
      uploadedBy: f.uploaded_by,
      logId: f.daily_log_id,
    }),
  );

  const personList = (people ?? []).map((p) => ({
    id: p.id,
    name: p.full_name,
  }));
  const names = personList.map((p) => p.name);
  const canDeleteFile = (f: FileView) => staff || f.uploadedBy === user.id;

  return (
    <>
      {show !== "files" && (
        <Card>
          <CardHeader>
            <CardTitle>Daily logs</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <LogComposer target={target} people={personList} />
            <PendingUploads target={target} />
            {(logs ?? []).length === 0 && (
              <p className="text-sm text-muted-foreground">No logs yet.</p>
            )}
            <div className="flex flex-col divide-y">
              {(logs ?? []).map((log) => {
                const photos = fileViews.filter((f) => f.logId === log.id);
                return (
                  <article
                    key={log.id}
                    className="flex flex-col gap-2 py-3 first:pt-0"
                  >
                    <header className="flex items-center gap-2 text-sm">
                      <span className="font-medium">
                        {log.author?.full_name}
                      </span>
                      <span className="text-muted-foreground">
                        {formatDate(log.log_date)} ·{" "}
                        {formatTime(log.created_at)}
                      </span>
                      {(staff || log.author_id === user.id) && (
                        <div className="ml-auto">
                          <DeleteLogButton id={log.id} />
                        </div>
                      )}
                    </header>
                    {log.body && (
                      <p className="text-sm whitespace-pre-line">
                        {splitMentions(log.body, names).map((seg, i) =>
                          seg.mention ? (
                            <strong key={i} className="text-blue-700">
                              {seg.text}
                            </strong>
                          ) : (
                            <span key={i}>{seg.text}</span>
                          ),
                        )}
                      </p>
                    )}
                    {photos.length > 0 && (
                      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6">
                        {photos.map((f) => (
                          <FileTile
                            key={f.id}
                            file={f}
                            canDelete={canDeleteFile(f)}
                          />
                        ))}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {show !== "logs" && (
        <Card>
          <CardHeader>
            <CardTitle>Files ({fileViews.length})</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <AddFiles target={target} />
            {fileViews.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Photos and documents for this job will show here.
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-6">
                {fileViews.map((f) => (
                  <FileTile key={f.id} file={f} canDelete={canDeleteFile(f)} />
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </>
  );
}

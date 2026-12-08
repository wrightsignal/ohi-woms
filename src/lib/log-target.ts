/** What a daily log or file belongs to: a service call or a commercial project. */
export type LogTarget = { kind: "service_call" | "project"; id: string };

/** Folder in the job-files bucket. Storage access rules check this prefix. */
export function storagePrefix(target: LogTarget): string {
  return `${target.kind === "project" ? "projects" : "service-calls"}/${target.id}/`;
}

/** Database columns for an insert into daily_logs or attachments. */
export function ownerColumns(target: LogTarget): { service_call_id: string | null; project_id: string | null } {
  return target.kind === "project"
    ? { service_call_id: null, project_id: target.id }
    : { service_call_id: target.id, project_id: null };
}

/** App page for the job or project. */
export function targetHref(target: LogTarget): string {
  return target.kind === "project" ? `/projects/${target.id}` : `/jobs/${target.id}`;
}

export function sameTarget(a: LogTarget, b: LogTarget): boolean {
  return a.kind === b.kind && a.id === b.id;
}

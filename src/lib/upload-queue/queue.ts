"use client";

import { createDailyLog, recordAttachment, type QueueResult } from "@/app/(app)/jobs/log-actions";
import { storagePrefix, type LogTarget } from "@/lib/log-target";
import { createClient } from "@/lib/supabase/client";
import { idbAll, idbDelete, idbPut } from "./idb";
import { safeFileName } from "./files";
import { singleFlight } from "./single-flight";

/**
 * The upload queue: daily logs and files are saved on the phone first, then sent
 * when there's signal. Each item keeps its progress, so a retry picks up where the
 * last try stopped. Ids are made here, so the server can spot repeats.
 */

export type QueuedFile = { id: string; name: string; type: string; size: number; blob: Blob; done: boolean };

export type QueueItem = {
  id: string; // also the daily log id when there's a log
  target: LogTarget;
  log: { body: string; logDate: string; saved: boolean } | null;
  files: QueuedFile[];
  createdAt: number;
  /** Set when the server refused for good (e.g. taken off the job); the user can discard. */
  failed?: string;
};

/** What the UI shows (no file contents). */
export type QueueItemSummary = Omit<QueueItem, "files"> & {
  files: { id: string; name: string; type: string; done: boolean }[];
};

/** Items saved on a phone before projects existed only knew their service call. */
type LegacyQueueItem = Omit<QueueItem, "target"> & { serviceCallId: string };

function upgrade(item: QueueItem | LegacyQueueItem): QueueItem {
  if ("target" in item && item.target) return item;
  const { serviceCallId, ...rest } = item as LegacyQueueItem;
  return { ...rest, target: { kind: "service_call", id: serviceCallId } };
}

let items: QueueItem[] = [];
let snapshot: QueueItemSummary[] = [];
let loaded = false;
const listeners = new Set<() => void>();
let onItemDone: (() => void) | null = null;

function publish() {
  snapshot = items
    .map((i) => ({ ...i, files: i.files.map(({ id, name, type, done }) => ({ id, name, type, done })) }))
    .sort((a, b) => b.createdAt - a.createdAt);
  listeners.forEach((l) => l());
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const getSnapshot = () => snapshot;
const EMPTY: QueueItemSummary[] = [];
export const getServerSnapshot = () => EMPTY;

/** Called once by the app shell: load saved items and tell us how to refresh the page. */
export async function startQueue(refreshPage: () => void) {
  onItemDone = refreshPage;
  if (!loaded) {
    loaded = true;
    try {
      items = (await idbAll<QueueItem | LegacyQueueItem>()).map(upgrade);
    } catch {
      items = [];
    }
    publish();
  }
  void processQueue();
}

export async function enqueue(item: Omit<QueueItem, "createdAt">) {
  const full: QueueItem = { ...item, createdAt: Date.now() };
  items = [...items.filter((i) => i.id !== full.id), full];
  publish();
  try {
    await idbPut(full);
  } catch {
    // Private browsing can block storage. The item still sends from memory while the app is open.
  }
  void processQueue();
}

export async function discard(id: string) {
  items = items.filter((i) => i.id !== id);
  publish();
  await idbDelete(id).catch(() => {});
}

async function save(item: QueueItem) {
  items = items.map((i) => (i.id === item.id ? item : i));
  publish();
  await idbPut(item).catch(() => {});
}

/** Sends everything that's waiting. Safe to call often; only one run happens at a time. */
export const processQueue = singleFlight(runQueue);

async function runQueue() {
  for (const item of [...items]) {
    if (item.failed) continue;
    if (typeof navigator !== "undefined" && !navigator.onLine) break;
    const finished = await sendItem(item);
    if (finished) {
      await discard(item.id);
      onItemDone?.();
    }
  }
}

/** Returns true when the whole item is saved on the server. */
async function sendItem(original: QueueItem): Promise<boolean> {
  let item = original;
  try {
    if (item.log && !item.log.saved) {
      const result = await createDailyLog({
        id: item.id,
        target: item.target,
        body: item.log.body,
        logDate: item.log.logDate,
      });
      if (!(await handle(item, result))) return false;
      item = { ...item, log: { ...item.log, saved: true } };
      await save(item);
    }

    const supabase = createClient();
    for (const file of item.files) {
      if (file.done) continue;
      const path = `${storagePrefix(item.target)}${file.id}-${safeFileName(file.name)}`;
      const { error } = await supabase.storage
        .from("job-files")
        .upload(path, file.blob, { contentType: file.type, upsert: false });
      // "Already exists" means an earlier try got this far.
      if (error && !/exist|duplicate/i.test(error.message)) return false;

      const result = await recordAttachment({
        id: file.id,
        target: item.target,
        dailyLogId: item.log ? item.id : null,
        path,
        fileName: file.name,
        contentType: file.type,
        size: file.size,
      });
      if (!(await handle(item, result))) return false;
      item = { ...item, files: item.files.map((f) => (f.id === file.id ? { ...f, done: true } : f)) };
      await save(item);
    }
    return true;
  } catch {
    return false; // offline or server unreachable: try again later
  }
}

async function handle(item: QueueItem, result: QueueResult): Promise<boolean> {
  if (result.ok) return true;
  if (!result.retry) await save({ ...item, failed: result.error });
  return false;
}

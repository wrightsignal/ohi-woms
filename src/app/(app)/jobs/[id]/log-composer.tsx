"use client";

import { useMemo, useRef, useState } from "react";
import { Camera, FileText, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ohiToday } from "@/lib/format";
import type { LogTarget } from "@/lib/log-target";
import { mentionQueryAt } from "@/lib/mentions";
import { enqueue } from "@/lib/upload-queue/queue";
import { prepareFile } from "@/lib/upload-queue/files";

type Person = { id: string; name: string };
type Picked = { key: string; file: File; preview: string | null };

const MAX_FILES = 20;

/** Pick photos/documents and show previews. Shared by the log composer and the Files section. */
function useFilePicker() {
  const [picked, setPicked] = useState<Picked[]>([]);

  function add(list: FileList | null) {
    if (!list) return;
    const next = [...list].map((file) => ({
      key: crypto.randomUUID(),
      file,
      preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : null,
    }));
    setPicked((p) => [...p, ...next].slice(0, MAX_FILES));
  }

  function remove(key: string) {
    setPicked((p) => {
      const gone = p.find((x) => x.key === key);
      if (gone?.preview) URL.revokeObjectURL(gone.preview);
      return p.filter((x) => x.key !== key);
    });
  }

  function clear() {
    picked.forEach((p) => p.preview && URL.revokeObjectURL(p.preview));
    setPicked([]);
  }

  return { picked, add, remove, clear };
}

async function toQueuedFiles(picked: Picked[]) {
  return Promise.all(
    picked.map(async ({ file }) => {
      const { blob, name, type } = await prepareFile(file);
      return { id: crypto.randomUUID(), name, type, size: blob.size, blob, done: false };
    }),
  );
}

function PickedFiles({ picked, onRemove }: { picked: Picked[]; onRemove: (key: string) => void }) {
  if (picked.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {picked.map((p) => (
        <div key={p.key} className="relative">
          {p.preview ? (
            // eslint-disable-next-line @next/next/no-img-element -- local blob preview
            <img src={p.preview} alt={p.file.name} className="size-20 rounded-md border object-cover" />
          ) : (
            <div className="flex size-20 flex-col items-center justify-center gap-1 rounded-md border p-1 text-center text-[10px] break-all">
              <FileText className="size-5 shrink-0" />
              <span className="line-clamp-2">{p.file.name}</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => onRemove(p.key)}
            className="absolute -top-2 -right-2 rounded-full border bg-background p-0.5 shadow"
            aria-label={`Remove ${p.file.name}`}
          >
            <X className="size-3.5" />
          </button>
        </div>
      ))}
    </div>
  );
}

function AttachButtons({ onFiles }: { onFiles: (files: FileList | null) => void }) {
  const photoRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <>
      <input
        ref={photoRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          onFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={fileRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => {
          onFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <Button type="button" variant="outline" size="lg" onClick={() => photoRef.current?.click()}>
        <Camera /> Photos
      </Button>
      <Button type="button" variant="outline" size="lg" onClick={() => fileRef.current?.click()}>
        <Paperclip /> File
      </Button>
    </>
  );
}

export function LogComposer({ target, people }: { target: LogTarget; people: Person[] }) {
  const [body, setBody] = useState("");
  const [cursor, setCursor] = useState(0);
  const [busy, setBusy] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const { picked, add, remove, clear } = useFilePicker();

  const query = mentionQueryAt(body, cursor);
  const suggestions = useMemo(() => {
    if (!query) return [];
    const q = query.query.toLowerCase();
    return people.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 6);
  }, [query, people]);

  function pickMention(person: Person) {
    if (!query) return;
    const before = body.slice(0, query.start);
    const after = body.slice(cursor);
    const inserted = `@${person.name} `;
    const next = before + inserted + after;
    setBody(next);
    const pos = before.length + inserted.length;
    setCursor(pos);
    requestAnimationFrame(() => {
      textRef.current?.focus();
      textRef.current?.setSelectionRange(pos, pos);
    });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim() && picked.length === 0) return;
    setBusy(true);
    try {
      const files = await toQueuedFiles(picked);
      await enqueue({
        id: crypto.randomUUID(),
        target,
        log: { body: body.trim(), logDate: ohiToday(), saved: false },
        files,
      });
      setBody("");
      setCursor(0);
      clear();
      if (!navigator.onLine) toast.info("No signal. Your log is saved on this phone and will upload when you're back online.");
    } catch {
      toast.error("Couldn't add that log. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <div className="relative">
        <Textarea
          ref={textRef}
          value={body}
          onChange={(e) => {
            setBody(e.target.value);
            setCursor(e.target.selectionStart);
          }}
          onSelect={(e) => setCursor(e.currentTarget.selectionStart)}
          placeholder="What got done today? Type @ to tag someone."
          rows={3}
          className="text-base"
          aria-label="Daily log"
        />
        {suggestions.length > 0 && (
          <ul className="absolute z-10 mt-1 w-64 overflow-hidden rounded-lg border bg-popover shadow-md" role="listbox">
            {suggestions.map((p) => (
              <li key={p.id}>
                <button
                  type="button"
                  className="w-full px-3 py-2 text-left text-sm hover:bg-accent"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pickMention(p)}
                >
                  @{p.name}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <PickedFiles picked={picked} onRemove={remove} />
      <div className="flex flex-wrap gap-2">
        <AttachButtons onFiles={add} />
        <Button type="submit" size="lg" className="ml-auto" disabled={busy || (!body.trim() && picked.length === 0)}>
          {busy ? "Adding…" : "Add log"}
        </Button>
      </div>
    </form>
  );
}

/** Add photos or documents to the job or project without writing a log. */
export function AddFiles({ target }: { target: LogTarget }) {
  const [busy, setBusy] = useState(false);
  const { picked, add, remove, clear } = useFilePicker();

  async function upload() {
    setBusy(true);
    try {
      await enqueue({ id: crypto.randomUUID(), target, log: null, files: await toQueuedFiles(picked) });
      clear();
    } catch {
      toast.error("Couldn't add those files. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <PickedFiles picked={picked} onRemove={remove} />
      <div className="flex flex-wrap gap-2">
        <AttachButtons onFiles={add} />
        {picked.length > 0 && (
          <Button type="button" size="lg" onClick={upload} disabled={busy}>
            {busy ? "Adding…" : `Upload ${picked.length}`}
          </Button>
        )}
      </div>
    </div>
  );
}

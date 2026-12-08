"use client";

import { startTransition, useActionState, useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormError, SubmitButton, useActionResult, useCloseSheet } from "@/components/forms/form-kit";
import { LineItems, type EditorLine } from "@/components/forms/line-items";
import { CO_BUCKET } from "@/lib/buckets";
import type { ActionState } from "@/lib/forms";
import { createClient } from "@/lib/supabase/client";
import { safeFileName } from "@/lib/upload-queue/files";
import { deleteChangeOrder, saveChangeOrder, saveChangeOrderDetails, setChangeOrderStatus } from "./actions";

const empty: ActionState = {};

/** Create a change order, or edit a draft or sent one. Built like a quote: free-text lines. */
export function ChangeOrderEditor({
  projectId,
  changeOrderId,
  defaults,
}: {
  projectId: string;
  changeOrderId?: string;
  defaults: { description: string; gcCoNumber: string; dueDate: string; scope: string; notes: string; lines: EditorLine[] };
}) {
  const [state, formAction, pending] = useActionState(saveChangeOrder, empty);
  useActionResult(state);
  return (
    <form action={formAction} className="flex flex-col gap-5">
      <input type="hidden" name="project_id" value={projectId} />
      {changeOrderId && <input type="hidden" name="change_order_id" value={changeOrderId} />}

      <Field label="Description" htmlFor="description" hint="Short summary, e.g. “Add 4 receptacles in break room”.">
        <Input id="description" name="description" defaultValue={defaults.description} required />
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="GC CO #" htmlFor="gc_co_number" hint="The GC's own number, if they gave one.">
          <Input id="gc_co_number" name="gc_co_number" defaultValue={defaults.gcCoNumber} />
        </Field>
        <Field label="Respond by" htmlFor="due_date">
          <Input id="due_date" name="due_date" type="date" defaultValue={defaults.dueDate} />
        </Field>
      </div>

      <Field label="Scope of work" htmlFor="scope" hint="Printed above the line items.">
        <Textarea id="scope" name="scope" defaultValue={defaults.scope} rows={4} />
      </Field>

      <LineItems initial={defaults.lines} note="Use a negative rate for a deduct." />

      <Field label="Notes" htmlFor="notes" hint="Printed below the total (exclusions, schedule impact…).">
        <Textarea id="notes" name="notes" defaultValue={defaults.notes} rows={3} />
      </Field>

      <FormError state={state} />
      <div>
        <SubmitButton pending={pending}>{changeOrderId ? "Save change order" : "Create change order"}</SubmitButton>
      </div>
    </form>
  );
}

/** One-button forms for Mark as sent / Approve / Reject / Back to draft. */
export function ChangeOrderStatusButton({
  id,
  status,
  label,
  variant = "outline",
  confirm,
}: {
  id: string;
  status: "draft" | "sent" | "approved" | "rejected";
  label: string;
  variant?: "default" | "outline";
  confirm?: string;
}) {
  const [state, formAction, pending] = useActionState(setChangeOrderStatus, empty);
  useActionResult(state, undefined, { toastErrors: true });
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <Button type="submit" variant={variant} disabled={pending}>
        {label}
      </Button>
    </form>
  );
}

export function DeleteChangeOrderButton({ id, number }: { id: string; number: string }) {
  const [state, formAction, pending] = useActionState(deleteChangeOrder, empty);
  useActionResult(state, undefined, { toastErrors: true });
  return (
    <form
      action={formAction}
      onSubmit={(e) => {
        if (!window.confirm(`Delete ${number}? This can't be undone.`)) e.preventDefault();
      }}
    >
      <input type="hidden" name="id" value={id} />
      <Button type="submit" variant="ghost" className="text-destructive" disabled={pending}>
        <Trash2 /> Delete
      </Button>
    </form>
  );
}

/** Our cost and the signed copy. The file goes straight to storage, then the action records it. */
export function ChangeOrderDetailsForm({
  id,
  projectId,
  costCents,
  fileName,
}: {
  id: string;
  projectId: string;
  costCents: number | null;
  fileName: string | null;
}) {
  const close = useCloseSheet();
  const [state, formAction, pending] = useActionState(saveChangeOrderDetails, empty);
  useActionResult(state, close);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setUploadError(null);
    const form = new FormData(e.currentTarget);
    const file = form.get("file");
    form.delete("file");
    if (file instanceof File && file.size > 0) {
      if (file.size > 25 * 1024 * 1024) {
        setUploadError("That file is over 25 MB.");
        return;
      }
      setUploading(true);
      const path = `${projectId}/${crypto.randomUUID()}-${safeFileName(file.name)}`;
      const { error } = await createClient().storage.from(CO_BUCKET).upload(path, file, { contentType: file.type });
      setUploading(false);
      if (error) {
        setUploadError("Couldn't upload the file. Try again.");
        return;
      }
      form.set("file_path", path);
      form.set("file_name", file.name);
    }
    startTransition(() => formAction(form));
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="project_id" value={projectId} />
      <Field label="Our cost" htmlFor="cost" hint="What the extra work costs OHI. Office only.">
        <Input
          id="cost"
          name="cost"
          inputMode="decimal"
          defaultValue={costCents === null ? "" : (costCents / 100).toFixed(2)}
          placeholder="0.00"
        />
      </Field>
      <Field label={fileName ? "Replace signed copy" : "Signed copy"} htmlFor="file" hint="PDF or photo, up to 25 MB.">
        <Input id="file" name="file" type="file" accept="application/pdf,image/*" />
      </Field>
      {fileName && (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="remove_file" className="size-4" /> Remove {fileName}
        </label>
      )}
      {uploadError && <p className="text-sm text-destructive">{uploadError}</p>}
      <FormError state={state} />
      <SubmitButton pending={pending || uploading} pendingText={uploading ? "Uploading…" : "Saving…"}>
        Save
      </SubmitButton>
    </form>
  );
}

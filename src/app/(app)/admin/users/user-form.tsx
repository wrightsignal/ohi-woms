"use client";

import { useActionState, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { AppRole, Profile, UserPosition } from "@/lib/database.types";
import {
  DEFAULT_ROLE_FOR_POSITION,
  POSITION_LABEL,
  ROLE_DESCRIPTION,
  ROLE_LABEL,
} from "@/lib/labels";
import { createUser, setUserActive, updateUser, type UserFormState } from "./actions";

const selectClass =
  "h-9 w-full rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

function useToastResult(state: UserFormState) {
  useEffect(() => {
    if (state.ok && state.message) toast.success(state.message);
  }, [state]);
}

type EditableUser = Pick<Profile, "id" | "full_name" | "email" | "phone" | "position" | "role">;

/** Add a user (no `user`) or edit one. */
export function UserForm({
  user,
  onSaved,
  onCancel,
}: {
  user?: EditableUser;
  onSaved?: () => void;
  onCancel?: () => void;
}) {
  const [state, formAction, pending] = useActionState(user ? updateUser : createUser, {});
  const [position, setPosition] = useState<UserPosition>(user?.position ?? "technician");
  const [role, setRole] = useState<AppRole>(user?.role ?? DEFAULT_ROLE_FOR_POSITION.technician);
  useToastResult(state);

  useEffect(() => {
    if (state.ok) onSaved?.();
  }, [state, onSaved]);

  return (
    <form action={formAction} className="grid gap-4 sm:grid-cols-2">
      {user && <input type="hidden" name="id" value={user.id} />}

      <div className="flex flex-col gap-2">
        <Label htmlFor="full_name">Name</Label>
        <Input id="full_name" name="full_name" defaultValue={user?.full_name} required />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="email">Email (used to sign in)</Label>
        {user ? (
          <Input id="email" value={user.email} disabled />
        ) : (
          <Input id="email" name="email" type="email" required />
        )}
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="phone">Phone</Label>
        <Input id="phone" name="phone" type="tel" defaultValue={user?.phone ?? ""} />
      </div>

      <div className="flex flex-col gap-2">
        <Label htmlFor="position">Position</Label>
        <select
          id="position"
          name="position"
          className={selectClass}
          value={position}
          onChange={(e) => {
            const next = e.target.value as UserPosition;
            setPosition(next);
            // New users get the usual access level for their position; admins can still change it.
            if (!user) setRole(DEFAULT_ROLE_FOR_POSITION[next]);
          }}
        >
          {Object.entries(POSITION_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-2 sm:col-span-2">
        <Label htmlFor="role">Access level</Label>
        <select
          id="role"
          name="role"
          className={selectClass}
          value={role}
          onChange={(e) => setRole(e.target.value as AppRole)}
        >
          {Object.entries(ROLE_LABEL).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <p className="text-xs text-muted-foreground">{ROLE_DESCRIPTION[role]}</p>
      </div>

      {state.error && <p className="text-sm text-destructive sm:col-span-2">{state.error}</p>}

      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : user ? "Save changes" : "Add user"}
        </Button>
        {onCancel && (
          <Button type="button" variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  );
}

/** Wraps the add form so it clears itself after each successful add. */
export function AddUserForm() {
  const [formKey, setFormKey] = useState(0);
  return <UserForm key={formKey} onSaved={() => setFormKey((k) => k + 1)} />;
}

export function ActiveToggle({ id, active }: { id: string; active: boolean }) {
  const [state, formAction, pending] = useActionState(setUserActive, {});
  useToastResult(state);

  useEffect(() => {
    if (state.error) toast.error(state.error);
  }, [state]);

  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="active" value={String(!active)} />
      <Button type="submit" variant="outline" size="sm" disabled={pending}>
        {active ? "Turn off" : "Turn on"}
      </Button>
    </form>
  );
}

export function EditUserButton({ user }: { user: EditableUser }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={<Button variant="outline" size="sm" />}>Edit</SheetTrigger>
      <SheetContent className="w-full overflow-y-auto p-4 sm:max-w-md">
        <SheetHeader className="p-0">
          <SheetTitle>Edit {user.full_name}</SheetTitle>
        </SheetHeader>
        <UserForm user={user} onSaved={close} onCancel={close} />
      </SheetContent>
    </Sheet>
  );
}

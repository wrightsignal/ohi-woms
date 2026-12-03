import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PageHeader } from "@/components/page/page-header";
import { requireRole } from "@/lib/auth";
import { POSITION_LABEL, ROLE_LABEL } from "@/lib/labels";
import { createClient } from "@/lib/supabase/server";
import { ActiveToggle, AddUserForm, EditUserButton } from "./user-form";

export const metadata: Metadata = { title: "Users" };

export default async function UsersPage() {
  await requireRole("admin");

  const supabase = await createClient();
  const { data: users, error } = await supabase
    .from("profiles")
    .select("id, full_name, email, phone, position, role, active")
    .order("active", { ascending: false })
    .order("full_name");

  if (error) throw new Error("Couldn't load users.");

  return (
    <>
      <PageHeader
        title="Users"
        description="Everyone who can sign in. Turn people off instead of deleting them so their history stays."
      />

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Add a user</CardTitle>
        </CardHeader>
        <CardContent>
          <AddUserForm />
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Position</TableHead>
                <TableHead>Access</TableHead>
                <TableHead className="hidden md:table-cell">Email</TableHead>
                <TableHead className="hidden md:table-cell">Phone</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((u) => (
                <TableRow key={u.id} className={u.active ? undefined : "text-muted-foreground"}>
                  <TableCell className="font-medium">{u.full_name}</TableCell>
                  <TableCell>{POSITION_LABEL[u.position]}</TableCell>
                  <TableCell>{ROLE_LABEL[u.role]}</TableCell>
                  <TableCell className="hidden md:table-cell">{u.email}</TableCell>
                  <TableCell className="hidden md:table-cell">{u.phone}</TableCell>
                  <TableCell>
                    <Badge variant={u.active ? "default" : "secondary"}>
                      {u.active ? "Active" : "Off"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex justify-end gap-2">
                      <EditUserButton user={u} />
                      <ActiveToggle id={u.id} active={u.active} />
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  );
}

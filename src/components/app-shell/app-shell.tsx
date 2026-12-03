import { LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { UploadQueueRunner } from "@/components/upload-queue/queue-runner";
import { getCurrentUser } from "@/lib/auth";
import { POSITION_LABEL } from "@/lib/labels";
import { MobileNav } from "./mobile-nav";
import { NavLinks } from "./nav-links";

/** Signed-in frame: sidebar on desktop, top bar + slide-out menu on phones. */
export async function AppShell({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();

  const userFooter = (
    <div className="flex items-center justify-between gap-2 border-t pt-3">
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{user.full_name}</p>
        <p className="text-xs text-muted-foreground">{POSITION_LABEL[user.position]}</p>
      </div>
      <form action="/auth/signout" method="post">
        <Button type="submit" variant="ghost" size="icon" aria-label="Sign out" title="Sign out">
          <LogOut />
        </Button>
      </form>
    </div>
  );

  return (
    <div className="flex min-h-full flex-1">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col gap-4 border-r bg-sidebar p-4 md:flex">
        <p className="px-3 text-lg font-semibold">OHI Electric</p>
        <NavLinks role={user.role} />
        <div className="mt-auto">{userFooter}</div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-40 flex h-14 items-center gap-2 border-b bg-background px-2 md:hidden">
          <MobileNav role={user.role} footer={userFooter} />
          <span className="font-semibold">OHI Electric</span>
        </header>
        <main className="flex-1 p-4 md:p-6">{children}</main>
      </div>
      <UploadQueueRunner />
    </div>
  );
}

export function AppShellSkeleton() {
  return (
    <div className="flex min-h-full flex-1">
      <aside className="hidden w-60 shrink-0 flex-col gap-3 border-r bg-sidebar p-4 md:flex">
        <Skeleton className="h-6 w-32" />
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="h-9 w-full" />
        ))}
      </aside>
      <div className="flex flex-1 flex-col">
        <div className="h-14 border-b md:hidden" />
        <div className="flex flex-col gap-3 p-4 md:p-6">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-40 w-full" />
        </div>
      </div>
    </div>
  );
}

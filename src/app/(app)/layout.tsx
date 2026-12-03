import { Suspense } from "react";
import { AppShell, AppShellSkeleton } from "@/components/app-shell/app-shell";

/**
 * Every signed-in page. The shell reads the session, so with Cache Components it
 * streams in behind this Suspense boundary instead of blocking the whole route.
 */
export default function SignedInLayout({ children }: LayoutProps<"/">) {
  return (
    <Suspense fallback={<AppShellSkeleton />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}

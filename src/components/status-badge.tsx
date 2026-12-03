import { cn } from "@/lib/utils";
import type { StatusStyle } from "@/lib/labels";

export function StatusBadge({ status, className }: { status: StatusStyle; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded px-1.5 py-0.5 text-xs font-medium whitespace-nowrap",
        status.className,
        className,
      )}
    >
      {status.label}
    </span>
  );
}

"use client";

import Link from "next/link";
import { useActionState, useMemo, useState, useTransition } from "react";
import {
  columnVisibilityFeature,
  createPaginatedRowModel,
  createSortedRowModel,
  flexRender,
  rowPaginationFeature,
  rowSortingFeature,
  sortFn_text,
  tableFeatures,
  useTable,
  type ColumnDef,
  type SortingState,
} from "@tanstack/react-table";
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns3,
  Download,
  Filter,
  Flag,
  Plus,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Field,
  FormError,
  SheetForm,
  SubmitButton,
  useActionResult,
  useCloseSheet,
} from "@/components/forms/form-kit";
import { StatusBadge } from "@/components/status-badge";
import { formatDate, formatTime } from "@/lib/format";
import type { ActionState } from "@/lib/forms";
import {
  activeFilterCount,
  BUILT_IN_VIEWS,
  JOB_COLUMNS,
  filterJobs,
  jobNumberSortKey,
  readConfig,
  UNASSIGNED,
  type JobRow,
  type JobsViewConfig,
} from "@/lib/jobs-view";
import {
  COMPLETION_STATUS,
  INVOICING_STATUS,
  QUOTE_STATUS,
  type StatusStyle,
} from "@/lib/labels";
import { cn } from "@/lib/utils";
import { deleteJobsView, saveJobsView } from "./view-actions";

export type SavedView = { id: string; name: string; shared: boolean; mine: boolean; config: unknown };

/** Statuses sort in workflow order (Open, In Progress, ...), not alphabetically. */
const statusRank = (record: Record<string, StatusStyle>, value: string) => Object.keys(record).indexOf(value);

// TanStack Table v9: register only the features the dashboard uses. Module scope keeps them stable.
const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { text: sortFn_text },
  columnVisibilityFeature,
  rowPaginationFeature,
  paginatedRowModel: createPaginatedRowModel(),
});

const PAGE_SIZE = 100;

const columns: ColumnDef<typeof features, JobRow>[] = [
  {
    id: "job_number",
    header: "Job #",
    accessorFn: jobNumberSortKey,
    cell: ({ row }) => (
      <Link href={`/jobs/${row.original.id}`} className="font-semibold underline underline-offset-4">
        {row.original.job_number}
      </Link>
    ),
  },
  {
    id: "flagged",
    header: "Flag",
    accessorFn: (r) => (r.flagged ? 1 : 0),
    cell: ({ row }) =>
      row.original.flagged ? (
        <Flag className="size-4 fill-red-600 text-red-600" aria-label={row.original.flag_reason ?? "Flagged"}>
          <title>{row.original.flag_reason ?? "Flagged"}</title>
        </Flag>
      ) : null,
  },
  {
    id: "property",
    header: "Customer / Property",
    accessorFn: (r) => `${r.site_label} ${r.customer_name}`,
    sortFn: "text",
    cell: ({ row }) => (
      <div className="max-w-56">
        <p className="truncate font-medium">{row.original.site_label}</p>
        <p className="truncate text-xs text-muted-foreground">{row.original.customer_name}</p>
      </div>
    ),
  },
  {
    id: "issue_description",
    header: "Issue Description",
    accessorFn: (r) => r.issue_description,
    sortFn: "text",
    cell: ({ row }) => (
      <p className="max-w-72 truncate" title={row.original.issue_description}>
        {row.original.issue_description}
      </p>
    ),
  },
  {
    id: "lead_tech_name",
    header: "Assigned Tech",
    accessorFn: (r) => r.lead_tech_name ?? "",
    sortFn: "text",
    cell: ({ row }) =>
      row.original.lead_tech_name ?? <span className="text-amber-700">Unassigned</span>,
  },
  {
    id: "scheduled_at",
    header: "Scheduled",
    accessorFn: (r) => (r.scheduled_at ? new Date(r.scheduled_at).getTime() : 0),
    cell: ({ row }) =>
      row.original.scheduled_at ? (
        <span className="whitespace-nowrap">
          {formatDate(row.original.scheduled_at)}{" "}
          <span className="text-muted-foreground">{formatTime(row.original.scheduled_at)}</span>
        </span>
      ) : null,
  },
  {
    id: "completion_status",
    header: "Completion",
    accessorFn: (r) => statusRank(COMPLETION_STATUS, r.completion_status),
    cell: ({ row }) => <StatusBadge status={COMPLETION_STATUS[row.original.completion_status]} />,
  },
  {
    id: "quote_status",
    header: "Quote",
    accessorFn: (r) => statusRank(QUOTE_STATUS, r.quote_status),
    cell: ({ row }) => <StatusBadge status={QUOTE_STATUS[row.original.quote_status]} />,
  },
  {
    id: "invoicing_status",
    header: "Invoicing",
    accessorFn: (r) => statusRank(INVOICING_STATUS, r.invoicing_status),
    cell: ({ row }) => <StatusBadge status={INVOICING_STATUS[row.original.invoicing_status]} />,
  },
  {
    id: "visit_count",
    header: "Visits",
    accessorFn: (r) => r.visit_count,
    cell: ({ row }) => <span className="block text-right tabular-nums">{row.original.visit_count}</span>,
  },
];

/** Plain-text cell values for the Excel export. */
function exportValue(row: JobRow, columnId: string): string | number {
  switch (columnId) {
    case "job_number":
      return row.job_number;
    case "flagged":
      return row.flagged ? row.flag_reason || "Flagged" : "";
    case "property":
      return `${row.site_label} (${row.customer_name})`;
    case "issue_description":
      return row.issue_description;
    case "lead_tech_name":
      return row.lead_tech_name ?? "Unassigned";
    case "scheduled_at":
      return row.scheduled_at ? `${formatDate(row.scheduled_at)} ${formatTime(row.scheduled_at)}` : "";
    case "completion_status":
      return COMPLETION_STATUS[row.completion_status].label;
    case "quote_status":
      return QUOTE_STATUS[row.quote_status].label;
    case "invoicing_status":
      return INVOICING_STATUS[row.invoicing_status].label;
    case "visit_count":
      return row.visit_count;
    default:
      return "";
  }
}

function Chip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={cn(
        "rounded-full border px-2.5 py-1 text-xs font-medium transition-colors",
        active ? "border-primary bg-primary text-primary-foreground" : "hover:bg-accent",
      )}
    >
      {children}
    </button>
  );
}

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

function SaveViewForm({ config, onSaved }: { config: JobsViewConfig; onSaved: (id: string) => void }) {
  const close = useCloseSheet();
  const [state, formAction, pending] = useActionState(saveJobsView, {} as ActionState);
  useActionResult(state, (s) => {
    if (s.id) onSaved(s.id);
    close();
  });
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="config" value={JSON.stringify(config)} />
      <Field label="View name" htmlFor="view-name">
        <Input id="view-name" name="name" placeholder="e.g. Parts needed" required autoFocus />
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="shared" className="size-4 accent-primary" />
        Share with everyone in the office
      </label>
      <FormError state={state} />
      <SubmitButton pending={pending}>Save view</SubmitButton>
    </form>
  );
}

/** Puts the view in the URL (?view=...) so it can be bookmarked or shared, without a reload. */
function setViewInUrl(id: string) {
  const url = new URL(window.location.href);
  url.searchParams.set("view", id);
  window.history.replaceState(null, "", url);
}

export function JobsDashboard({
  rows,
  savedViews,
  techs,
  initialViewId,
}: {
  rows: JobRow[];
  savedViews: SavedView[];
  techs: { id: string; name: string }[];
  initialViewId?: string;
}) {
  const allViews = useMemo(
    () => [
      ...BUILT_IN_VIEWS.map((v) => ({ ...v, saved: false, shared: false, mine: false })),
      ...savedViews.map((v) => ({ id: v.id, name: v.name, config: readConfig(v.config), saved: true, shared: v.shared, mine: v.mine })),
    ],
    [savedViews],
  );

  const initialView = allViews.find((v) => v.id === initialViewId) ?? allViews[0];
  const [viewId, setViewId] = useState(initialView.id);
  const [config, setConfig] = useState<JobsViewConfig>(initialView.config);
  const [showFilters, setShowFilters] = useState(false);
  const [pageIndex, setPageIndex] = useState(0);
  const [, startTransition] = useTransition();

  const activeView = allViews.find((v) => v.id === viewId);
  const modified = activeView ? JSON.stringify(activeView.config) !== JSON.stringify(config) : true;

  function selectView(id: string) {
    const view = allViews.find((v) => v.id === id);
    if (!view) return;
    setViewId(view.id);
    setConfig(view.config);
    setPageIndex(0);
    setViewInUrl(view.id);
  }

  function update(patch: Partial<JobsViewConfig>) {
    setConfig((c) => ({ ...c, ...patch }));
    setPageIndex(0);
  }

  const filtered = useMemo(() => filterJobs(rows, config), [rows, config]);

  const sorting = useMemo(() => config.sort as SortingState, [config.sort]);
  const columnVisibility = useMemo(
    () => Object.fromEntries(config.hidden.map((id) => [id, false])),
    [config.hidden],
  );
  const pagination = useMemo(() => ({ pageIndex, pageSize: PAGE_SIZE }), [pageIndex]);

  const table = useTable({
    features,
    data: filtered,
    columns,
    state: { sorting, columnVisibility, pagination },
    onSortingChange: (updater) => {
      const next = typeof updater === "function" ? updater(sorting) : updater;
      update({ sort: next.map((s) => ({ id: s.id, desc: s.desc })) });
    },
    onColumnVisibilityChange: () => {
      // Visibility is driven from config.hidden via the Columns menu.
    },
    onPaginationChange: (updater) => {
      const next = typeof updater === "function" ? updater(pagination) : updater;
      setPageIndex(next.pageIndex);
    },
    getRowId: (r) => r.id,
  });

  async function exportToExcel() {
    const { default: writeXlsxFile } = await import("write-excel-file/browser");
    const visible = table.getVisibleLeafColumns().map((c) => c.id);
    const labels = new Map<string, string>(JOB_COLUMNS.map((c) => [c.id, c.label]));
    const data = [
      visible.map((id) => ({ value: labels.get(id) ?? id, fontWeight: "bold" as const })),
      ...table.getPrePaginatedRowModel().rows.map((r) => visible.map((id) => ({ value: exportValue(r.original, id) }))),
    ];
    const today = new Date().toISOString().slice(0, 10);
    const name = (activeView?.name ?? "Jobs").replace(/[^\w -]/g, "");
    await writeXlsxFile(data, { columns: visible.map((id) => ({ width: id === "issue_description" ? 40 : id === "property" ? 32 : 14 })) }).toFile(
      `OHI ${name} ${today}.xlsx`,
    );
  }

  function removeView(id: string) {
    if (!window.confirm("Delete this saved view?")) return;
    startTransition(async () => {
      const result = await deleteJobsView(id);
      if (result.error) toast.error(result.error);
      else {
        toast.success(result.message);
        selectView(BUILT_IN_VIEWS[0].id);
      }
    });
  }

  const filterCount = activeFilterCount(config);
  const total = filtered.length;
  const page = pageIndex;

  return (
    <div className="flex flex-col gap-3">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" className="min-w-40 justify-between" />}>
            <span className="truncate">
              {activeView?.name ?? "Custom view"}
              {modified && " *"}
            </span>
            <ChevronDown />
          </DropdownMenuTrigger>
          <DropdownMenuContent className="min-w-56">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Views</DropdownMenuLabel>
              {allViews
                .filter((v) => !v.saved)
                .map((v) => (
                  <DropdownMenuItem key={v.id} onClick={() => selectView(v.id)}>
                    {v.name}
                  </DropdownMenuItem>
                ))}
            </DropdownMenuGroup>
            {savedViews.length > 0 && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuLabel>Saved</DropdownMenuLabel>
                  {allViews
                    .filter((v) => v.saved)
                    .map((v) => (
                      <DropdownMenuItem key={v.id} onClick={() => selectView(v.id)}>
                        {v.name}
                        {v.shared && <span className="ml-auto text-xs text-muted-foreground">Shared</span>}
                      </DropdownMenuItem>
                    ))}
                </DropdownMenuGroup>
              </>
            )}
            {activeView?.saved && activeView.mine && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onClick={() => removeView(activeView.id)}>
                  Delete &quot;{activeView.name}&quot;
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>

        <Button variant={showFilters ? "secondary" : "outline"} onClick={() => setShowFilters((s) => !s)}>
          <Filter /> Filters{filterCount > 0 && ` (${filterCount})`}
        </Button>

        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" />}>
            <Columns3 /> Columns
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            {JOB_COLUMNS.filter((c) => c.hideable).map((c) => (
              <DropdownMenuCheckboxItem
                key={c.id}
                checked={!config.hidden.includes(c.id)}
                onCheckedChange={() => update({ hidden: toggle(config.hidden, c.id) })}
                closeOnClick={false}
              >
                {c.label}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        {modified && (
          <SheetForm title="Save this view" description="Keeps these filters, columns and sort." trigger={<Button variant="ghost">Save view</Button>}>
            <SaveViewForm
              config={config}
              onSaved={(id) => {
                setViewId(id);
                setViewInUrl(id);
              }}
            />
          </SheetForm>
        )}

        <div className="relative min-w-48 flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            placeholder="Search jobs…"
            value={config.search}
            onChange={(e) => update({ search: e.target.value })}
            className="pl-8"
            aria-label="Search jobs"
          />
        </div>

        <div className="ml-auto flex gap-2">
          <Button variant="outline" onClick={exportToExcel} disabled={total === 0}>
            <Download /> Export
          </Button>
          <Link href="/jobs/new" className={buttonVariants()}>
            <Plus /> New job
          </Link>
        </div>
      </div>

      {/* Filters */}
      {showFilters && (
        <div className="grid gap-3 rounded-lg border p-3 text-sm md:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <p className="font-medium">Completion</p>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(COMPLETION_STATUS).map(([v, s]) => (
                <Chip key={v} active={config.completion.includes(v as never)} onClick={() => update({ completion: toggle(config.completion, v as never) })}>
                  {s.label}
                </Chip>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <p className="font-medium">Quote</p>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(QUOTE_STATUS).map(([v, s]) => (
                <Chip key={v} active={config.quote.includes(v as never)} onClick={() => update({ quote: toggle(config.quote, v as never) })}>
                  {s.label}
                </Chip>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <p className="font-medium">Invoicing</p>
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(INVOICING_STATUS).map(([v, s]) => (
                <Chip key={v} active={config.invoicing.includes(v as never)} onClick={() => update({ invoicing: toggle(config.invoicing, v as never) })}>
                  {s.label}
                </Chip>
              ))}
            </div>
          </div>
          <div className="flex flex-col gap-1.5">
            <p className="font-medium">Assigned tech</p>
            <div className="flex flex-wrap gap-1.5">
              {techs.map((t) => (
                <Chip key={t.id} active={config.techIds.includes(t.id)} onClick={() => update({ techIds: toggle(config.techIds, t.id) })}>
                  {t.name}
                </Chip>
              ))}
              <Chip active={config.techIds.includes(UNASSIGNED)} onClick={() => update({ techIds: toggle(config.techIds, UNASSIGNED) })}>
                Unassigned
              </Chip>
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 md:col-span-2">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={config.flaggedOnly} onChange={(e) => update({ flaggedOnly: e.target.checked })} className="size-4 accent-primary" />
              Flagged only
            </label>
            {filterCount > 0 && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => update({ completion: [], quote: [], invoicing: [], techIds: [], flaggedOnly: false })}
              >
                Clear filters
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Table */}
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((group) => (
              <TableRow key={group.id}>
                {group.headers.map((header) => {
                  const sorted = header.column.getIsSorted();
                  return (
                    <TableHead key={header.id} className="whitespace-nowrap">
                      <button
                        type="button"
                        onClick={header.column.getToggleSortingHandler()}
                        className="inline-flex items-center gap-1 font-medium"
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {sorted === "asc" && <ArrowUp className="size-3.5" />}
                        {sorted === "desc" && <ArrowDown className="size-3.5" />}
                      </button>
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.map((row) => (
              <TableRow key={row.id}>
                {row.getVisibleCells().map((cell) => (
                  <TableCell key={cell.id}>{flexRender(cell.column.columnDef.cell, cell.getContext())}</TableCell>
                ))}
              </TableRow>
            ))}
            {total === 0 && (
              <TableRow>
                <TableCell colSpan={columns.length} className="py-10 text-center text-muted-foreground">
                  {rows.length === 0 ? "No service calls yet." : "No jobs match this view."}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-end gap-3 text-sm text-muted-foreground">
        <span>
          {total === 0 ? 0 : page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, total)} of {total}
        </span>
        <Button variant="ghost" size="icon-sm" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()} aria-label="Previous page">
          <ChevronLeft />
        </Button>
        <Button variant="ghost" size="icon-sm" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()} aria-label="Next page">
          <ChevronRight />
        </Button>
      </div>
    </div>
  );
}

import { Download } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useRefundReport } from "@/hooks/use-refunds";
import { apiErrorMessage } from "@/lib/api";
import { saveCsv } from "@/lib/download";
import { formatNPR } from "@/lib/leads-format";
import { localToday } from "@/lib/seats";
import type { ApiRefundReport, RefundReportCounts } from "@/types/refunds";

/** The default range: this month and the 11 before it. */
function defaultRange() {
  const d = new Date();
  const start = new Date(d.getFullYear(), d.getMonth() - 11, 1);
  const pad = (n: number) => String(n).padStart(2, "0");
  return { from: `${start.getFullYear()}-${pad(start.getMonth() + 1)}-01`, to: localToday() };
}

/**
 * Series of the monthly chart, in a fixed order. Blue / orange / grey stay
 * apart for colour-blind readers; the legend and tooltip name them too.
 */
const SERIES = [
  { key: "approved", label: "Approved", color: "#2a6fdb" },
  { key: "rejected", label: "Rejected", color: "#e07a2e" },
  { key: "open", label: "Open", color: "#a3a3b5" },
] as const;

const monthLabel = (ym: string, withYear = false) => {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1, 1);
  return d.toLocaleDateString("en-US", withYear ? { month: "short", year: "numeric" } : { month: "short" });
};

/** A round top for the axis: 1, 2, 5 × 10ⁿ. */
function niceMax(n: number) {
  if (n <= 4) return Math.max(n, 1);
  const p = 10 ** Math.floor(Math.log10(n));
  for (const s of [1, 2, 2.5, 5, 10]) if (s * p >= n) return s * p;
  return 10 * p;
}

/** Refund cases opened in a date range: totals, by month, counselor, batch and course. */
export function RefundReport() {
  const [range, setRange] = useState(defaultRange);
  const q = useRefundReport(range);
  const data = q.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-muted-foreground text-sm">Opened</span>
        <Input
          type="date"
          aria-label="From"
          className="w-40"
          value={range.from}
          max={range.to}
          onChange={(e) => e.target.value && setRange((r) => ({ ...r, from: e.target.value }))}
        />
        <span className="text-muted-foreground text-sm">to</span>
        <Input
          type="date"
          aria-label="To"
          className="w-40"
          value={range.to}
          min={range.from}
          onChange={(e) => e.target.value && setRange((r) => ({ ...r, to: e.target.value }))}
        />
        <Button variant="ghost" size="sm" onClick={() => setRange(defaultRange())}>
          Last 12 months
        </Button>
        {data && (
          <Button variant="outline" className="ml-auto" onClick={() => exportReport(data)}>
            <Download /> Export CSV
          </Button>
        )}
      </div>

      {q.isLoading ? (
        <div className="space-y-4">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-64 w-full" />
        </div>
      ) : q.isError || !data ? (
        <p className="text-destructive text-sm">{apiErrorMessage(q.error, "Could not load the report.")}</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <Tile label="Cases" value={String(data.totals.cases)} />
            <Tile label="Open" value={String(data.totals.open)} />
            <Tile label="Approved" value={String(data.totals.approved)} />
            <Tile label="Rejected" value={String(data.totals.rejected)} />
            <Tile
              label="Refunded"
              value={formatNPR(Number(data.totals.approved_total))}
              hint={`${formatNPR(Number(data.totals.requested_total))} asked`}
            />
          </div>

          <MonthChart rows={data.by_month} />

          <div className="grid gap-6 xl:grid-cols-2">
            <CountsTable
              title="By counselor (given to)"
              nameHead="Counselor"
              rows={data.by_counselor.map((r) => ({ ...r, key: String(r.user), name: r.name || "Not given to anyone" }))}
              extra={{ head: "Calls", cell: (r) => (r as { calls?: number }).calls ?? 0 }}
            />
            <CountsTable
              title="By batch (at opening)"
              nameHead="Batch"
              rows={data.by_batch.map((r) => ({
                ...r,
                key: String(r.batch),
                name: r.name || "No batch",
                sub: r.course_name ?? undefined,
              }))}
            />
            <CountsTable
              title="By course"
              nameHead="Course"
              rows={data.by_course.map((r) => ({ ...r, key: String(r.course), name: r.name || "—" }))}
            />
          </div>
        </>
      )}
    </div>
  );
}

function Tile({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="bg-card rounded-lg border p-4">
      <p className="text-muted-foreground text-xs">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums">{value}</p>
      {hint && <p className="text-muted-foreground mt-0.5 text-xs">{hint}</p>}
    </div>
  );
}

type MonthRow = ApiRefundReport["by_month"][number];

/** Cases opened per month, stacked approved / rejected / open, with a tooltip per month. */
function MonthChart({ rows }: { rows: MonthRow[] }) {
  const [hover, setHover] = useState<number | null>(null);
  const top = niceMax(Math.max(0, ...rows.map((r) => r.cases)));
  const ticks = [top, top / 2, 0].filter((t, i, a) => Number.isInteger(t) && a.indexOf(t) === i);
  const H = 180;
  const shown = hover != null ? rows[hover] : null;

  return (
    <div className="bg-card rounded-lg border p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium">Cases opened by month</p>
        <div className="flex items-center gap-3 text-xs" aria-hidden>
          {SERIES.map((s) => (
            <span key={s.key} className="text-muted-foreground inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm" style={{ background: s.color }} />
              {s.label}
            </span>
          ))}
        </div>
      </div>
      {rows.length === 0 ? (
        <p className="text-muted-foreground py-10 text-center text-sm">No months in this range.</p>
      ) : (
        <div className="flex gap-2">
          {/* Y axis */}
          <div className="text-muted-foreground relative w-6 shrink-0 text-right text-[10px]" style={{ height: H }}>
            {ticks.map((t) => (
              <span key={t} className="absolute right-0 -translate-y-1/2" style={{ top: H - (t / top) * H }}>
                {t}
              </span>
            ))}
          </div>
          <div className="relative min-w-0 flex-1">
            {/* Grid */}
            <div className="pointer-events-none absolute inset-x-0 top-0" style={{ height: H }}>
              {ticks.map((t) => (
                <div key={t} className="border-border absolute inset-x-0 border-t" style={{ top: H - (t / top) * H }} />
              ))}
            </div>
            <div
              className="relative flex items-end gap-1"
              style={{ height: H }}
              role="img"
              aria-label="Refund cases opened per month, approved, rejected and open; the tables below have the numbers."
              onMouseLeave={() => setHover(null)}
            >
              {rows.map((r, i) => (
                <div
                  key={r.month}
                  className="flex h-full min-w-0 flex-1 cursor-default items-end justify-center"
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  tabIndex={0}
                >
                  <div
                    className={`flex w-full max-w-7 flex-col-reverse gap-[2px] transition-opacity ${
                      hover != null && hover !== i ? "opacity-50" : ""
                    }`}
                  >
                    {SERIES.map((s, si) => {
                      const n = r[s.key];
                      if (!n) return null;
                      const isTop = SERIES.slice(si + 1).every((x) => !r[x.key]);
                      return (
                        <div
                          key={s.key}
                          style={{ height: Math.max(2, (n / top) * H - 2), background: s.color }}
                          className={isTop ? "rounded-t-[4px]" : undefined}
                        />
                      );
                    })}
                  </div>
                </div>
              ))}
              {shown && hover != null && (
                <div
                  className="bg-popover text-popover-foreground pointer-events-none absolute top-0 z-10 w-44 rounded-md border p-2 text-xs shadow-md"
                  style={{
                    left: `${((hover + 0.5) / rows.length) * 100}%`,
                    transform: hover > rows.length / 2 ? "translateX(-105%)" : "translateX(5%)",
                  }}
                >
                  <p className="mb-1 font-medium">{monthLabel(shown.month, true)}</p>
                  <p className="flex justify-between">
                    <span>Cases</span>
                    <span className="tabular-nums">{shown.cases}</span>
                  </p>
                  {SERIES.map((s) => (
                    <p key={s.key} className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="size-2 rounded-sm" style={{ background: s.color }} />
                        {s.label}
                      </span>
                      <span className="tabular-nums">{shown[s.key]}</span>
                    </p>
                  ))}
                  <p className="text-muted-foreground mt-1 flex justify-between">
                    <span>Refunded</span>
                    <span className="tabular-nums">{formatNPR(Number(shown.approved_total))}</span>
                  </p>
                </div>
              )}
            </div>
            {/* X axis */}
            <div className="text-muted-foreground mt-1.5 flex gap-1 text-[10px]">
              {rows.map((r, i) => (
                <span key={r.month} className="min-w-0 flex-1 truncate text-center">
                  {monthLabel(r.month, i === 0 || r.month.endsWith("-01"))}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

interface CountsRow extends RefundReportCounts {
  key: string;
  name: string;
  sub?: string;
}

function CountsTable({
  title,
  nameHead,
  rows,
  extra,
}: {
  title: string;
  nameHead: string;
  rows: CountsRow[];
  extra?: { head: string; cell: (r: CountsRow) => number };
}) {
  return (
    <div className="bg-card overflow-hidden rounded-lg border">
      <p className="border-b px-4 py-3 text-sm font-medium">{title}</p>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{nameHead}</TableHead>
              <TableHead className="text-right">Cases</TableHead>
              <TableHead className="text-right">Open</TableHead>
              <TableHead className="text-right">Approved</TableHead>
              <TableHead className="text-right">Rejected</TableHead>
              <TableHead className="text-right">Asked</TableHead>
              <TableHead className="text-right">Refunded</TableHead>
              {extra && <TableHead className="text-right">{extra.head}</TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={extra ? 8 : 7} className="text-muted-foreground py-8 text-center text-sm">
                  No cases in this range.
                </TableCell>
              </TableRow>
            )}
            {rows.map((r) => (
              <TableRow key={r.key}>
                <TableCell>
                  <p className="font-medium">{r.name}</p>
                  {r.sub && <p className="text-muted-foreground text-xs">{r.sub}</p>}
                </TableCell>
                <TableCell className="text-right tabular-nums">{r.cases}</TableCell>
                <TableCell className="text-right tabular-nums">{r.open}</TableCell>
                <TableCell className="text-right tabular-nums">{r.approved}</TableCell>
                <TableCell className="text-right tabular-nums">{r.rejected}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNPR(Number(r.requested_total))}</TableCell>
                <TableCell className="text-right tabular-nums">{formatNPR(Number(r.approved_total))}</TableCell>
                {extra && <TableCell className="text-right tabular-nums">{extra.cell(r)}</TableCell>}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

/** The report's tables as one CSV, a block per table. */
function exportReport(data: ApiRefundReport) {
  const head = ["Cases", "Open", "Approved", "Rejected", "Asked", "Refunded"];
  const nums = (r: RefundReportCounts) => [r.cases, r.open, r.approved, r.rejected, r.requested_total, r.approved_total];
  const rows: (string | number | null | undefined)[][] = [
    [`Refund cases opened ${data.from} to ${data.to}`],
    [],
    ["Totals", ...head],
    ["All", ...nums(data.totals)],
    [],
    ["Month", ...head],
    ...data.by_month.map((r) => [r.month, ...nums(r)]),
    [],
    ["Counselor", ...head, "Calls"],
    ...data.by_counselor.map((r) => [r.name || "Not given to anyone", ...nums(r), r.calls]),
    [],
    ["Batch", "Course", ...head],
    ...data.by_batch.map((r) => [r.name || "No batch", r.course_name ?? "", ...nums(r)]),
    [],
    ["Course", ...head],
    ...data.by_course.map((r) => [r.name || "", ...nums(r)]),
  ];
  saveCsv(rows, `refund-report-${data.from}-to-${data.to}.csv`);
}

import { Download, Plus, Search, Undo2, X } from "lucide-react";
import { useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { ListPager } from "@/components/list-pager";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCourses } from "@/hooks/use-courses";
import { useRefundCases, useRefundRights } from "@/hooks/use-refunds";
import { apiErrorMessage } from "@/lib/api";
import { formatDate, formatDateTime, formatNPR } from "@/lib/leads-format";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { cn } from "@/lib/utils";
import { refundsService } from "@/services/refunds.service";
import type { RefundCaseParams, RefundStatus } from "@/types/refunds";
import { NewRefundCaseDialog } from "./new-refund-case-dialog";
import { RefundReport } from "./refund-report";
import { RefundStatusBadge } from "./refund-status-badge";

type Tab = "open" | "approved" | "rejected" | "all" | "mine" | "report";

const LIST_TABS: { value: Exclude<Tab, "report">; label: string }[] = [
  { value: "open", label: "Open" },
  { value: "approved", label: "Approved" },
  { value: "rejected", label: "Rejected" },
  { value: "all", label: "All" },
  { value: "mine", label: "My cases" },
];

/**
 * Refunds: the cases (every case with "See all", else the ones given to me or
 * opened by me — the server decides), New refund case, Export and the Report.
 */
export default function RefundsPage() {
  const navigate = useNavigate();
  const rights = useRefundRights();
  const [params, setParams] = useSearchParams();
  const asked = params.get("tab") as Tab | null;
  const tabs: Tab[] = [...LIST_TABS.map((t) => t.value), ...(rights.seeAll ? (["report"] as Tab[]) : [])];
  const tab: Tab = asked && tabs.includes(asked) ? asked : "open";
  const setTab = (v: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (v === "open") next.delete("tab");
        else next.set("tab", v);
        return next;
      },
      { replace: true },
    );

  const [search, setSearch] = useState("");
  const q = useDebouncedValue(search.trim(), 300);
  const [course, setCourse] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [newOpen, setNewOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const coursesQ = useCourses(1, 200);

  const filters: RefundCaseParams = {
    ...(tab === "mine" ? { mine: true } : tab !== "all" && tab !== "report" ? { status: tab as RefundStatus } : {}),
    search: q || undefined,
    course: course === "all" ? undefined : Number(course),
    opened_from: from || undefined,
    opened_to: to || undefined,
  };
  const listQ = useRefundCases({ ...filters, page, page_size: pageSize }, tab !== "report");
  const rows = listQ.data?.results ?? [];
  const filtered = !!(q || course !== "all" || from || to);
  const resetPage = () => setPage(1);

  async function exportCsv() {
    setExporting(true);
    try {
      await refundsService.exportCsv(filters);
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not export the cases"));
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Refunds</h1>
          <p className="font-general-sans mt-1 leading-5 text-[#4a5565]">
            {rights.seeAll
              ? "Refund cases: open one, call the student, then approve or reject."
              : "The refund cases given to you or opened by you."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {rights.seeAll && tab !== "report" && (
            <Button variant="outline" loading={exporting} disabled={exporting} onClick={() => void exportCsv()}>
              <Download /> Export
            </Button>
          )}
          {rights.open && (
            <Button variant="brand" aria-keyshortcuts="N" onClick={() => setNewOpen(true)}>
              <Plus /> New refund case
            </Button>
          )}
        </div>
      </div>

      <Tabs
        value={tab}
        onValueChange={(v) => {
          setTab(v);
          resetPage();
        }}
      >
        <TabsList>
          {LIST_TABS.map((t) => (
            <TabsTrigger key={t.value} value={t.value}>
              {t.label}
            </TabsTrigger>
          ))}
          {rights.seeAll && <TabsTrigger value="report">Report</TabsTrigger>}
        </TabsList>
      </Tabs>

      {tab === "report" ? (
        <RefundReport />
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative max-w-sm min-w-[13rem] flex-1">
              <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
              <Input
                placeholder="Search reference, student, phone, student ID"
                className="pl-9"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  resetPage();
                }}
              />
            </div>
            <Select
              value={course}
              onValueChange={(v) => {
                setCourse(v);
                resetPage();
              }}
            >
              <SelectTrigger className="w-44">
                <SelectValue placeholder="All courses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All courses</SelectItem>
                {(coursesQ.data?.results ?? []).map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex items-center gap-1.5">
              <span className="text-muted-foreground text-xs">Opened</span>
              <Input
                type="date"
                aria-label="Opened from"
                className="w-36"
                value={from}
                max={to || undefined}
                onChange={(e) => {
                  setFrom(e.target.value);
                  resetPage();
                }}
              />
              <span className="text-muted-foreground text-xs">to</span>
              <Input
                type="date"
                aria-label="Opened to"
                className="w-36"
                value={to}
                min={from || undefined}
                onChange={(e) => {
                  setTo(e.target.value);
                  resetPage();
                }}
              />
            </div>
            {filtered && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearch("");
                  setCourse("all");
                  setFrom("");
                  setTo("");
                  resetPage();
                }}
              >
                <X /> Clear
              </Button>
            )}
          </div>

          <div className="bg-card overflow-hidden rounded-lg border">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Reference</TableHead>
                    <TableHead>Student</TableHead>
                    <TableHead>Course · batch</TableHead>
                    <TableHead className="text-right">Asked</TableHead>
                    <TableHead>Given to</TableHead>
                    <TableHead>Calls</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Refunded</TableHead>
                    <TableHead>Opened</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {listQ.isLoading &&
                    Array.from({ length: 5 }).map((_, i) => (
                      <TableRow key={i}>
                        <TableCell colSpan={9}>
                          <Skeleton className="h-6 w-full" />
                        </TableCell>
                      </TableRow>
                    ))}
                  {!listQ.isLoading && listQ.isError && (
                    <TableRow>
                      <TableCell colSpan={9} className="text-destructive py-10 text-center text-sm">
                        {apiErrorMessage(listQ.error, "Could not load the refund cases.")}
                      </TableCell>
                    </TableRow>
                  )}
                  {!listQ.isLoading && !listQ.isError && rows.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={9} className="py-14 text-center">
                        <Undo2 className="text-muted-foreground mx-auto size-8 opacity-40" />
                        <p className="text-muted-foreground mt-2 text-sm">
                          {filtered
                            ? "No refund cases match."
                            : tab === "mine"
                              ? "No refund cases are given to you."
                              : tab === "open"
                                ? "No open refund cases."
                                : "No refund cases yet."}
                        </p>
                      </TableCell>
                    </TableRow>
                  )}
                  {rows.map((c) => (
                    <TableRow key={c.id} className="cursor-pointer" onClick={() => navigate(`/refunds/${c.id}`)}>
                      <TableCell className="font-mono text-xs font-medium whitespace-nowrap">{c.reference}</TableCell>
                      <TableCell>
                        <p className="font-semibold">{c.name}</p>
                        <p className="text-muted-foreground text-xs">
                          {[c.student_code, c.phone].filter(Boolean).join(" · ") || "—"}
                        </p>
                      </TableCell>
                      <TableCell>
                        <p>{c.course_name}</p>
                        <p className="text-muted-foreground text-xs">{c.batch_name || "No batch"}</p>
                      </TableCell>
                      <TableCell className="text-right font-medium tabular-nums">
                        {formatNPR(Number(c.requested_amount))}
                      </TableCell>
                      <TableCell className={cn(!c.assigned_to_name && "text-muted-foreground")}>
                        {c.assigned_to_name || "Not given"}
                      </TableCell>
                      <TableCell>
                        <p className="tabular-nums">{c.calls_count}</p>
                        {c.last_call_at && (
                          <p className="text-muted-foreground text-xs whitespace-nowrap">
                            Last {formatDateTime(c.last_call_at)}
                          </p>
                        )}
                      </TableCell>
                      <TableCell>
                        <RefundStatusBadge status={c.status} label={c.status_display} />
                      </TableCell>
                      <TableCell className="text-right tabular-nums">
                        {c.approved_amount != null ? formatNPR(Number(c.approved_amount)) : "—"}
                      </TableCell>
                      <TableCell className="text-muted-foreground whitespace-nowrap">
                        {formatDate(c.created_at)}
                        {c.created_by_name && <p className="text-xs">by {c.created_by_name}</p>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <ListPager
              page={page}
              pageSize={pageSize}
              count={listQ.data?.count ?? 0}
              noun="cases"
              onPage={setPage}
              onPageSize={(n) => {
                setPageSize(n);
                setPage(1);
              }}
            />
          </div>
        </>
      )}

      {rights.open && (
        <NewRefundCaseDialog
          open={newOpen}
          onClose={() => setNewOpen(false)}
          onCreated={(id) => navigate(`/refunds/${id}`)}
        />
      )}
    </div>
  );
}

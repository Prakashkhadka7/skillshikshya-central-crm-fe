import { FilePenLine } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ListPager } from "@/components/list-pager";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { usePaymentChanges } from "@/hooks/use-payment-changes";
import { formatDateTime } from "@/lib/leads-format";
import { ChangeStatusBadge, EditDecisionMenu } from "@/pages/leads/components/payment-edit";

/**
 * Payment edits as a table: "approve" lists the edits waiting for approval
 * (Approve / Reject); "mine" lists the edits I asked for, every status, with
 * the reject reason (Cancel while waiting).
 */
export function PaymentChangesTable({ mode }: { mode: "approve" | "mine" }) {
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const q = usePaymentChanges(
    mode === "approve" ? { status: "pending", page, page_size: pageSize } : { mine: true, page, page_size: pageSize },
  );
  const rows = q.data?.results ?? [];
  const cols = 7;

  return (
    <div className="bg-card overflow-hidden rounded-lg border">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Student</TableHead>
              <TableHead>Course</TableHead>
              <TableHead>Change</TableHead>
              <TableHead>Reason</TableHead>
              {mode === "approve" ? <TableHead>Asked by</TableHead> : <TableHead>Status</TableHead>}
              <TableHead>When</TableHead>
              <TableHead className="w-16 text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {q.isLoading &&
              Array.from({ length: 3 }).map((_, i) => (
                <TableRow key={i}>
                  <TableCell colSpan={cols}>
                    <Skeleton className="h-6 w-full" />
                  </TableCell>
                </TableRow>
              ))}
            {!q.isLoading && rows.length === 0 && (
              <TableRow>
                <TableCell colSpan={cols} className="py-14 text-center">
                  <FilePenLine className="text-muted-foreground mx-auto size-8 opacity-40" />
                  <p className="text-muted-foreground mt-2 text-sm">
                    {mode === "approve" ? "No edits waiting for approval." : "You haven't asked for any edits."}
                  </p>
                </TableCell>
              </TableRow>
            )}
            {rows.map((c) => (
              <TableRow
                key={c.id}
                className="cursor-pointer"
                onClick={() => navigate(`/leads/${c.lead}?enrollment=${c.enrollment}`)}
              >
                <TableCell className="font-semibold">{c.lead_name}</TableCell>
                <TableCell className="text-muted-foreground">{c.course_name || "—"}</TableCell>
                <TableCell className="text-sm">
                  {c.summary.map((s) => (
                    <p key={s}>{s}</p>
                  ))}
                </TableCell>
                <TableCell className="text-muted-foreground max-w-64 text-sm">
                  <p className="line-clamp-2">{c.reason}</p>
                  {c.status === "rejected" && c.reject_reason && (
                    <p className="text-destructive mt-0.5 text-xs">Rejected: {c.reject_reason}</p>
                  )}
                </TableCell>
                {mode === "approve" ? (
                  <TableCell className="text-muted-foreground">{c.requested_by_name || "—"}</TableCell>
                ) : (
                  <TableCell>
                    <ChangeStatusBadge change={c} />
                    {c.decided_by_name && c.status !== "pending" && (
                      <p className="text-muted-foreground mt-0.5 text-xs">by {c.decided_by_name}</p>
                    )}
                  </TableCell>
                )}
                <TableCell className="text-muted-foreground whitespace-nowrap">{formatDateTime(c.created_at)}</TableCell>
                <TableCell onClick={(e) => e.stopPropagation()}>
                  <div className="flex justify-end">
                    <EditDecisionMenu change={c} canDecide={c.can_decide} canCancel={c.can_cancel} />
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ListPager
        page={page}
        pageSize={pageSize}
        count={q.data?.count ?? 0}
        noun="edits"
        onPage={setPage}
        onPageSize={(n) => {
          setPageSize(n);
          setPage(1);
        }}
      />
    </div>
  );
}

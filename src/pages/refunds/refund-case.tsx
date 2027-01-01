import { ArrowLeft, Check, MoreHorizontal, PencilLine, Trash2, X } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { useDeleteRefundCase, useRefundCase } from "@/hooks/use-refunds";
import { formatDate, formatDateTime, formatNPR } from "@/lib/leads-format";
import { cn } from "@/lib/utils";
import type { ApiRefundCase, ApiRefundHistoryItem } from "@/types/refunds";
import { CaseCalls } from "./case-calls";
import { ApproveCaseDialog, EditCaseDialog, RejectCaseDialog } from "./case-dialogs";
import { CaseFiles } from "./case-files";
import { RefundStatusBadge } from "./refund-status-badge";

const HISTORY_LABEL: Record<ApiRefundHistoryItem["what"], string> = {
  opened: "Opened",
  edited: "Edited",
  approved: "Approved",
  rejected: "Rejected",
};

const DOT: Record<ApiRefundHistoryItem["what"], string> = {
  opened: "bg-sky-500",
  edited: "bg-neutral-400",
  approved: "bg-emerald-500",
  rejected: "bg-red-500",
};

const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, " ") : "—");

/** One refund case: who, money, details, files, history and calls, with Edit / Approve / Reject / Delete. */
export default function RefundCasePage() {
  const { id } = useParams();
  const caseId = Number(id);
  const q = useRefundCase(Number.isFinite(caseId) && caseId > 0 ? caseId : null);
  const rc = q.data;

  const back = (
    <Link to="/refunds" className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1.5 text-sm">
      <ArrowLeft className="size-4" /> Refunds
    </Link>
  );

  if (q.isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-6 w-32" />
        <Skeleton className="h-28 w-full rounded-xl" />
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-64 w-full rounded-xl lg:col-span-2" />
          <Skeleton className="h-64 w-full rounded-xl" />
        </div>
      </div>
    );
  }

  if (q.isError || !rc) {
    return (
      <div className="space-y-6">
        {back}
        <div className="flex min-h-[40dvh] flex-col items-center justify-center gap-1 text-center">
          <h1 className="text-xl font-semibold">Case not found or you can&apos;t see it</h1>
          <p className="text-muted-foreground text-sm">It may have been deleted, or it isn&apos;t given to you.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {back}
      <CaseHeader rc={rc} />
      <div className="grid items-start gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <CaseDetails rc={rc} />
          <CaseCalls rc={rc} />
        </div>
        <div className="space-y-4">
          <CaseMoney rc={rc} />
          <CaseFiles rc={rc} />
          <CaseHistory items={rc.history} />
        </div>
      </div>
    </div>
  );
}

function CaseHeader({ rc }: { rc: ApiRefundCase }) {
  const navigate = useNavigate();
  const del = useDeleteRefundCase();
  const [editing, setEditing] = useState(false);
  const [approving, setApproving] = useState(false);
  const [rejecting, setRejecting] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const movedBatch = rc.current_batch != null && rc.current_batch !== rc.batch;

  return (
    <Card className="gap-0 p-0">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 px-5 py-4">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="text-xl leading-7 font-semibold tracking-[-0.4px]">{rc.reference}</h1>
            <RefundStatusBadge status={rc.status} label={rc.status_display} />
          </div>
          <p className="text-sm">
            <Link to={`/leads/${rc.lead}`} className="font-semibold hover:underline">
              {rc.name || "Student"}
            </Link>
            <span className="text-muted-foreground">
              {rc.student_code ? ` · ${rc.student_code}` : ""}
              {rc.phone ? ` · ${rc.phone}` : ""}
            </span>
          </p>
          <p className="text-muted-foreground text-sm">
            {rc.course_name}
            {rc.batch_name ? (
              <>
                {" · "}
                {rc.batch != null ? (
                  <Link to={`/batches/${rc.batch}`} className="hover:text-foreground hover:underline">
                    {rc.batch_name}
                  </Link>
                ) : (
                  rc.batch_name
                )}
              </>
            ) : (
              " · No batch"
            )}
            {movedBatch && (
              <>
                {" "}
                (now in{" "}
                {rc.current_batch_name ? (
                  <Link to={`/batches/${rc.current_batch}`} className="hover:text-foreground hover:underline">
                    {rc.current_batch_name}
                  </Link>
                ) : (
                  "another batch"
                )}
                )
              </>
            )}
            {" · "}Enrollment {cap(rc.enrollment_status).toLowerCase()}
            {rc.counselor_name ? ` · Counselor ${rc.counselor_name}` : ""}
          </p>
        </div>
        {(rc.can_edit || rc.can_decide || rc.can_delete) && (
          <div className="flex flex-wrap items-center gap-2">
            {rc.can_decide && (
              <>
                <Button size="sm" variant="brand" onClick={() => setApproving(true)}>
                  <Check /> Approve
                </Button>
                <Button size="sm" variant="outline" className="text-destructive" onClick={() => setRejecting(true)}>
                  <X /> Reject
                </Button>
              </>
            )}
            {(rc.can_edit || rc.can_delete) && (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button size="icon" variant="outline" className="size-8" aria-label="Case actions">
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {rc.can_edit && (
                    <DropdownMenuItem onSelect={() => setEditing(true)}>
                      <PencilLine /> Edit case
                    </DropdownMenuItem>
                  )}
                  {rc.can_delete && (
                    <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(true)}>
                      <Trash2 /> Delete case
                    </DropdownMenuItem>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </div>
        )}
      </div>

      <EditCaseDialog open={editing} onClose={() => setEditing(false)} rc={rc} />
      <ApproveCaseDialog open={approving} onClose={() => setApproving(false)} rc={rc} />
      <RejectCaseDialog open={rejecting} onClose={() => setRejecting(false)} rc={rc} />
      <AlertDialog open={deleting} onOpenChange={(o) => !o && setDeleting(false)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {rc.reference}?</AlertDialogTitle>
            <AlertDialogDescription>
              The case and its files are deleted. Its calls stay in {rc.name || "the student"}&apos;s call log.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Back</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90 text-white"
              disabled={del.isPending}
              onClick={(e) => {
                e.preventDefault();
                del.mutate(rc.id, { onSuccess: () => navigate("/refunds", { replace: true }) });
              }}
            >
              Delete case
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function Row({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-baseline justify-between gap-3 py-1.5 text-sm", className)}>
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium tabular-nums">{children}</span>
    </div>
  );
}

function CaseMoney({ rc }: { rc: ApiRefundCase }) {
  const m = rc.money;
  return (
    <Card className="gap-0 p-0">
      <div className="border-b px-5 py-3">
        <h2 className="font-semibold">Money</h2>
      </div>
      <div className="divide-border divide-y px-5 py-2">
        <div>
          <Row label="Fee">{formatNPR(Number(m.agreed))}</Row>
          <Row label="Paid">{formatNPR(Number(m.paid))}</Row>
          <Row label="Refunded">{formatNPR(Number(m.refunded))}</Row>
          <Row label="Refundable">{formatNPR(Number(m.refundable))}</Row>
          <Row label="Left to pay">{formatNPR(Number(m.left))}</Row>
        </div>
        <div className="py-1">
          <Row label="Asked">{formatNPR(Number(rc.requested_amount))}</Row>
          {rc.status === "approved" && rc.approved_amount != null && (
            <Row label="Refunded on this case" className="text-emerald-700">
              {formatNPR(Number(rc.approved_amount))}
            </Row>
          )}
        </div>
        {rc.status !== "open" && (
          <div className="space-y-1 py-2.5 text-sm">
            <p className="text-muted-foreground text-xs">
              {rc.status === "approved" ? "Approved" : "Rejected"}
              {rc.decided_by_name ? ` by ${rc.decided_by_name}` : ""}
              {rc.decided_at ? `, ${formatDateTime(rc.decided_at)}` : ""}
            </p>
            {rc.decision_reason && <p>“{rc.decision_reason}”</p>}
          </div>
        )}
      </div>
    </Card>
  );
}

function CaseDetails({ rc }: { rc: ApiRefundCase }) {
  const parent = [rc.parent_name, rc.parent_relation].filter(Boolean).join(", ");
  return (
    <Card className="gap-0 p-0">
      <div className="border-b px-5 py-3">
        <h2 className="font-semibold">Details</h2>
      </div>
      <div className="grid gap-4 px-5 py-4 sm:grid-cols-2">
        <div className="space-y-1 sm:col-span-2">
          <p className="text-muted-foreground text-xs">Reason</p>
          <p className="text-sm whitespace-pre-line">{rc.reason || "—"}</p>
        </div>
        <div className="space-y-1">
          <p className="text-muted-foreground text-xs">Parent</p>
          {parent || rc.parent_phone ? (
            <p className="text-sm">
              {parent || "—"}
              {rc.parent_phone && <span className="text-muted-foreground block tabular-nums">{rc.parent_phone}</span>}
            </p>
          ) : (
            <p className="text-muted-foreground text-sm">No parent&apos;s number</p>
          )}
        </div>
        <div className="space-y-1">
          <p className="text-muted-foreground text-xs">Given to</p>
          <p className="text-sm">{rc.assigned_to_name || "Not given to anyone"}</p>
        </div>
        <div className="space-y-1">
          <p className="text-muted-foreground text-xs">Opened</p>
          <p className="text-sm">
            {formatDateTime(rc.created_at)}
            {rc.created_by_name ? ` by ${rc.created_by_name}` : ""}
          </p>
        </div>
        <div className="space-y-1">
          <p className="text-muted-foreground text-xs">Enrolled</p>
          <p className="text-sm">{rc.enrollment_date ? formatDate(rc.enrollment_date) : "—"}</p>
        </div>
      </div>
    </Card>
  );
}

function CaseHistory({ items }: { items: ApiRefundHistoryItem[] }) {
  return (
    <Card className="gap-0 p-0">
      <div className="border-b px-5 py-3">
        <h2 className="font-semibold">History</h2>
      </div>
      <div className="px-5 py-3">
        {items.length === 0 ? (
          <p className="text-muted-foreground text-sm">Nothing yet.</p>
        ) : (
          <ol className="relative space-y-3 border-l pl-4">
            {items.map((h, i) => (
              <li key={`${h.at}-${i}`} className="relative">
                <span className={cn("absolute top-1.5 -left-[21px] size-2.5 rounded-full ring-2 ring-white", DOT[h.what])} />
                <p className="text-sm font-medium">{HISTORY_LABEL[h.what] ?? cap(h.what)}</p>
                {h.detail && <p className="text-sm">{h.detail}</p>}
                <p className="text-muted-foreground text-xs">
                  {formatDateTime(h.at)}
                  {h.by_name ? ` · ${h.by_name}` : ""}
                </p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </Card>
  );
}

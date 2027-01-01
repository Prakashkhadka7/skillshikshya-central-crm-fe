import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { useAuth } from "@/context/auth";
import { apiErrorMessage } from "@/lib/api";
import { useDebouncedValue } from "@/lib/use-debounced-value";
import { refundsService } from "@/services/refunds.service";
import type {
  RefundApproveBody,
  RefundCallBody,
  RefundCaseCreateBody,
  RefundCaseEditBody,
  RefundCaseParams,
  RefundFileBody,
  RefundReportParams,
} from "@/types/refunds";

/** The five refund rights; any one opens the Refunds page. */
export const REFUND_PERMS = [
  "lead.view_refundcase",
  "lead.add_refundcase",
  "lead.change_refundcase",
  "lead.delete_refundcase",
  "lead.decide_refundcase",
];

/** What the signed-in user may do on the Refunds page (a case's own buttons follow its can_* flags). */
export function useRefundRights() {
  const { hasPerm } = useAuth();
  return {
    /** Every case, the Report tab and Export. */
    seeAll: hasPerm("lead.view_refundcase"),
    open: hasPerm("lead.add_refundcase"),
    edit: hasPerm("lead.change_refundcase"),
    remove: hasPerm("lead.delete_refundcase"),
    decide: hasPerm("lead.decide_refundcase"),
    any: REFUND_PERMS.some(hasPerm),
  };
}

/** A case's change touches its list, the enrollment's money, the batch sheet and the lead's calls. */
function refresh(qc: QueryClient) {
  for (const key of ["refund-cases", "lead", "enrollments", "payments", "course-batches", "reports", "calls"]) {
    void qc.invalidateQueries({ queryKey: [key] });
  }
}

export function useRefundCases(params: RefundCaseParams, enabled = true) {
  return useQuery({
    queryKey: ["refund-cases", "list", params],
    queryFn: () => refundsService.list(params),
    enabled,
    placeholderData: keepPreviousData,
  });
}

/**
 * How many cases are given to me: the sidebar shows Refunds to someone with a
 * case but no refund right.
 */
export function useMyRefundCount(enabled = true) {
  const q = useQuery({
    queryKey: ["refund-cases", "mine-count"],
    queryFn: () => refundsService.list({ mine: true, page_size: 1 }),
    enabled,
    staleTime: 5 * 60_000,
    retry: false,
  });
  return q.data?.count ?? 0;
}

export function useRefundCase(id: number | null) {
  return useQuery({
    queryKey: ["refund-cases", "one", id],
    queryFn: () => refundsService.get(id as number),
    enabled: id != null,
  });
}

/** The student picker: enrollments that match, from 2 characters on. */
export function useRefundStudents(search: string, enabled = true) {
  const q = useDebouncedValue(search.trim(), 300);
  return useQuery({
    queryKey: ["refund-cases", "students", q],
    queryFn: () => refundsService.students(q),
    enabled: enabled && q.length >= 2,
    placeholderData: keepPreviousData,
  });
}

export function useRefundCalls(id: number | null) {
  return useQuery({
    queryKey: ["refund-cases", "calls", id],
    queryFn: () => refundsService.calls(id as number),
    enabled: id != null,
  });
}

export function useRefundReport(params: RefundReportParams, enabled = true) {
  return useQuery({
    queryKey: ["refund-cases", "report", params],
    queryFn: () => refundsService.report(params),
    enabled,
    placeholderData: keepPreviousData,
  });
}

/** Open a case. Errors are left to the form (field errors). */
export function useCreateRefundCase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: RefundCaseCreateBody) => refundsService.create(body),
    onSuccess: (c) => {
      toast.success(`Refund case ${c.reference} opened`);
      refresh(qc);
    },
  });
}

/** Edit an open case. Errors are left to the form. */
export function useUpdateRefundCase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: number; body: RefundCaseEditBody }) => refundsService.update(v.id, v.body),
    onSuccess: () => {
      toast.success("Refund case saved");
      refresh(qc);
    },
  });
}

/** Approve (with the amount refunded) or reject, each with a reason. Errors are left to the dialog. */
export function useDecideRefundCase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (
      v: { id: number; action: "approve"; body: RefundApproveBody } | { id: number; action: "reject"; reason: string },
    ) => (v.action === "approve" ? refundsService.approve(v.id, v.body) : refundsService.reject(v.id, v.reason)),
    onSuccess: (_c, v) => {
      toast.success(v.action === "approve" ? "Refund approved" : "Refund rejected");
      refresh(qc);
    },
  });
}

export function useDeleteRefundCase() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => refundsService.remove(id),
    onSuccess: () => {
      toast.success("Refund case deleted");
      refresh(qc);
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not delete the case")),
  });
}

/** Log a call on a case. Errors are left to the dialog. */
export function useLogRefundCall(id: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: RefundCallBody) => refundsService.logCall(id, body),
    onSuccess: () => {
      toast.success("Call logged");
      refresh(qc);
      void qc.invalidateQueries({ queryKey: ["call-minutes"] });
    },
  });
}

export function useAddRefundFile(id: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: RefundFileBody) => refundsService.addFile(id, body),
    onSuccess: () => {
      toast.success("File added");
      void qc.invalidateQueries({ queryKey: ["refund-cases"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not add the file")),
  });
}

export function useRemoveRefundFile(id: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (fileId: number) => refundsService.removeFile(id, fileId),
    onSuccess: () => {
      toast.success("File removed");
      void qc.invalidateQueries({ queryKey: ["refund-cases"] });
    },
    onError: (e) => toast.error(apiErrorMessage(e, "Could not remove the file")),
  });
}

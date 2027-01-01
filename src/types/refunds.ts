/** Refund cases (requirement 22): `frontend-refunds.md` on the backend. Money is a string. */

import type { JoinType } from "@/types";

export type RefundStatus = "open" | "approved" | "rejected";

export const REFUND_STATUS_LABEL: Record<RefundStatus, string> = {
  open: "Open",
  approved: "Approved",
  rejected: "Rejected",
};

/** The enrollment's money, live. */
export interface RefundMoney {
  agreed: string;
  paid: string;
  refunded: string;
  /** What was paid and not refunded yet: the most a case can ask for or approve. */
  refundable: string;
  left: string;
}

/** One enrollment in the student picker — GET refund-cases/students/?search=. */
export interface ApiRefundPick {
  enrollment: number;
  lead: number;
  student: number | null;
  student_code: string | null;
  name: string;
  phone: string | null;
  email: string | null;
  guardian_name: string | null;
  guardian_phone: string | null;
  guardian_relation: string | null;
  course: number;
  course_name: string;
  batch: number | null;
  batch_name: string | null;
  enrollment_status: string;
  enrollment_date: string | null;
  join_type: JoinType;
  counselor: number | null;
  counselor_name: string | null;
  money: RefundMoney;
  open_case: { id: number; reference?: string } | null;
  can_open: boolean;
  why_not: string | null;
}

export interface ApiRefundFile {
  id: number;
  name: string;
  file: string;
  uploaded_by: number | null;
  uploaded_by_name: string | null;
  uploaded_at: string;
}

export interface ApiRefundHistoryItem {
  at: string;
  by: number | null;
  by_name: string | null;
  what: "opened" | "edited" | "approved" | "rejected";
  detail: string;
}

export interface ApiRefundCase {
  id: number;
  reference: string;
  status: RefundStatus;
  status_display: string;
  enrollment: number;
  lead: number;
  student: number | null;
  student_code: string | null;
  name: string;
  phone: string | null;
  email: string | null;
  course: number;
  course_name: string;
  /** The batch they sat in when the case was opened. */
  batch: number | null;
  batch_name: string | null;
  /** Where they sit now. */
  current_batch: number | null;
  current_batch_name: string | null;
  enrollment_status: string;
  enrollment_date: string | null;
  counselor_name: string | null;
  money: RefundMoney;
  requested_amount: string;
  reason: string;
  parent_name: string;
  parent_phone: string;
  parent_relation: string;
  assigned_to: number | null;
  assigned_to_name: string | null;
  approved_amount: string | null;
  decision_reason: string;
  decided_by: number | null;
  decided_by_name: string | null;
  decided_at: string | null;
  /** The refund money entry an approval added. */
  adjustment: number | null;
  files: ApiRefundFile[];
  calls_count: number;
  last_call_at: string | null;
  history: ApiRefundHistoryItem[];
  created_by: number | null;
  created_by_name: string | null;
  created_at: string;
  updated_at: string;
  can_edit: boolean;
  can_decide: boolean;
  /** Log calls, add and remove files. */
  can_work: boolean;
  can_delete: boolean;
}

export interface RefundFileBody {
  file: string;
  name?: string;
}

export interface RefundCaseCreateBody {
  enrollment: number;
  requested_amount: string;
  reason: string;
  assigned_to?: number | null;
  /** Left out: the student's guardian. "": kept empty. */
  parent_name?: string;
  parent_phone?: string;
  parent_relation?: string;
  files?: RefundFileBody[];
}

export type RefundCaseEditBody = Partial<
  Pick<RefundCaseCreateBody, "requested_amount" | "reason" | "assigned_to" | "parent_name" | "parent_phone" | "parent_relation">
>;

export interface RefundApproveBody {
  approved_amount: string;
  reason: string;
  cancel_enrollment?: boolean;
}

export interface RefundCaseParams {
  status?: RefundStatus;
  mine?: boolean;
  assigned_to?: number;
  batch?: number;
  course?: number;
  enrollment?: number;
  lead?: number;
  opened_from?: string;
  opened_to?: string;
  search?: string;
  ordering?: string;
  page?: number;
  page_size?: number;
}

export type RefundCallContact = "student" | "parent" | "other";

export interface ApiRefundCall {
  id: number;
  lead: number;
  refund_case: number;
  contact: RefundCallContact;
  phone_number: string | null;
  call_timestamp: string;
  direction: "outbound" | "inbound" | "whatsapp";
  duration_seconds: number | null;
  duration_formatted: string;
  outcome: string | null;
  notes: string | null;
  recording_url: string | null;
  caller: string | null;
  created_by: number | null;
  created_by_name: string | null;
  created_at: string;
}

export interface RefundCallBody {
  contact?: RefundCallContact;
  phone_number?: string;
  call_timestamp?: string;
  direction?: "outbound" | "inbound" | "whatsapp";
  duration_seconds?: number;
  /** "2:30" or "2m 30s". */
  duration_input?: string;
  outcome?: string;
  notes?: string;
  recording_url?: string;
}

/** Counts and totals of one group in the report. */
export interface RefundReportCounts {
  cases: number;
  open: number;
  approved: number;
  rejected: number;
  requested_total: string;
  approved_total: string;
}

export interface ApiRefundReport {
  from: string;
  to: string;
  totals: RefundReportCounts;
  by_month: (RefundReportCounts & { month: string })[];
  by_counselor: (RefundReportCounts & { user: number | null; name: string; calls: number })[];
  by_batch: (RefundReportCounts & { batch: number | null; name: string; course_name: string | null })[];
  by_course: (RefundReportCounts & { course: number | null; name: string })[];
}

export interface RefundReportParams {
  from?: string;
  to?: string;
  assigned_to?: number;
  batch?: number;
  course?: number;
  status?: RefundStatus;
  mine?: boolean;
}

/** A refund case on the batch sheet: `refunded` (approved) and `refund_open`. */
export interface BatchRefundRow {
  case: number;
  reference: string;
  enrollment: number;
  lead: number;
  name: string;
  phone: string | null;
  student_id: string | null;
  enrollment_status: string;
  /** False when they left the batch (e.g. the approval cancelled the enrollment). */
  still_seated: boolean;
  requested_amount: string;
  approved_amount: string | null;
  reason: string;
  decision_reason: string;
  assigned_to_name: string | null;
  decided_by_name: string | null;
  decided_at: string | null;
  opened_at: string;
}

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Combobox } from "@/components/ui/combobox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useDecideRefundCase, useUpdateRefundCase } from "@/hooks/use-refunds";
import { useCounselors } from "@/hooks/use-users";
import { apiErrorMessage, fieldErrorsOf } from "@/lib/api";
import { formatNPR } from "@/lib/leads-format";
import type { ApiRefundCase, RefundCaseEditBody } from "@/types/refunds";

function FieldError({ children }: { children?: string }) {
  if (!children) return null;
  return <p className="text-destructive text-xs">{children}</p>;
}

function TopError({ children }: { children?: string }) {
  if (!children) return null;
  return <p className="bg-destructive/10 text-destructive rounded-md px-3 py-2 text-sm">{children}</p>;
}

/** Field errors under their fields; anything else (e.g. "already approved") on top. */
function splitErrors(e: unknown, fields: string[], fallback: string) {
  const all = fieldErrorsOf(e);
  const rest = Object.entries(all).filter(([k]) => !fields.includes(k));
  const top =
    rest.length > 0 ? rest.map(([, v]) => v).join(" ") : Object.keys(all).length === 0 ? apiErrorMessage(e, fallback) : "";
  return { fields: all, top };
}

/* ------------------------------------------------------------------ edit */

const EDIT_FIELDS = ["requested_amount", "reason", "assigned_to", "parent_name", "parent_phone", "parent_relation"];

/** Edit an open case: amount asked, reason, parent, who it is given to. Sends only what changed. */
export function EditCaseDialog({ open, onClose, rc }: { open: boolean; onClose: () => void; rc: ApiRefundCase }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">{open && <EditForm rc={rc} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function EditForm({ rc, onClose }: { rc: ApiRefundCase; onClose: () => void }) {
  const update = useUpdateRefundCase();
  const [amount, setAmount] = useState(String(Number(rc.requested_amount)));
  const [reason, setReason] = useState(rc.reason);
  const [parentName, setParentName] = useState(rc.parent_name ?? "");
  const [parentPhone, setParentPhone] = useState(rc.parent_phone ?? "");
  const [parentRelation, setParentRelation] = useState(rc.parent_relation ?? "");
  const [assignee, setAssignee] = useState(rc.assigned_to != null ? String(rc.assigned_to) : "");
  const [userSearch, setUserSearch] = useState("");
  const users = useCounselors(userSearch);
  const userOptions = (users.data?.results ?? []).map((u) => ({ value: String(u.id), label: u.name }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [top, setTop] = useState("");

  const body: RefundCaseEditBody = {};
  if (amount.trim() !== "" && Number(amount) !== Number(rc.requested_amount)) body.requested_amount = amount.trim();
  if (reason.trim() !== rc.reason.trim()) body.reason = reason.trim();
  if (parentName.trim() !== (rc.parent_name ?? "").trim()) body.parent_name = parentName.trim();
  if (parentPhone.trim() !== (rc.parent_phone ?? "").trim()) body.parent_phone = parentPhone.trim();
  if (parentRelation.trim() !== (rc.parent_relation ?? "").trim()) body.parent_relation = parentRelation.trim();
  const newAssignee = assignee ? Number(assignee) : null;
  if (newAssignee !== (rc.assigned_to ?? null)) body.assigned_to = newAssignee;
  const changed = Object.keys(body).length > 0;
  const bad = !(Number(amount) > 0) || !reason.trim();

  const clear = (k: string) => setErrors((e) => ({ ...e, [k]: "" }));

  function submit() {
    setErrors({});
    setTop("");
    update.mutate(
      { id: rc.id, body },
      {
        onSuccess: onClose,
        onError: (e) => {
          const r = splitErrors(e, EDIT_FIELDS, "Could not save the case");
          setErrors(r.fields);
          setTop(r.top);
        },
      },
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Edit {rc.reference}</DialogTitle>
        <DialogDescription>
          {rc.name} · {rc.course_name} · Refundable {formatNPR(Number(rc.money.refundable))}
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 py-2 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <TopError>{top}</TopError>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="rc-amount" required>
            Amount asked
          </Label>
          <Input
            id="rc-amount"
            type="number"
            inputMode="decimal"
            min={0}
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              clear("requested_amount");
            }}
          />
          <FieldError>{errors.requested_amount}</FieldError>
        </div>
        <div className="grid gap-2">
          <Label>Given to</Label>
          <Combobox
            value={assignee}
            onChange={(v) => {
              setAssignee(v);
              clear("assigned_to");
            }}
            onSearchChange={setUserSearch}
            options={userOptions}
            selectedLabel={rc.assigned_to != null && assignee === String(rc.assigned_to) ? rc.assigned_to_name ?? undefined : undefined}
            loading={users.isLoading}
            placeholder="Not given to anyone"
            searchPlaceholder="Search users…"
            emptyText="No users found."
          />
          {assignee && (
            <button
              type="button"
              className="text-muted-foreground hover:text-foreground w-fit text-xs underline-offset-2 hover:underline"
              onClick={() => setAssignee("")}
            >
              Not given to anyone
            </button>
          )}
          <FieldError>{errors.assigned_to}</FieldError>
        </div>
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="rc-reason" required>
            Reason
          </Label>
          <Textarea
            id="rc-reason"
            rows={3}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              clear("reason");
            }}
          />
          <FieldError>{errors.reason}</FieldError>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="rc-parent-name">Parent&apos;s name</Label>
          <Input
            id="rc-parent-name"
            value={parentName}
            onChange={(e) => {
              setParentName(e.target.value);
              clear("parent_name");
            }}
          />
          <FieldError>{errors.parent_name}</FieldError>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="rc-parent-relation">Relation</Label>
          <Input
            id="rc-parent-relation"
            placeholder="Father, mother…"
            value={parentRelation}
            onChange={(e) => {
              setParentRelation(e.target.value);
              clear("parent_relation");
            }}
          />
          <FieldError>{errors.parent_relation}</FieldError>
        </div>
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="rc-parent-phone">Parent&apos;s phone</Label>
          <Input
            id="rc-parent-phone"
            inputMode="tel"
            value={parentPhone}
            onChange={(e) => {
              setParentPhone(e.target.value);
              clear("parent_phone");
            }}
          />
          <FieldError>{errors.parent_phone}</FieldError>
        </div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="brand" loading={update.isPending} disabled={update.isPending || !changed || bad} onClick={submit}>
          Save changes
        </Button>
      </DialogFooter>
    </>
  );
}

/* --------------------------------------------------------------- approve */

/** Approve with the amount refunded (it adds a refund to the enrollment), optionally cancelling the enrollment. */
export function ApproveCaseDialog({ open, onClose, rc }: { open: boolean; onClose: () => void; rc: ApiRefundCase }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">{open && <ApproveForm rc={rc} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function ApproveForm({ rc, onClose }: { rc: ApiRefundCase; onClose: () => void }) {
  const decide = useDecideRefundCase();
  const refundable = Number(rc.money.refundable);
  const [amount, setAmount] = useState(String(Number(rc.requested_amount)));
  const [reason, setReason] = useState("");
  const [cancel, setCancel] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [top, setTop] = useState("");
  const n = Number(amount);
  const amountError = amount === "" ? "" : !(n > 0) ? "The amount must be more than 0." : n > refundable ? `Only ${formatNPR(refundable)} can be refunded.` : "";

  function submit() {
    setErrors({});
    setTop("");
    decide.mutate(
      {
        id: rc.id,
        action: "approve",
        body: { approved_amount: amount.trim(), reason: reason.trim(), cancel_enrollment: cancel },
      },
      {
        onSuccess: onClose,
        onError: (e) => {
          const r = splitErrors(e, ["approved_amount", "reason", "cancel_enrollment"], "Could not approve the case");
          setErrors(r.fields);
          setTop(r.top);
        },
      },
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Approve {rc.reference}</DialogTitle>
        <DialogDescription>
          {rc.name} asked for {formatNPR(Number(rc.requested_amount))}. A refund of the amount below is added to the
          enrollment.
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 py-2">
        <TopError>{top}</TopError>
        <div className="grid gap-2">
          <Label htmlFor="rc-approve-amount" required>
            Amount refunded
          </Label>
          <Input
            id="rc-approve-amount"
            type="number"
            inputMode="decimal"
            min={0}
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              setErrors((x) => ({ ...x, approved_amount: "" }));
            }}
          />
          {amountError || errors.approved_amount ? (
            <FieldError>{amountError || errors.approved_amount}</FieldError>
          ) : (
            <p className="text-muted-foreground text-xs">Refundable: {formatNPR(refundable)}</p>
          )}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="rc-approve-reason" required>
            Reason
          </Label>
          <Textarea
            id="rc-approve-reason"
            rows={3}
            placeholder="Why the refund is approved"
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setErrors((x) => ({ ...x, reason: "" }));
            }}
          />
          <FieldError>{errors.reason}</FieldError>
        </div>
        <label className="flex items-start gap-2 text-sm">
          <Checkbox className="mt-0.5" checked={cancel} onCheckedChange={(v) => setCancel(v === true)} />
          <span>
            Also cancel the enrollment (the student leaves the batch)
            <span className="text-muted-foreground block text-xs">Their seat is freed. Noted in the enrollment history.</span>
          </span>
        </label>
        <FieldError>{errors.cancel_enrollment}</FieldError>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Back
        </Button>
        <Button
          variant="brand"
          loading={decide.isPending}
          disabled={decide.isPending || !(n > 0) || !!amountError || !reason.trim()}
          onClick={submit}
        >
          Approve refund
        </Button>
      </DialogFooter>
    </>
  );
}

/* ---------------------------------------------------------------- reject */

/** Reject with a reason. Nothing is refunded. */
export function RejectCaseDialog({ open, onClose, rc }: { open: boolean; onClose: () => void; rc: ApiRefundCase }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">{open && <RejectForm rc={rc} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function RejectForm({ rc, onClose }: { rc: ApiRefundCase; onClose: () => void }) {
  const decide = useDecideRefundCase();
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [top, setTop] = useState("");

  function submit() {
    setError("");
    setTop("");
    decide.mutate(
      { id: rc.id, action: "reject", reason: reason.trim() },
      {
        onSuccess: onClose,
        onError: (e) => {
          const r = splitErrors(e, ["reason"], "Could not reject the case");
          setError(r.fields.reason ?? "");
          setTop(r.top);
        },
      },
    );
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Reject {rc.reference}?</DialogTitle>
        <DialogDescription>
          {rc.name} asked for {formatNPR(Number(rc.requested_amount))}. Nothing is refunded.
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 py-2">
        <TopError>{top}</TopError>
        <div className="grid gap-2">
          <Label htmlFor="rc-reject-reason" required>
            Reason
          </Label>
          <Textarea
            id="rc-reject-reason"
            rows={3}
            placeholder="Why the refund is rejected"
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setError("");
            }}
          />
          <FieldError>{error}</FieldError>
        </div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Back
        </Button>
        <Button variant="destructive" loading={decide.isPending} disabled={decide.isPending || !reason.trim()} onClick={submit}>
          Reject refund
        </Button>
      </DialogFooter>
    </>
  );
}

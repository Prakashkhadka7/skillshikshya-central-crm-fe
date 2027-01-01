import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useLedgerOptions } from "@/hooks/use-ledger";
import { apiErrorMessage, fieldErrorsOf } from "@/lib/api";
import { formatDateTime } from "@/lib/leads-format";
import { leadsService } from "@/services/leads.service";
import type { ApiLeadPayload, ApiLeadSheetRow, ApiLeadSheetRowBody, ApiLeadSheetRowEdit, ApiLedgerLead } from "@/types/leads-api";

/** The sheet's Enrollment values. Enrolled lets them repeat a batch for free. */
const ENROLLMENT = ["Enrolled", "Not Enrolled"];
const NONE = "__none__";

/** The sheet's remarks column, if the row has one. */
function remarksOf(lead: ApiLedgerLead) {
  return lead.sheet?.columns.find(([name]) => /remarks/i.test(name))?.[1] ?? "";
}

/**
 * Edit a Ledger row: the lead's name, phone and email, and its newest old-sheet
 * row (course, call status, remarks, enrollment). Only what changed is sent.
 */
export function LedgerEditDialog({ lead, onClose }: { lead: ApiLedgerLead | null; onClose: () => void }) {
  return (
    <Dialog open={lead != null} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">{lead && <EditForm lead={lead} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function EditForm({ lead, onClose }: { lead: ApiLedgerLead; onClose: () => void }) {
  const qc = useQueryClient();
  const optionsQ = useLedgerOptions();
  const row = lead.sheet;
  const start = {
    name: lead.full_name ?? "",
    phone: lead.phone ?? "",
    email: lead.email ?? "",
    course: row?.course_name ?? "",
    callStatus: row?.call_status ?? "",
    remarks: remarksOf(lead),
    enrollment: row?.enrollment_status ?? "",
  };
  const [name, setName] = useState(start.name);
  const [phone, setPhone] = useState(start.phone);
  const [email, setEmail] = useState(start.email);
  const [course, setCourse] = useState(start.course);
  const [callStatus, setCallStatus] = useState(start.callStatus);
  const [remarks, setRemarks] = useState(start.remarks);
  const [enrollment, setEnrollment] = useState(start.enrollment);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [topError, setTopError] = useState("");
  const [saving, setSaving] = useState(false);

  const leadBody: ApiLeadPayload = {};
  if (name.trim() !== start.name.trim()) leadBody.full_name = name.trim();
  if (phone.trim() !== start.phone.trim()) leadBody.phone = phone.trim() || null;
  if (email.trim() !== start.email.trim()) leadBody.email = email.trim() || null;
  const rowBody: ApiLeadSheetRowBody = {};
  if (row) {
    if (course.trim() !== start.course.trim()) rowBody.course_name = course.trim();
    if (callStatus.trim() !== start.callStatus.trim()) rowBody.call_status = callStatus.trim();
    if (remarks.trim() !== start.remarks.trim()) rowBody.remarks = remarks.trim();
    if (enrollment !== start.enrollment) rowBody.enrollment_status = enrollment;
  }
  const leadChanged = Object.keys(leadBody).length > 0;
  const rowChanged = Object.keys(rowBody).length > 0;
  // The sheet's own values (e.g. "Not Enrolled") may differ in case from the picks.
  const enrollmentChoices = [...ENROLLMENT];
  if (start.enrollment && !enrollmentChoices.some((v) => v === start.enrollment)) enrollmentChoices.push(start.enrollment);

  async function save() {
    setSaving(true);
    setErrors({});
    setTopError("");
    let done = 0;
    try {
      if (leadChanged) {
        await leadsService.update(lead.id, leadBody);
        done++;
      }
      if (rowChanged && row) {
        try {
          await leadsService.updateSheetRow(lead.id, row.id, rowBody);
          done++;
        } catch (e) {
          // Name, phone and email went through: say so, with the sheet's errors.
          if (done) {
            const fields = fieldErrorsOf(e);
            setErrors(fields);
            setTopError(
              `Name, phone and email were saved. ${Object.keys(fields).length ? "Fix the sheet values below." : apiErrorMessage(e, "The sheet values could not be saved.")}`,
            );
            return;
          }
          throw e;
        }
      }
      toast.success("Ledger row saved");
      onClose();
    } catch (e) {
      const fields = fieldErrorsOf(e);
      setErrors(fields);
      if (Object.keys(fields).length === 0) setTopError(apiErrorMessage(e, "Could not save"));
    } finally {
      setSaving(false);
      if (done > 0) {
        void qc.invalidateQueries({ queryKey: ["leads"] });
        void qc.invalidateQueries({ queryKey: ["lead"] });
      }
    }
  }

  const err = (key: string) => errors[key] && <p className="text-destructive text-xs">{errors[key]}</p>;

  return (
    <>
      <DialogHeader>
        <DialogTitle>Edit ledger row</DialogTitle>
        <DialogDescription>
          {lead.full_name || "Lead"}
          {row ? ` · ${row.sheet} sheet` : lead.ledger_source === "otj" ? " · OTJ completed" : ""}
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 py-2 sm:grid-cols-2">
        {topError && (
          <p className="bg-destructive/10 text-destructive rounded-md px-3 py-2 text-sm sm:col-span-2">{topError}</p>
        )}
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="ledger-name">Name</Label>
          <Input id="ledger-name" value={name} onChange={(e) => setName(e.target.value)} />
          {err("full_name")}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="ledger-phone">Phone</Label>
          <Input id="ledger-phone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          {err("phone")}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="ledger-email">Email</Label>
          <Input id="ledger-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          {err("email")}
        </div>
        {row && (
          <>
            <p className="text-muted-foreground border-t pt-3 text-xs font-medium tracking-wide uppercase sm:col-span-2">
              From the old sheet
            </p>
            <div className="grid gap-2">
              <Label htmlFor="ledger-course">Course</Label>
              <Input id="ledger-course" list="ledger-courses" value={course} onChange={(e) => setCourse(e.target.value)} />
              <datalist id="ledger-courses">
                {(optionsQ.data?.course ?? []).map((o) => (
                  <option key={o.value} value={o.value} />
                ))}
              </datalist>
              {err("course_name")}
            </div>
            <div className="grid gap-2">
              <Label htmlFor="ledger-call-status">Call status</Label>
              <Input
                id="ledger-call-status"
                list="ledger-call-statuses"
                value={callStatus}
                onChange={(e) => setCallStatus(e.target.value)}
              />
              <datalist id="ledger-call-statuses">
                {(optionsQ.data?.call_status ?? []).map((o) => (
                  <option key={o.value} value={o.value} />
                ))}
              </datalist>
              {err("call_status")}
            </div>
            <div className="grid gap-2 sm:col-span-2">
              <Label htmlFor="ledger-enrollment">Enrollment</Label>
              <Select value={enrollment || NONE} onValueChange={(v) => setEnrollment(v === NONE ? "" : v)}>
                <SelectTrigger id="ledger-enrollment">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Not set</SelectItem>
                  {enrollmentChoices.map((v) => (
                    <SelectItem key={v} value={v}>
                      {v}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-muted-foreground text-xs">Enrolled: they joined before the CRM and can repeat a batch for free.</p>
              {err("enrollment_status")}
            </div>
            <div className="grid gap-2 sm:col-span-2">
              <Label htmlFor="ledger-remarks">Remarks</Label>
              <Textarea id="ledger-remarks" rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
              {err("remarks")}
            </div>
            <EditHistory row={row} />
          </>
        )}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="brand" loading={saving} disabled={saving || (!leadChanged && !rowChanged)} onClick={save}>
          Save changes
        </Button>
      </DialogFooter>
    </>
  );
}

const FIELD_LABEL: Record<keyof ApiLeadSheetRowEdit["changes"], string> = {
  course_name: "Course",
  call_status: "Call status",
  enrollment_status: "Enrollment",
  remarks: "Remarks",
};

/** "Last edited by …" and the row's changes, newest first. */
function EditHistory({ row }: { row: ApiLeadSheetRow }) {
  const edits = row.edits ?? [];
  if (!row.edited_at && edits.length === 0) return null;
  return (
    <div className="text-muted-foreground grid gap-1.5 border-t pt-3 text-xs sm:col-span-2">
      {row.edited_at && (
        <p>
          Last edited by {row.edited_by_name || "someone"} on {formatDateTime(row.edited_at)}
        </p>
      )}
      {edits.length > 0 && (
        <ul className="max-h-32 space-y-1 overflow-y-auto">
          {[...edits].reverse().map((e, i) => (
            <li key={`${e.at}-${i}`}>
              <span className="text-foreground">{formatDateTime(e.at)}</span> · {e.by_name || "someone"}:{" "}
              {Object.entries(e.changes)
                .map(([k, v]) => `${FIELD_LABEL[k as keyof typeof FIELD_LABEL] ?? k} "${v?.[0] || "—"}" → "${v?.[1] || "—"}"`)
                .join(", ")}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

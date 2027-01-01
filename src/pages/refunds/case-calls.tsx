import { PhoneCall, PhoneIncoming, PhoneOutgoing } from "lucide-react";
import { useState } from "react";
import { Segmented } from "@/components/segmented";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useLogRefundCall, useRefundCalls } from "@/hooks/use-refunds";
import { apiErrorMessage, fieldErrorsOf } from "@/lib/api";
import { formatDateTime, formatDateToNepalIso, toNepalIso } from "@/lib/leads-format";
import type { ApiRefundCase, RefundCallBody, RefundCallContact } from "@/types/refunds";

const CONTACT_LABEL: Record<RefundCallContact, string> = { student: "Student", parent: "Parent", other: "Other" };
const DIRECTION_LABEL = { outbound: "Outgoing", inbound: "Incoming", whatsapp: "WhatsApp" } as const;
type Direction = keyof typeof DIRECTION_LABEL;

/** The case's calls, newest first, with Log call for whoever can work the case. */
export function CaseCalls({ rc }: { rc: ApiRefundCase }) {
  const q = useRefundCalls(rc.id);
  const [logging, setLogging] = useState(false);
  const calls = q.data ?? [];
  const canLog = rc.can_work && rc.status === "open";

  return (
    <Card className="gap-0 p-0">
      <div className="flex items-center justify-between gap-2 border-b px-5 py-3">
        <h2 className="font-semibold">
          Calls <span className="text-muted-foreground font-normal">· {rc.calls_count}</span>
        </h2>
        {canLog && (
          <Button size="sm" variant="outline" onClick={() => setLogging(true)}>
            <PhoneCall /> Log call
          </Button>
        )}
      </div>
      <div className="px-5 py-2">
        {q.isLoading ? (
          <Skeleton className="my-2 h-14 w-full" />
        ) : q.isError ? (
          <p className="text-destructive py-3 text-sm">{apiErrorMessage(q.error, "Could not load the calls")}</p>
        ) : calls.length === 0 ? (
          <p className="text-muted-foreground py-3 text-sm">No calls logged yet.</p>
        ) : (
          <ul className="divide-border divide-y">
            {calls.map((c) => (
              <li key={c.id} className="space-y-1 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
                    <Badge variant={c.contact === "parent" ? "brand" : "secondary"}>
                      {CONTACT_LABEL[c.contact] ?? c.contact}
                    </Badge>
                    <span className="inline-flex items-center gap-1 font-medium tabular-nums">
                      {c.direction === "inbound" ? (
                        <PhoneIncoming className="text-muted-foreground size-3.5" />
                      ) : (
                        <PhoneOutgoing className="text-muted-foreground size-3.5" />
                      )}
                      {c.phone_number || "—"}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {DIRECTION_LABEL[c.direction] ?? c.direction}
                      {c.duration_formatted ? ` · ${c.duration_formatted}` : ""}
                    </span>
                  </div>
                  <span className="text-muted-foreground text-xs">
                    {formatDateTime(c.call_timestamp)}
                    {c.created_by_name || c.caller ? ` · by ${c.created_by_name || c.caller}` : ""}
                  </span>
                </div>
                {c.outcome && <p className="text-sm">{c.outcome}</p>}
                {c.notes && <p className="text-muted-foreground text-xs whitespace-pre-line">{c.notes}</p>}
                {c.recording_url && (
                  <a
                    href={c.recording_url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-brand-container text-xs font-medium hover:underline"
                  >
                    Recording
                  </a>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
      <LogCallDialog open={logging} onClose={() => setLogging(false)} rc={rc} />
    </Card>
  );
}

const CALL_FIELDS = [
  "contact",
  "phone_number",
  "call_timestamp",
  "direction",
  "duration_seconds",
  "duration_input",
  "outcome",
  "notes",
  "recording_url",
];

/** Log a call to the student, a parent, or someone else. Refund calls are lead calls: they use call minutes. */
function LogCallDialog({ open, onClose, rc }: { open: boolean; onClose: () => void; rc: ApiRefundCase }) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">{open && <LogCallForm rc={rc} onClose={onClose} />}</DialogContent>
    </Dialog>
  );
}

function LogCallForm({ rc, onClose }: { rc: ApiRefundCase; onClose: () => void }) {
  const log = useLogRefundCall(rc.id);
  const hasParent = !!rc.parent_phone?.trim();
  const [contact, setContact] = useState<RefundCallContact>("student");
  const [other, setOther] = useState("");
  const [direction, setDirection] = useState<Direction>("outbound");
  const [at, setAt] = useState(() => formatDateToNepalIso(new Date()).slice(0, 16));
  const [duration, setDuration] = useState("");
  const [outcome, setOutcome] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [top, setTop] = useState("");

  // The number the call goes to: the server fills it for Student and Parent.
  const number = contact === "student" ? rc.phone || "" : contact === "parent" ? rc.parent_phone : other;
  const missingNumber = contact === "other" ? !other.trim() : contact === "student" ? !rc.phone : !hasParent;
  const clear = (k: string) => setErrors((e) => ({ ...e, [k]: "" }));

  function submit() {
    setErrors({});
    setTop("");
    const body: RefundCallBody = {
      contact,
      direction,
      call_timestamp: toNepalIso(at),
      ...(contact === "other" ? { phone_number: other.trim() } : {}),
      ...(duration.trim() ? { duration_input: duration.trim() } : {}),
      ...(outcome.trim() ? { outcome: outcome.trim() } : {}),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    };
    log.mutate(body, {
      onSuccess: onClose,
      onError: (e) => {
        const all = fieldErrorsOf(e);
        const rest = Object.entries(all).filter(([k]) => !CALL_FIELDS.includes(k));
        setErrors(all);
        // "Insufficient call minutes…", "already approved" and the like.
        if (rest.length > 0 || Object.keys(all).length === 0) {
          setTop(rest.map(([, v]) => v).join(" ") || apiErrorMessage(e, "Could not log the call"));
        }
      },
    });
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>Log call</DialogTitle>
        <DialogDescription>
          {rc.reference} · {rc.name}. Saved in the lead&apos;s calls too, and uses call minutes (WhatsApp doesn&apos;t).
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 py-2 sm:grid-cols-2">
        {top && (
          <p className="bg-destructive/10 text-destructive rounded-md px-3 py-2 text-sm sm:col-span-2">{top}</p>
        )}
        <div className="grid gap-2 sm:col-span-2">
          <Label>Who did you call?</Label>
          <Segmented<RefundCallContact>
            label="Who did you call?"
            value={contact}
            onChange={(v) => {
              setContact(v);
              clear("phone_number");
            }}
            options={[
              { value: "student", label: "Student" },
              {
                value: "parent",
                label: "Parent",
                disabled: !hasParent,
                title: hasParent ? undefined : "Add the parent's number with Edit",
              },
              { value: "other", label: "Other" },
            ]}
          />
          {contact === "other" ? (
            <Input
              inputMode="tel"
              placeholder="Number called"
              value={other}
              onChange={(e) => {
                setOther(e.target.value);
                clear("phone_number");
              }}
            />
          ) : (
            <p className="text-muted-foreground text-xs">
              {number ? (
                <>
                  Calls <span className="text-foreground font-medium tabular-nums">{number}</span>
                  {contact === "parent" && rc.parent_name ? ` (${rc.parent_name}${rc.parent_relation ? `, ${rc.parent_relation}` : ""})` : ""}
                </>
              ) : (
                "No number on file: pick Other and type it."
              )}
            </p>
          )}
          {!hasParent && (
            <p className="text-muted-foreground text-xs">No parent&apos;s number yet: add it with Edit to call a parent.</p>
          )}
          {errors.phone_number && <p className="text-destructive text-xs">{errors.phone_number}</p>}
        </div>
        <div className="grid gap-2">
          <Label>Direction</Label>
          <Segmented<Direction>
            label="Direction"
            value={direction}
            onChange={setDirection}
            options={(Object.keys(DIRECTION_LABEL) as Direction[]).map((d) => ({ value: d, label: DIRECTION_LABEL[d] }))}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="rc-call-at">When</Label>
          <Input
            id="rc-call-at"
            type="datetime-local"
            value={at}
            onChange={(e) => {
              setAt(e.target.value);
              clear("call_timestamp");
            }}
          />
          {errors.call_timestamp && <p className="text-destructive text-xs">{errors.call_timestamp}</p>}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="rc-call-duration">Duration</Label>
          <Input
            id="rc-call-duration"
            placeholder="2:30 or 2m 30s"
            value={duration}
            onChange={(e) => {
              setDuration(e.target.value);
              clear("duration_input");
            }}
          />
          {errors.duration_input || errors.duration_seconds ? (
            <p className="text-destructive text-xs">{errors.duration_input || errors.duration_seconds}</p>
          ) : null}
        </div>
        <div className="grid gap-2">
          <Label htmlFor="rc-call-outcome">Outcome</Label>
          <Input
            id="rc-call-outcome"
            placeholder="Agrees to stay, wants full refund…"
            value={outcome}
            onChange={(e) => {
              setOutcome(e.target.value);
              clear("outcome");
            }}
          />
          {errors.outcome && <p className="text-destructive text-xs">{errors.outcome}</p>}
        </div>
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="rc-call-notes">Notes</Label>
          <Textarea
            id="rc-call-notes"
            rows={2}
            value={notes}
            onChange={(e) => {
              setNotes(e.target.value);
              clear("notes");
            }}
          />
          {errors.notes && <p className="text-destructive text-xs">{errors.notes}</p>}
        </div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="brand" loading={log.isPending} disabled={log.isPending || missingNumber} onClick={submit}>
          Log call
        </Button>
      </DialogFooter>
    </>
  );
}

import axios from "axios";
import { ArrowLeft, FileUp, Paperclip, Search, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useCreateRefundCase, useRefundStudents } from "@/hooks/use-refunds";
import { useCounselors } from "@/hooks/use-users";
import { apiErrorMessage, fieldErrorsOf } from "@/lib/api";
import { formatNPR } from "@/lib/leads-format";
import { cn } from "@/lib/utils";
import { uploadService } from "@/services/upload.service";
import type { ApiRefundPick, RefundCaseCreateBody } from "@/types/refunds";

/** A file picked for the case: uploading, then its address. */
interface PickedFile {
  key: string;
  name: string;
  url: string | null;
  error?: string;
}

const label = (s: string) => s.replace(/_/g, " ");

/**
 * Open a refund case: pick the student's enrollment, then the amount asked,
 * the reason, the parent's number, who it's given to, and files.
 */
export function NewRefundCaseDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  onCreated: (id: number) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        {open && <NewCaseForm onClose={onClose} onCreated={onCreated} />}
      </DialogContent>
    </Dialog>
  );
}

function NewCaseForm({ onClose, onCreated }: { onClose: () => void; onCreated: (id: number) => void }) {
  const [picked, setPicked] = useState<ApiRefundPick | null>(null);
  return picked ? (
    <CaseDetails pick={picked} onBack={() => setPicked(null)} onClose={onClose} onCreated={onCreated} />
  ) : (
    <StudentPicker onPick={setPicked} onClose={onClose} />
  );
}

/* --------------------------------------------------------- 1. the student */

function StudentPicker({ onPick, onClose }: { onPick: (p: ApiRefundPick) => void; onClose: () => void }) {
  const [search, setSearch] = useState("");
  const q = useRefundStudents(search);
  const short = search.trim().length < 2;
  const rows = short ? [] : (q.data ?? []);

  return (
    <>
      <DialogHeader>
        <DialogTitle>New refund case</DialogTitle>
        <DialogDescription>Find the student. Each course they are enrolled in shows on its own.</DialogDescription>
      </DialogHeader>
      <div className="relative">
        <Search className="text-muted-foreground absolute top-2.5 left-3 size-4" />
        <Input
          autoFocus
          className="pl-9"
          placeholder="Name, phone, email, student ID or lead number"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>
      <div className="max-h-[55vh] min-h-32 overflow-y-auto rounded-lg border">
        {short ? (
          <p className="text-muted-foreground p-6 text-center text-sm">Type at least 2 letters to search.</p>
        ) : q.isLoading ? (
          <div className="space-y-2 p-3">
            <Skeleton className="h-14 w-full" />
            <Skeleton className="h-14 w-full" />
          </div>
        ) : q.isError ? (
          <p className="text-destructive p-6 text-center text-sm">
            {apiErrorMessage(q.error, "Could not search the students.")}
          </p>
        ) : rows.length === 0 ? (
          <p className="text-muted-foreground p-6 text-center text-sm">No enrolled student matches.</p>
        ) : (
          <ul className="divide-border divide-y">
            {rows.map((r) => (
              <li key={r.enrollment}>
                <button
                  type="button"
                  disabled={!r.can_open}
                  onClick={() => onPick(r)}
                  className={cn(
                    "w-full px-3 py-2.5 text-left",
                    r.can_open ? "hover:bg-muted/60 cursor-pointer" : "cursor-not-allowed opacity-60",
                  )}
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-medium">
                      {r.name}
                      {r.student_code && (
                        <span className="text-muted-foreground ml-2 font-mono text-xs font-normal">{r.student_code}</span>
                      )}
                    </p>
                    <p className="text-sm tabular-nums">
                      Paid {formatNPR(Number(r.money.paid))} ·{" "}
                      <span className="font-medium">Refundable {formatNPR(Number(r.money.refundable))}</span>
                    </p>
                  </div>
                  <p className="text-muted-foreground text-xs">
                    {[r.phone, r.course_name, r.batch_name || "No batch", r.counselor_name && `Counselor ${r.counselor_name}`]
                      .filter(Boolean)
                      .join(" · ")}{" "}
                    <Badge variant="secondary" className="ml-1 px-1.5 py-0 text-[10px] capitalize">
                      {label(r.enrollment_status)}
                    </Badge>
                  </p>
                  {!r.can_open && r.why_not && (
                    <p className="mt-1 text-xs text-amber-700">
                      {r.why_not}
                      {r.open_case && (
                        <>
                          {" "}
                          <Link
                            to={`/refunds/${r.open_case.id}`}
                            className="text-brand-container font-medium hover:underline"
                            onClick={(e) => {
                              e.stopPropagation();
                              onClose();
                            }}
                          >
                            Open the case
                          </Link>
                        </>
                      )}
                    </p>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
      </DialogFooter>
    </>
  );
}

/* ------------------------------------------------------ 2. the case itself */

/** The server's message for a file (`files: [{file: ["…"]}, …]`). */
function fileErrorOf(error: unknown): string | null {
  if (!axios.isAxiosError(error)) return null;
  const files = (error.response?.data as { files?: unknown } | undefined)?.files;
  if (!Array.isArray(files)) return typeof files === "string" ? files : null;
  for (const f of files) {
    if (typeof f === "string") return f;
    if (f && typeof f === "object") {
      const v = Object.values(f as Record<string, unknown>)[0];
      if (v) return Array.isArray(v) ? String(v[0]) : String(v);
    }
  }
  return null;
}

function CaseDetails({
  pick,
  onBack,
  onClose,
  onCreated,
}: {
  pick: ApiRefundPick;
  onBack: () => void;
  onClose: () => void;
  onCreated: (id: number) => void;
}) {
  const create = useCreateRefundCase();
  const refundable = Number(pick.money.refundable);
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const guardian = {
    name: pick.guardian_name ?? "",
    phone: pick.guardian_phone ?? "",
    relation: pick.guardian_relation ?? "",
  };
  const [parentName, setParentName] = useState(guardian.name);
  const [parentPhone, setParentPhone] = useState(guardian.phone);
  const [parentRelation, setParentRelation] = useState(guardian.relation);
  const [assignee, setAssignee] = useState(pick.counselor != null ? String(pick.counselor) : "");
  const [userSearch, setUserSearch] = useState("");
  const usersQ = useCounselors(userSearch);
  const userOptions = (usersQ.data?.results ?? []).map((u) => ({ value: String(u.id), label: u.name }));
  const [files, setFiles] = useState<PickedFile[]>([]);
  const fileInput = useRef<HTMLInputElement>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [topError, setTopError] = useState("");

  const amountNum = Number(amount);
  const amountError =
    amount === ""
      ? null
      : !(amountNum > 0)
        ? "The amount must be more than 0."
        : amountNum > refundable
          ? `Only ${formatNPR(refundable)} can be refunded: what was paid and not refunded yet.`
          : null;
  const uploading = files.some((f) => f.url == null && !f.error);
  const ready = amountNum > 0 && !amountError && !!reason.trim() && !uploading;

  function addFiles(list: FileList | null) {
    if (!list) return;
    for (const file of Array.from(list)) {
      const key = `${file.name}-${file.size}-${Math.random().toString(36).slice(2)}`;
      const name = file.name.replace(/\.[^.]+$/, "");
      setFiles((fs) => [...fs, { key, name, url: null }]);
      uploadService.upload(file, "refund-cases").then(
        (up) => setFiles((fs) => fs.map((f) => (f.key === key ? { ...f, url: up.url } : f))),
        (e) =>
          setFiles((fs) =>
            fs.map((f) => (f.key === key ? { ...f, error: apiErrorMessage(e, "Upload failed") } : f)),
          ),
      );
    }
  }

  function submit() {
    setErrors({});
    setTopError("");
    // The parent fields: left out while they still show the student's guardian
    // (the server takes it); sent as typed once changed, "" keeps them empty.
    const parent: Partial<RefundCaseCreateBody> = {};
    if (parentName.trim() !== guardian.name) parent.parent_name = parentName.trim();
    if (parentPhone.trim() !== guardian.phone) parent.parent_phone = parentPhone.trim();
    if (parentRelation.trim() !== guardian.relation) parent.parent_relation = parentRelation.trim();
    const body: RefundCaseCreateBody = {
      enrollment: pick.enrollment,
      requested_amount: amount.trim(),
      reason: reason.trim(),
      ...(assignee ? { assigned_to: Number(assignee) } : {}),
      ...parent,
      ...(files.some((f) => f.url)
        ? {
            files: files
              .filter((f) => f.url)
              .map((f) => ({ file: f.url as string, ...(f.name.trim() ? { name: f.name.trim() } : {}) })),
          }
        : {}),
    };
    create.mutate(body, {
      onSuccess: (c) => {
        onClose();
        onCreated(c.id);
      },
      onError: (e) => {
        const f = fieldErrorsOf(e);
        const fileError = fileErrorOf(e);
        if (fileError) f.files = fileError;
        setErrors(f);
        const known = ["requested_amount", "reason", "assigned_to", "parent_name", "parent_phone", "parent_relation", "files"];
        const rest = Object.entries(f).filter(([k]) => !known.includes(k));
        if (rest.length > 0 || Object.keys(f).length === 0) {
          const msg = rest.map(([, v]) => v).join(" ") || apiErrorMessage(e, "Could not open the case");
          setTopError(msg);
          if (Object.keys(f).length === 0) toast.error(msg);
        }
      },
    });
  }

  const clear = (k: string) => setErrors((e) => ({ ...e, [k]: "" }));

  return (
    <>
      <DialogHeader>
        <DialogTitle>New refund case</DialogTitle>
        <DialogDescription asChild>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <button
              type="button"
              className="text-brand-container inline-flex items-center gap-1 font-medium hover:underline"
              onClick={onBack}
            >
              <ArrowLeft className="size-3.5" /> Another student
            </button>
          </div>
        </DialogDescription>
      </DialogHeader>

      <div className="bg-muted/40 grid gap-1 rounded-lg border p-3 text-sm sm:grid-cols-2">
        <div>
          <p className="font-semibold">
            {pick.name}
            {pick.student_code && (
              <span className="text-muted-foreground ml-2 font-mono text-xs font-normal">{pick.student_code}</span>
            )}
          </p>
          <p className="text-muted-foreground text-xs">
            {[pick.phone, pick.course_name, pick.batch_name || "No batch"].filter(Boolean).join(" · ")}
          </p>
        </div>
        <div className="grid grid-cols-3 gap-2 text-xs sm:text-right">
          <div>
            <p className="text-muted-foreground">Paid</p>
            <p className="font-medium tabular-nums">{formatNPR(Number(pick.money.paid))}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Refunded</p>
            <p className="font-medium tabular-nums">{formatNPR(Number(pick.money.refunded))}</p>
          </div>
          <div>
            <p className="text-muted-foreground">Refundable</p>
            <p className="font-semibold tabular-nums">{formatNPR(refundable)}</p>
          </div>
        </div>
      </div>

      <div className="grid max-h-[55vh] gap-4 overflow-y-auto py-1 pr-1 sm:grid-cols-2">
        {topError && (
          <p className="bg-destructive/10 text-destructive rounded-md px-3 py-2 text-sm sm:col-span-2">{topError}</p>
        )}
        <div className="grid gap-2">
          <Label htmlFor="refund-amount" required>
            Amount asked
          </Label>
          <Input
            id="refund-amount"
            type="number"
            inputMode="decimal"
            min={0}
            max={refundable}
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              clear("requested_amount");
            }}
          />
          {amountError || errors.requested_amount ? (
            <p className="text-destructive text-xs">{amountError || errors.requested_amount}</p>
          ) : (
            <p className="text-muted-foreground text-xs">Refundable {formatNPR(refundable)}</p>
          )}
        </div>
        <div className="grid gap-2">
          <Label>Given to (counselor)</Label>
          <Combobox
            value={assignee}
            onChange={(v) => {
              setAssignee(v);
              clear("assigned_to");
            }}
            onSearchChange={setUserSearch}
            options={userOptions}
            loading={usersQ.isLoading}
            selectedLabel={assignee === String(pick.counselor) ? (pick.counselor_name ?? undefined) : undefined}
            placeholder="Who calls the student"
            searchPlaceholder="Search people…"
            emptyText="No one matches."
          />
          {errors.assigned_to ? (
            <p className="text-destructive text-xs">{errors.assigned_to}</p>
          ) : (
            <p className="text-muted-foreground text-xs">They get a notification and log the calls.</p>
          )}
        </div>
        <div className="grid gap-2 sm:col-span-2">
          <Label htmlFor="refund-reason" required>
            Reason
          </Label>
          <Textarea
            id="refund-reason"
            rows={3}
            placeholder="Why the student wants a refund"
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              clear("reason");
            }}
          />
          {errors.reason && <p className="text-destructive text-xs">{errors.reason}</p>}
        </div>

        <div className="grid gap-2 sm:col-span-2">
          <p className="text-sm font-medium">
            Parent
            <span className="text-muted-foreground ml-2 text-xs font-normal">
              {guardian.phone ? "From the student's details; change it if needed." : "Optional"}
            </span>
          </p>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="grid gap-1.5">
              <Label htmlFor="refund-parent-name" className="text-xs">
                Name
              </Label>
              <Input
                id="refund-parent-name"
                value={parentName}
                onChange={(e) => {
                  setParentName(e.target.value);
                  clear("parent_name");
                }}
              />
              {errors.parent_name && <p className="text-destructive text-xs">{errors.parent_name}</p>}
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="refund-parent-phone" className="text-xs">
                Phone
              </Label>
              <Input
                id="refund-parent-phone"
                inputMode="tel"
                value={parentPhone}
                onChange={(e) => {
                  setParentPhone(e.target.value);
                  clear("parent_phone");
                }}
              />
              {errors.parent_phone && <p className="text-destructive text-xs">{errors.parent_phone}</p>}
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="refund-parent-relation" className="text-xs">
                Relation
              </Label>
              <Input
                id="refund-parent-relation"
                placeholder="Father, Mother…"
                value={parentRelation}
                onChange={(e) => {
                  setParentRelation(e.target.value);
                  clear("parent_relation");
                }}
              />
              {errors.parent_relation && <p className="text-destructive text-xs">{errors.parent_relation}</p>}
            </div>
          </div>
        </div>

        <div className="grid gap-2 sm:col-span-2">
          <div className="flex items-center justify-between gap-2">
            <Label>Files</Label>
            <Button type="button" size="sm" variant="outline" onClick={() => fileInput.current?.click()}>
              <FileUp /> Add files
            </Button>
            <input
              ref={fileInput}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                addFiles(e.target.files);
                clear("files");
                // So the same file can be picked again.
                e.target.value = "";
              }}
            />
          </div>
          {files.length === 0 ? (
            <p className="text-muted-foreground text-xs">Optional: a refund form, bank details…</p>
          ) : (
            <ul className="divide-border divide-y rounded-lg border">
              {files.map((f) => (
                <li key={f.key} className="flex items-center gap-2 px-3 py-2">
                  <Paperclip className="text-muted-foreground size-4 shrink-0" />
                  <Input
                    aria-label="File name"
                    className="h-8 flex-1"
                    value={f.name}
                    onChange={(e) =>
                      setFiles((fs) => fs.map((x) => (x.key === f.key ? { ...x, name: e.target.value } : x)))
                    }
                  />
                  <span
                    className={cn(
                      "shrink-0 text-xs",
                      f.error ? "text-destructive" : f.url ? "text-emerald-700" : "text-muted-foreground",
                    )}
                  >
                    {f.error ? f.error : f.url ? "Uploaded" : "Uploading…"}
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="text-muted-foreground hover:text-destructive size-8"
                    aria-label="Remove file"
                    onClick={() => setFiles((fs) => fs.filter((x) => x.key !== f.key))}
                  >
                    <Trash2 />
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {errors.files && <p className="text-destructive text-xs">{errors.files}</p>}
        </div>
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button variant="brand" loading={create.isPending} disabled={!ready || create.isPending} onClick={submit}>
          {uploading ? "Uploading files…" : "Open case"}
        </Button>
      </DialogFooter>
    </>
  );
}

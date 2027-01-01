import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { REFUND_STATUS_LABEL, type RefundStatus } from "@/types/refunds";

const TONE: Record<RefundStatus, string> = {
  open: "bg-amber-500/10 text-amber-700",
  approved: "bg-emerald-500/15 text-emerald-700",
  rejected: "bg-destructive/10 text-destructive",
};

/** A refund case's status: Open, Approved or Rejected. */
export function RefundStatusBadge({
  status,
  label,
  className,
}: {
  status: RefundStatus;
  label?: string;
  className?: string;
}) {
  return (
    <Badge variant="secondary" className={cn(TONE[status] ?? "bg-muted text-muted-foreground", className)}>
      {label || REFUND_STATUS_LABEL[status] || status}
    </Badge>
  );
}

import { MessageCircle, PhoneCall, PhoneIncoming, PhoneOutgoing, PlayCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { SortHead } from "@/components/sort-head";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDateTime, formatPhone } from "@/lib/leads-format";
import { cn } from "@/lib/utils";
import { OutcomeBadge } from "@/pages/leads/components/lead-badges";
import { CallRecordingPlayer } from "@/pages/leads/components/voice-notes";
import type { ApiCall, CallDirection, CallOrdering, CallSortKey } from "@/types/calls-api";

const COLUMNS = 8;

const DIRECTIONS: Record<CallDirection, { label: string; icon: typeof PhoneCall; tone: string }> = {
  outbound: { label: "Outbound", icon: PhoneOutgoing, tone: "text-brand" },
  inbound: { label: "Inbound", icon: PhoneIncoming, tone: "text-emerald-600" },
  whatsapp: { label: "WhatsApp", icon: MessageCircle, tone: "text-emerald-600" },
};

function Direction({ direction }: { direction: CallDirection }) {
  const { label, icon: Icon, tone } = DIRECTIONS[direction];
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon className={cn("size-4", tone)} />
      {label}
    </span>
  );
}

/** A player for an uploaded recording, a link for one kept elsewhere. */
function Recording({ call }: { call: ApiCall }) {
  if (!call.recording && !call.recording_url) return "—";
  return (
    <span className="inline-flex items-center gap-2">
      {call.recording && (
        <CallRecordingPlayer leadId={call.lead} callId={call.id} seconds={call.recording.duration_seconds} />
      )}
      {call.recording_url && (
        <a
          href={call.recording_url}
          target="_blank"
          rel="noreferrer"
          className="text-brand inline-flex items-center gap-1 hover:underline"
        >
          <PlayCircle className="size-4" /> Listen
        </a>
      )}
    </span>
  );
}

function CallRow({ call }: { call: ApiCall }) {
  return (
    <TableRow>
      <TableCell className="pl-6 whitespace-nowrap">{formatDateTime(call.call_timestamp)}</TableCell>
      <TableCell className="whitespace-nowrap">
        <Direction direction={call.direction} />
      </TableCell>
      <TableCell>
        <Link to={`/leads/${call.lead}`} className="font-semibold hover:underline">
          {call.lead_name}
        </Link>
        {call.lead_reference_number && (
          <p className="text-muted-foreground font-mono text-xs">{call.lead_reference_number}</p>
        )}
      </TableCell>
      <TableCell className="whitespace-nowrap tabular-nums">
        {call.phone_number ? formatPhone(call.phone_number) : "—"}
      </TableCell>
      <TableCell className="whitespace-nowrap">{call.created_by_name ?? "—"}</TableCell>
      <TableCell className="tabular-nums">{call.duration_formatted}</TableCell>
      <TableCell>{call.outcome ? <OutcomeBadge outcome={call.outcome} /> : "—"}</TableCell>
      <TableCell className="pr-6 whitespace-nowrap">
        <Recording call={call} />
      </TableCell>
    </TableRow>
  );
}

export function CallsTable({
  calls,
  loading,
  stale,
  empty,
  sort,
  onSort,
}: {
  calls: ApiCall[];
  loading: boolean;
  /** These are still the last filters' calls; the new ones are on their way. */
  stale: boolean;
  /** Shown when there are no calls. */
  empty: React.ReactNode;
  sort: CallOrdering;
  onSort: (sort: CallOrdering) => void;
}) {
  const sorted = { key: sort.replace("-", "") as CallSortKey, desc: sort.startsWith("-") };
  // A newly picked column starts with its newest or longest calls.
  const sortBy = (key: CallSortKey) => onSort(sorted.key === key && sorted.desc ? key : `-${key}`);

  return (
    <Table className={cn("transition-opacity", stale && "opacity-60")} aria-busy={loading || stale}>
      <TableHeader>
        <TableRow>
          <SortHead label="When" k="call_timestamp" sort={sorted} onSort={sortBy} className="pl-6" />
          <TableHead>Direction</TableHead>
          <TableHead>Lead</TableHead>
          <TableHead>Phone</TableHead>
          <TableHead>Logged by</TableHead>
          <SortHead label="Duration" k="duration_seconds" sort={sorted} onSort={sortBy} />
          <TableHead>Outcome</TableHead>
          <TableHead className="pr-6">Recording</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {loading &&
          Array.from({ length: 5 }).map((_, i) => (
            <TableRow key={i}>
              <TableCell colSpan={COLUMNS} className="px-6">
                <Skeleton className="h-6 w-full" />
              </TableCell>
            </TableRow>
          ))}
        {!loading && calls.length === 0 && (
          <TableRow>
            <TableCell colSpan={COLUMNS} className="py-14 text-center">
              <PhoneCall className="text-muted-foreground mx-auto size-8 opacity-40" />
              <div className="text-muted-foreground mt-2 text-sm">{empty}</div>
            </TableCell>
          </TableRow>
        )}
        {calls.map((call) => (
          <CallRow key={call.id} call={call} />
        ))}
      </TableBody>
    </Table>
  );
}

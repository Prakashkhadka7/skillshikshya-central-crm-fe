import { isAxiosError } from "axios";
import { Plus } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ListPager } from "@/components/list-pager";
import { ErrorState } from "@/components/states/error-state";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useRole } from "@/context/role";
import { useCalls, useCallsSummary } from "@/hooks/use-calls";
import { apiFilters } from "@/lib/call-filters";
import { formatDuration } from "@/lib/leads-format";
import { LogCallDialog } from "@/pages/leads/components/log-call-dialog";
import { CallFiltersBar } from "./call-filters-bar";
import { CallsTable } from "./calls-table";
import { useCallView } from "./use-call-view";

const PAGE_SIZE = 20;

/** 90 → "1 min 30 sec", 8100 → "2 h 15 min". */
function talkTime(seconds: number | undefined) {
  if (!seconds) return "0 min";
  if (seconds < 3600) return formatDuration(seconds);
  const minutes = Math.round(seconds / 60);
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

function Kpi({
  label,
  value,
  sub,
  loading,
}: {
  label: string;
  value: string | number | undefined;
  sub?: string;
  loading: boolean;
}) {
  return (
    <Card className="gap-2 py-5">
      <CardHeader>
        <CardDescription className="text-sm text-neutral-500">
          {label}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-8 w-24" />
        ) : (
          <>
            <p className="text-2xl font-semibold tabular-nums">{value ?? 0}</p>
            {sub && <p className="text-muted-foreground mt-1 text-xs">{sub}</p>}
          </>
        )}
      </CardContent>
    </Card>
  );
}

export default function CallsPage() {
  const { can } = useRole();
  const [adding, setAdding] = useState(false);
  const { view, change, clearFilters, searchText, setSearchText } = useCallView();

  const filters = useMemo(() => apiFilters(view), [view]);
  const filtered = Object.values(filters).some((value) => value !== undefined);
  const list = useCalls({ ...filters, ordering: view.sort, page: view.page, page_size: PAGE_SIZE });
  const summary = useCallsSummary(filters);
  const s = summary.data;
  const calls = list.data?.results ?? [];
  const count = list.data?.count ?? 0;

  // An old link can ask for a page that is no longer there.
  const pageGone = view.page > 1 && isAxiosError(list.error) && list.error.response?.status === 404;
  useEffect(() => {
    if (pageGone) change({ page: 1 });
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl leading-8 font-semibold tracking-[-0.48px]">Calls</h1>
        </div>
        {can("leads.log_activity") && (
          <Button aria-keyshortcuts="N" variant="brand" onClick={() => setAdding(true)}>
            <Plus /> Add call
          </Button>
        )}
      </div>

      <LogCallDialog open={adding} onClose={() => setAdding(false)} pickLead />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi
          label="Calls"
          value={s?.calls}
          sub={s && `${s.outbound} outbound · ${s.inbound} inbound`}
          loading={summary.isLoading}
        />
        <Kpi label="Leads called" value={s?.leads} loading={summary.isLoading} />
        <Kpi label="Talk time" value={talkTime(s?.talk_seconds)} loading={summary.isLoading} />
        <Kpi
          label="Average call"
          value={s?.average_seconds ? formatDuration(s.average_seconds) : "—"}
          loading={summary.isLoading}
        />
      </div>

      <div className="bg-card overflow-hidden rounded-lg border">
        <CallFiltersBar
          view={view}
          onChange={change}
          searchText={searchText}
          onSearchText={setSearchText}
          loggedByName={calls.find((call) => String(call.created_by) === view.by)?.created_by_name ?? undefined}
          filtered={filtered || searchText !== ""}
          onClear={clearFilters}
        />
        {list.isError && !list.data && !pageGone ? (
          <ErrorState className="m-4" title="Couldn't load the calls." onRetry={() => void list.refetch()} />
        ) : (
          <>
            <CallsTable
              calls={calls}
              loading={list.isLoading || pageGone}
              stale={list.isPlaceholderData}
              empty={filtered ? "No calls match these filters." : "No calls yet. Calls you log will show here."}
              sort={view.sort}
              onSort={(sort) => change({ sort })}
            />
            {count > 0 && (
              <ListPager
                page={view.page}
                pageSize={PAGE_SIZE}
                count={count}
                noun="calls"
                onPage={(page) => change({ page })}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
}

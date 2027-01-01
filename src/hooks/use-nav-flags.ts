import { useMemo } from "react";
import type { NavFlag } from "@/components/layout/nav";
import { useWorkspace } from "@/context/workspace";
import { useMyRefundCount, useRefundRights } from "@/hooks/use-refunds";

/** What, besides rights, shows a sidebar link: refund cases given to me (asked only when no refund right shows it anyway). */
export function useNavFlags(): Partial<Record<NavFlag, boolean>> {
  const { isB2B } = useWorkspace();
  const rights = useRefundRights();
  const mine = useMyRefundCount(!isB2B && !rights.any);
  return useMemo(() => ({ myRefunds: mine > 0 }), [mine]);
}

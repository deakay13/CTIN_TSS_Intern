import * as React from "react";
import type { TicketCatalogAdapter } from "../adapters/TicketUiAdapters";
import type { TicketRoutingAdapter } from "../adapters/TicketRoutingAdapter";
import type {
  ITicketRoutingContext,
  ITicketRoutingRecommendation,
} from "../contracts/ITicketDependencyGateways";
import type { ITeamMemberWorkload } from "../components/TicketActionPanel/TicketMemberWorkloadCard";
import { toTicketUserMessage } from "./ticketUserMessage";

export interface IUseTicketScopeRecommendationVMOptions {
  routingAdapter?: TicketRoutingAdapter;
  catalogAdapter?: TicketCatalogAdapter;
  routingContext: ITicketRoutingContext;
  isRoutingContextReady?: boolean;
}

/** Resolves ADM routing from the same canonical context used across TKT screens. */
export const useTicketScopeRecommendationVM = ({
  routingAdapter,
  catalogAdapter,
  routingContext,
  isRoutingContextReady = true,
}: IUseTicketScopeRecommendationVMOptions) => {
  const routingContextKey = [
    routingContext.customerKey,
    routingContext.projectKey,
    routingContext.region,
    routingContext.slaKey,
    routingContext.severity,
  ].join("|");
  const stableRoutingContext = React.useMemo(() => routingContext, [routingContextKey]);
  const [recommendation, setRecommendation] = React.useState<ITicketRoutingRecommendation>();
  const [members, setMembers] = React.useState<readonly ITeamMemberWorkload[]>([]);
  const [isLoading, setIsLoading] = React.useState(Boolean(routingAdapter));
  const [error, setError] = React.useState<string>();
  const [reloadToken, setReloadToken] = React.useState(0);

  React.useEffect(() => {
    let disposed = false;
    setRecommendation(undefined);
    setMembers([]);
    if (!isRoutingContextReady) {
      setIsLoading(true);
      return () => { disposed = true; };
    }
    if (!routingAdapter || !hasRoutingCriteria(stableRoutingContext)) {
      setIsLoading(false);
      return () => { disposed = true; };
    }
    setIsLoading(true);
    setError(undefined);
    void routingAdapter.suggestTeam(stableRoutingContext).then(async (result) => {
      if (disposed) return;
      setRecommendation(result);
      if (result.suggestedTeam && catalogAdapter) {
        const loadedMembers = await catalogAdapter.loadTeamMembers(result.suggestedTeam.teamId);
        if (!disposed) setMembers(loadedMembers.filter((member) => member.isActive !== false));
      }
    }).catch((reason: unknown) => {
      if (!disposed) setError(toTicketUserMessage(reason, "Không thể lấy đề xuất nhóm và thành viên."));
    }).finally(() => { if (!disposed) setIsLoading(false); });
    return () => { disposed = true; };
  }, [catalogAdapter, isRoutingContextReady, reloadToken, routingAdapter, stableRoutingContext]);

  const suggestedMember = React.useMemo(() => [...members].sort((left, right) =>
    (left.slaRiskCount || 0) - (right.slaRiskCount || 0)
    || left.activeTicketCount - right.activeTicketCount
    || left.userName.localeCompare(right.userName))[0], [members]);

  return {
    recommendation,
    suggestedMember,
    isLoading,
    error,
    retry: () => setReloadToken((value) => value + 1),
  };
};

function hasRoutingCriteria(context: ITicketRoutingContext): boolean {
  return Boolean(context.customerKey || context.projectKey || context.region || context.slaKey || context.severity);
}

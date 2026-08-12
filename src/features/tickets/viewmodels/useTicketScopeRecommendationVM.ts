import * as React from "react";
import type { TicketCatalogAdapter } from "../adapters/TicketUiAdapters";
import type { TicketRoutingAdapter } from "../adapters/TicketRoutingAdapter";
import type {
  ITicketRoutingContext,
  ITicketRoutingRecommendation,
  ITicketRoutingScopeOption,
  TicketRoutingScopeType,
} from "../contracts/ITicketDependencyGateways";
import type { ITeamMemberWorkload } from "../components/TicketActionPanel/TicketMemberWorkloadCard";
import { toTicketUserMessage } from "./ticketUserMessage";

const SCOPE_LABELS: Record<TicketRoutingScopeType, string> = {
  Project: "Dự án",
  Customer: "Khách hàng",
  Technology: "Công nghệ",
  Region: "Khu vực",
  SLA: "Cam kết SLA",
  Severity: "Mức độ nghiêm trọng",
};

function toRoutingContext(type: TicketRoutingScopeType, value: string): ITicketRoutingContext {
  switch (type) {
    case "Project": return { projectKey: value };
    case "Customer": return { customerKey: value };
    case "Technology": return { technologyKey: value };
    case "Region": return { region: value };
    case "SLA": return { slaKey: value };
    case "Severity": return { severity: value };
  }
}

export interface IUseTicketScopeRecommendationVMOptions {
  routingAdapter?: TicketRoutingAdapter;
  catalogAdapter?: TicketCatalogAdapter;
  initialTechnologyKey?: string;
}

export const useTicketScopeRecommendationVM = ({
  routingAdapter,
  catalogAdapter,
  initialTechnologyKey,
}: IUseTicketScopeRecommendationVMOptions) => {
  const [scopes, setScopes] = React.useState<readonly ITicketRoutingScopeOption[]>([]);
  const [scopeType, setScopeType] = React.useState<TicketRoutingScopeType | "">("");
  const [scopeValue, setScopeValue] = React.useState("");
  const [recommendation, setRecommendation] = React.useState<ITicketRoutingRecommendation>();
  const [members, setMembers] = React.useState<readonly ITeamMemberWorkload[]>([]);
  const [isLoading, setIsLoading] = React.useState(Boolean(routingAdapter));
  const [error, setError] = React.useState<string>();
  const [reloadToken, setReloadToken] = React.useState(0);

  React.useEffect(() => {
    let disposed = false;
    if (!routingAdapter) {
      setIsLoading(false);
      return () => { disposed = true; };
    }
    setIsLoading(true);
    setError(undefined);
    void routingAdapter.listActiveRoutingScopes().then((loaded) => {
      if (disposed) return;
      setScopes(loaded);
      const initial = loaded.find((item) => item.type === "Technology" && item.value === initialTechnologyKey) || loaded[0];
      if (initial) {
        setScopeType(initial.type);
        setScopeValue(initial.value);
      }
    }).catch((reason: unknown) => {
      if (!disposed) setError(toTicketUserMessage(reason, "Không thể tải phạm vi phân bổ đang hoạt động."));
    }).finally(() => { if (!disposed) setIsLoading(false); });
    return () => { disposed = true; };
  }, [initialTechnologyKey, reloadToken, routingAdapter]);

  React.useEffect(() => {
    let disposed = false;
    setRecommendation(undefined);
    setMembers([]);
    if (!routingAdapter || !scopeType || !scopeValue) return () => { disposed = true; };
    setIsLoading(true);
    setError(undefined);
    void routingAdapter.suggestTeam(toRoutingContext(scopeType, scopeValue)).then(async (result) => {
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
  }, [catalogAdapter, reloadToken, routingAdapter, scopeType, scopeValue]);

  const scopeTypes = React.useMemo(() => Array.from(new Set(scopes.map((item) => item.type))).map((type) => ({
    value: type,
    label: SCOPE_LABELS[type],
  })), [scopes]);
  const scopeValues = React.useMemo(() => scopes.filter((item) => item.type === scopeType).map((item) => ({
    value: item.value,
    label: `${item.label} — Ưu tiên ${item.priority}`,
  })), [scopeType, scopes]);
  const selectedScope = scopes.find((item) => item.type === scopeType && item.value === scopeValue);
  const suggestedMember = React.useMemo(() => [...members].sort((left, right) =>
    (left.slaRiskCount || 0) - (right.slaRiskCount || 0)
    || left.activeTicketCount - right.activeTicketCount
    || left.userName.localeCompare(right.userName))[0], [members]);

  return {
    scopeType,
    scopeValue,
    scopeTypes,
    scopeValues,
    selectedScope,
    recommendation,
    suggestedMember,
    isLoading,
    error,
    retry: () => setReloadToken((value) => value + 1),
    setScopeType: (value: string) => {
      const nextType = value as TicketRoutingScopeType;
      setScopeType(nextType);
      setScopeValue(scopes.find((item) => item.type === nextType)?.value || "");
    },
    setScopeValue,
  };
};

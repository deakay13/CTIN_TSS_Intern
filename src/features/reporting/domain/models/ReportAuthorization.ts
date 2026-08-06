import type { ReportPermissionActionCode } from "../../constants";

export type ReportDataScopeType =
  | "All"
  | "Region"
  | "Customer"
  | "Project"
  | "Team"
  | "Own"
  | "Assigned"
  | "Participating";

export interface IReportDataScopeGrant {
  readonly permissionSetCode: string;
  readonly scopeType: ReportDataScopeType;
  readonly keys: readonly string[];
}

/**
 * Feature-owned projection of the authorization evaluator result. It keeps
 * reporting independent from the support-access implementation details.
 */
export interface IReportEffectiveDataScope {
  readonly actorEmail: string;
  readonly all: boolean;
  readonly regions: readonly string[];
  readonly customers: readonly string[];
  readonly projects: readonly string[];
  readonly teams: readonly string[];
  readonly own: boolean;
  readonly assigned: boolean;
  readonly participating: boolean;
  readonly grants: readonly IReportDataScopeGrant[];
  readonly fingerprint: string;
}

export interface IReportAuthorizationDecision {
  readonly action: ReportPermissionActionCode;
  readonly allowed: boolean;
  readonly scope: IReportEffectiveDataScope;
}

export interface IReportAuthorizationSnapshot {
  readonly principalEmail: string;
  readonly decisions: Readonly<Record<ReportPermissionActionCode, IReportAuthorizationDecision>>;
}

export const createDeniedReportScope = (): IReportEffectiveDataScope => ({
  actorEmail: "",
  all: false,
  regions: [],
  customers: [],
  projects: [],
  teams: [],
  own: false,
  assigned: false,
  participating: false,
  grants: [],
  fingerprint: "denied",
});

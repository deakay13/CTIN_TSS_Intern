import {
  REPORT_PERMISSION_ACTION_CODE_LIST,
  type ReportPermissionActionCode,
} from "../constants";
import {
  createDeniedReportScope,
  type IReportAuthorizationSnapshot,
} from "../domain/models/ReportAuthorization";
import type { IReportSavedViewAccess, IReportSavedViewShareOption } from "../domain/models/ReportSavedView";
import type { IReportDashboardServices } from "../viewmodels/useReportDashboardVM";
import type { IReportPhase2Services } from "./createReportPhase2Services";
import type { IReportPhase3Services } from "./createReportPhase3Services";

export interface IReportRuntimeAccess {
  readonly snapshot: IReportAuthorizationSnapshot;
  readonly savedViews: IReportSavedViewAccess;
  readonly maximumSynchronousRows?: number;
  can(action: ReportPermissionActionCode): boolean;
  assertAllowed(action: ReportPermissionActionCode): Promise<void>;
  assertExportAllowed(): Promise<void>;
  getPrimaryDashboardAction(): ReportPermissionActionCode;
}

export interface IReportServices extends IReportDashboardServices {
  readonly phase2: IReportPhase2Services;
  readonly phase3: IReportPhase3Services;
}

export const createUnavailableReportRuntimeAccess = (
  email: string,
): IReportRuntimeAccess => {
  const principalEmail = email.trim().toLowerCase();
  if (principalEmail.length === 0) {
    throw new Error("SAVED_VIEW_REQUEST_INVALID");
  }

  const deniedScope = createDeniedReportScope();
  const decisions = REPORT_PERMISSION_ACTION_CODE_LIST.reduce<Record<ReportPermissionActionCode, IReportAuthorizationSnapshot["decisions"][ReportPermissionActionCode]>>(
    (result, action) => {
      result[action] = { action, allowed: false, scope: deniedScope };
      return result;
    },
    {} as Record<ReportPermissionActionCode, IReportAuthorizationSnapshot["decisions"][ReportPermissionActionCode]>,
  );
  return createReportRuntimeAccess({ principalEmail, decisions });
};

export const createReportRuntimeAccess = (
  snapshot: IReportAuthorizationSnapshot,
  visibleSharedScopes: readonly string[] = [],
  maximumSynchronousRows?: number,
  sharedScopeOptions: readonly IReportSavedViewShareOption[] = [],
): IReportRuntimeAccess => {
  const principalEmail = snapshot.principalEmail.trim().toLowerCase();
  if (principalEmail.length === 0) throw new Error("SAVED_VIEW_REQUEST_INVALID");
  const can = (action: ReportPermissionActionCode): boolean => snapshot.decisions[action]?.allowed === true;
  const assertAllowed = async (action: ReportPermissionActionCode): Promise<void> => {
    if (!can(action)) throw new Error("REPORT_PERMISSION_DENIED");
  };

  const normalizedVisibleSharedScopes = Array.from(new Set(visibleSharedScopes)).sort();
  const scopeSet = new Set(normalizedVisibleSharedScopes);
  const canShare = can("report.saved_view.share");

  const normalizedOptions = canShare
    ? sharedScopeOptions.filter((option) =>
        option &&
        typeof option.key === "string" &&
        option.key.trim().length > 0 &&
        typeof option.text === "string" &&
        option.text.trim().length > 0 &&
        scopeSet.has(option.key)
      )
    : [];

  const uniqueOptions = new Map<string, IReportSavedViewShareOption>();
  normalizedOptions.forEach(option => {
    if (!uniqueOptions.has(option.key)) {
      uniqueOptions.set(option.key, option);
    }
  });
  const sanitizedOptions = Array.from(uniqueOptions.values()).sort((a, b) => a.text.localeCompare(b.text, "vi"));

  return {
    snapshot: { ...snapshot, principalEmail },
    savedViews: {
      principalEmail,
      canShare,
      visibleSharedScopes: normalizedVisibleSharedScopes,
      sharedScopeOptions: sanitizedOptions,
    },
    maximumSynchronousRows,
    can,
    assertAllowed,
    assertExportAllowed: () => assertAllowed("report.export"),
    getPrimaryDashboardAction: () => {
      if (can("report.kpi.view")) return "report.kpi.view";
      if (can("report.sla_risk.view")) return "report.sla_risk.view";
      if (can("report.workload.view")) return "report.workload.view";
      if (can("report.customer_project.view")) return "report.customer_project.view";
      if (can("report.sla_timeline.view")) return "report.sla_timeline.view";
      return "report.kpi.view";
    },
  };
};

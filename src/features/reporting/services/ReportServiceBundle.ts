import type { IReportSavedViewAccess } from "../domain/models/ReportSavedView";
import type { IReportDashboardServices } from "../viewmodels/useReportDashboardVM";
import type { IReportPhase2Services } from "./createReportPhase2Services";
import type { IReportPhase3Services } from "./createReportPhase3Services";

export interface IReportRuntimeAccess {
  readonly savedViews: IReportSavedViewAccess;
  readonly maximumSynchronousRows?: number;
  assertExportAllowed(): Promise<void>;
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

  return {
    savedViews: {
      principalEmail,
      canShare: false,
      visibleSharedScopes: [],
    },
    maximumSynchronousRows: undefined,
    assertExportAllowed: async (): Promise<void> => {
      throw new Error("REPORT_EXPORT_PERMISSION_UNAVAILABLE");
    },
  };
};

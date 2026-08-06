import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { PlatformRouteKey } from "@core/config/tssRoutes/modules/platformRoutes";
import type { ICurrentUser } from "@core/models";
import { IntakeRoutePage } from "@features/intakeRequest";
import { OnCallPage } from "@features/onCall";
import {
  createReportServices,
  createUnavailableReportRuntimeAccess,
  ReportDashboardPage,
} from "@features/reporting";
import type { TssRuntime } from "@features/supportRuntime/useTssRuntime";
import type { ITssPageModule } from "../combineTssPageModules";

type PlatformOperationsRouteKey = Extract<PlatformRouteKey, "dashboard" | "intakeRequest" | "onCall">;

/** Composes shared platform operations. Ticket routes belong to tktModule.tsx. */
export const usePlatformPageModule = (
  context: WebPartContext,
  currentUser: ICurrentUser,
  runtime: TssRuntime,
): ITssPageModule<PlatformOperationsRouteKey> => {
  const reportRuntimeAccess = React.useMemo(
    () => createUnavailableReportRuntimeAccess(currentUser.email),
    [currentUser.email],
  );
  const reporting = React.useMemo(
    () => createReportServices(context, reportRuntimeAccess),
    [context, reportRuntimeAccess],
  );

  return React.useMemo(
    () => ({
      key: "platform",
      pages: {
        dashboard: (
          <ReportDashboardPage
            access={reportRuntimeAccess.savedViews}
            services={reporting}
            buildOwnerEmail={currentUser.email}
          />
        ),
        intakeRequest: (
          <IntakeRoutePage context={context} />
        ),
        onCall: (
          <OnCallPage
            rotations={runtime.platform.operationsRuntime.onCallRotations}
            onSaveRotation={runtime.platform.operationsRuntime.saveOnCallRotation}
          />
        ),
      },
    }),
    [
      currentUser.email,
      reporting,
      reportRuntimeAccess.savedViews,
      runtime.platform.operationsRuntime,
    ],
  );
};

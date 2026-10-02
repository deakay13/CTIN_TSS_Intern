import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { PlatformRouteKey } from "@core/config/tssRoutes/modules/platformRoutes";
import type { ICurrentUser } from "@core/models";
import { AccessDenied } from "@core/ui/AccessDenied";
import { PageState } from "@core/ui/page/PageState";
import {
  formatSupportDataAccessMessage,
  isSupportDataAccessError,
} from "@features/supportCore";
import { IntakeRoutePage } from "@features/intakeRequest";
import {
  IntakeEmailExclusionService,
  SharePointIntakeEmailExclusionRepository,
} from "@features/intakeEmailExclusions";
import { ENV_TSS_DATA_SOURCE } from "@config/EnvConfig";
import { OnCallPage } from "@features/onCall";
import {
  createReportServices,
  ReportDashboardPage,
  REPORT_PERMISSION_ACTION_CODES,
  type IReportServices,
  type IReportRuntimeAccess,
} from "@features/reporting";
import type { TssRuntime } from "@features/supportRuntime/useTssRuntime";
import type { ITssPageModule } from "../combineTssPageModules";
import { ReportRuntimeAccessResolver } from "../reporting/ReportRuntimeAccessResolver";
import { createIntakeEmailReplyRuntime } from
  "../intake/createIntakeEmailReplyRuntime";
import { IntakeEmailExclusionGatewayAdapter } from
  "../intake/IntakeEmailExclusionGatewayAdapter";

interface IReportDashboardRouteProps {
  readonly context: WebPartContext;
  readonly currentUser: ICurrentUser;
}

const reportServicesByContext = new WeakMap<WebPartContext, Map<string, IReportServices>>();

const reportAccessKey = (access: IReportRuntimeAccess): string => JSON.stringify({
  principalEmail: access.snapshot.principalEmail,
  decisions: Object.keys(access.snapshot.decisions).sort().map((action) => {
    const decision = access.snapshot.decisions[action as keyof typeof access.snapshot.decisions];
    return [action, decision.allowed, decision.scope.fingerprint];
  }),
});

const getReportServices = (context: WebPartContext, access: IReportRuntimeAccess): IReportServices => {
  let byAccess = reportServicesByContext.get(context);
  if (!byAccess) {
    byAccess = new Map<string, IReportServices>();
    reportServicesByContext.set(context, byAccess);
  }
  const key = reportAccessKey(access);
  const cached = byAccess.get(key);
  if (cached) return cached;
  const created = createReportServices(context, access);
  byAccess.set(key, created);
  return created;
};

export const ReportDashboardRoute: React.FC<IReportDashboardRouteProps> = ({ context, currentUser }) => {
  const resolver = React.useMemo(() => new ReportRuntimeAccessResolver(context), [context]);
  const [access, setAccess] = React.useState<IReportRuntimeAccess>();
  const [error, setError] = React.useState<string>();
  const userEmail = currentUser.email || context.pageContext.user.email || "";

  React.useEffect(() => {
    let active = true;
    setAccess(undefined);
    setError(undefined);
    void resolver.resolve(userEmail)
      .then((resolved) => {
        if (active) setAccess(resolved);
      })
      .catch((caught) => {
        if (active) {
          setError(isSupportDataAccessError(caught)
            ? formatSupportDataAccessMessage("Tổng quan & Báo cáo")
            : "REPORT_PERMISSION_UNAVAILABLE");
        }
      });
    return () => { active = false; };
  }, [resolver, userEmail]);

  const reporting = React.useMemo(
    () => access?.can(REPORT_PERMISSION_ACTION_CODES.view)
      ? getReportServices(context, access)
      : undefined,
    [access, context],
  );
  if (!access && !error) return <PageState kind="loading" message="Đang kiểm tra quyền truy cập báo cáo..." />;
  if (error) {
    return <PageState kind="error" message="Không thể kiểm tra quyền truy cập báo cáo." />;
  }
  if (!access?.can(REPORT_PERMISSION_ACTION_CODES.view)) {
    return (
      <AccessDenied
        resourceCode="REP"
        message={formatSupportDataAccessMessage("Tổng quan & Báo cáo")}
      />
    );
  }
  if (!reporting) return <PageState kind="loading" message="Đang chuẩn bị báo cáo..." />;
  return (
    <ReportDashboardPage
      access={access.savedViews}
      capabilities={access}
      services={reporting}
      buildOwnerEmail={userEmail}
    />
  );
};

type PlatformOperationsRouteKey = Extract<PlatformRouteKey, "dashboard" | "intakeRequest" | "onCall">;

/** Composes shared platform operations. Ticket routes belong to tktModule.tsx. */
export const usePlatformPageModule = (
  context: WebPartContext,
  currentUser: ICurrentUser,
  runtime: TssRuntime,
): ITssPageModule<PlatformOperationsRouteKey> => {
  const emailExclusionGateway = React.useMemo(() => {
    if (String(ENV_TSS_DATA_SOURCE).toLowerCase() === "mock") return undefined;
    const service = new IntakeEmailExclusionService(
      new SharePointIntakeEmailExclusionRepository(context),
    );
    return new IntakeEmailExclusionGatewayAdapter(service);
  }, [context]);

  return React.useMemo(
  () => ({
    key: "platform",
    pages: {
      dashboard: <ReportDashboardRoute context={context} currentUser={currentUser} />,
      intakeRequest: (
        <IntakeRoutePage
          context={context}
          emailReplyRuntime={createIntakeEmailReplyRuntime(context, runtime.frm)}
          emailExclusionGateway={emailExclusionGateway}
        />
      ),
      onCall: (
        <OnCallPage
          rotations={runtime.platform.operationsRuntime.onCallRotations}
          onSaveRotation={runtime.platform.operationsRuntime.saveOnCallRotation}
        />
      ),
    },
  }),
  [context, currentUser, emailExclusionGateway, runtime.frm, runtime.platform.operationsRuntime],
);
};

import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { SlaRouteKey } from "@core/config/tssRoutes/modules/slaRoutes";
import type { ICurrentUser } from "@core/models";
import { AccessDenied } from "@core/ui/AccessDenied";
import { PageState } from "@core/ui/page/PageState";
import {
  formatSupportDataAccessMessage,
  isSupportDataAccessError,
} from "@features/supportCore";
import {
  SlaManagementPage,
  SLA_PERMISSION_ACTION_CODES,
  SlaRuntimeAccessResolver,
  useSlaAdministrationVM,
  type ISlaAdministrationDataSource,
  type ISlaRuntimeAccess,
} from "@features/supportSla";
import type { TssRuntime } from "@features/supportRuntime/useTssRuntime";
import type { ITssPageModule } from "../combineTssPageModules";

interface ISlaPoliciesRouteProps {
  dataSource: ISlaAdministrationDataSource;
  context: WebPartContext;
  currentUser: ICurrentUser;
}

const SlaPoliciesRoute: React.FC<ISlaPoliciesRouteProps> = ({ dataSource, context, currentUser }) => {
  const resolver = React.useMemo(() => new SlaRuntimeAccessResolver(context), [context]);
  const [access, setAccess] = React.useState<ISlaRuntimeAccess>();
  const [failureMessage, setFailureMessage] = React.useState<string>();
  const userEmail = currentUser.email || context.pageContext.user.email || "";
  const vm = useSlaAdministrationVM(access, dataSource);
  const accessDenied = Boolean(access && !access.can(SLA_PERMISSION_ACTION_CODES.view));
  React.useEffect(() => {
    let active = true;
    setAccess(undefined); setFailureMessage(undefined);
    void resolver.resolve(userEmail).then((result) => {
      if (!result.can(SLA_PERMISSION_ACTION_CODES.view)) {
        console.warn("[SLA_RUNTIME_ACCESS_DENIED]", JSON.stringify({
          userEmail: result.context.userEmail,
          actionCode: SLA_PERMISSION_ACTION_CODES.view,
          evaluation: result.evaluations[SLA_PERMISSION_ACTION_CODES.view],
        }));
      }
      if (active) setAccess(result);
    }).catch((caught) => {
      console.error("[SLA_RUNTIME_ACCESS_ROUTE_FAILED]", JSON.stringify({
        userEmail: userEmail.trim().toLowerCase(),
        error: caught instanceof Error ? { name: caught.name, message: caught.message, stack: caught.stack } : String(caught),
      }));
      if (active) {
        setFailureMessage(isSupportDataAccessError(caught)
          ? formatSupportDataAccessMessage("Chính sách SLA")
          : "Không thể kiểm tra quyền truy cập SLA.");
      }
    });
    return () => { active = false; };
  }, [resolver, userEmail]);
  if (failureMessage) return <PageState kind="error" message={failureMessage} />;
  if (accessDenied) {
    return <AccessDenied message={formatSupportDataAccessMessage("Chính sách SLA")} />;
  }

  if (!access || vm.isLoading) {
    return <PageState kind="loading" message="Đang kiểm tra quyền truy cập SLA..." />;
  }

  return <SlaManagementPage viewModel={vm} />;
};

/**
 * Owner: feature/sla-management.
 * AI scope: compose SLA pages here; do not edit the root registry.
 */
export const useSlaPageModule = (
  runtime: TssRuntime,
  context: WebPartContext,
  currentUser: ICurrentUser,
): ITssPageModule<SlaRouteKey> => {
  return React.useMemo(
    () => ({
      key: "sla",
      pages: {
        slaPolicies: (
          <SlaPoliciesRoute
            dataSource={runtime.sla.slaAdministrationDataSource}
            context={context}
            currentUser={currentUser}
          />
        ),
      },
    }),
    [
      runtime.sla.slaAdministrationDataSource,
      context,
      currentUser,
    ],
  );
};

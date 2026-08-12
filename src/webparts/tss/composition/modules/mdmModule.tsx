import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { MdmRouteKey } from "@core/config/tssRoutes/modules/mdmRoutes";
import { AccessDenied } from "@core/ui/AccessDenied";
import { PageState } from "@core/ui/page/PageState";
import {
  AssetsPage,
  MDM_PERMISSION_ACTION_CODES,
  SupportCategoriesPage,
  SupportProjectsPage,
  SharePointSupportCatalogManagement,
  useMdmAccess,
  type MdmPermissionActionCode,
} from "@features/supportCatalog";
import { SupportImportPage } from "@features/supportImport";
import type { TssRuntime } from "@features/supportRuntime/useTssRuntime";
import type { ITssPageModule } from "../combineTssPageModules";

import { ENV_TSS_DATA_SOURCE } from "@config/EnvConfig";

export interface IMdmRouteGateProps {
  readonly action: MdmPermissionActionCode;
  readonly resourceCode: string;
  readonly message: string;
  readonly children: React.ReactNode;
}

export const MdmRouteGate: React.FC<IMdmRouteGateProps> = ({
  action,
  resourceCode,
  message,
  children,
}) => {
  const { isLoading, error, access, reload } = useMdmAccess();

  if (isLoading) {
    return <PageState kind="loading" message="Đang kiểm tra quyền truy cập MDM..." />;
  }

  if (error) {
    return (
      <PageState
        kind="error"
        message={error}
        action={{ label: "Thử lại", onClick: reload }}
      />
    );
  }

  if (!access.can(action)) {
    return <AccessDenied resourceCode={resourceCode} message={message} />;
  }

  return <>{children}</>;
};

/**
 * Owner: feature/mdm-master-data.
 * AI scope: compose MDM pages here; do not edit the root registry.
 */
export const useMdmPageModule = (
  runtime: TssRuntime,
  context?: WebPartContext,
): ITssPageModule<MdmRouteKey> => {
  const catalog = React.useMemo(() => {
    if (context && (ENV_TSS_DATA_SOURCE as string) === "sharepoint") {
      return new SharePointSupportCatalogManagement(context);
    }
    return runtime.mdm.supportCatalog;
  }, [context, runtime.mdm.supportCatalog]);

  return React.useMemo(
    () => ({
      key: "mdm",
      pages: {
        supportProjects: (
          <MdmRouteGate
            action={MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_VIEW}
            resourceCode="MDM_PROJECT"
            message="Bạn không có quyền xem danh mục Dự án hỗ trợ."
          >
            <SupportProjectsPage catalog={catalog} access={runtime.adm.access} />
          </MdmRouteGate>
        ),
        assets: (
          <MdmRouteGate
            action={MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_VIEW}
            resourceCode="MDM_DEVICE"
            message="Bạn không có quyền xem danh mục Thiết bị."
          >
            <AssetsPage
              catalog={catalog}
              access={runtime.adm.access}
              rmaCases={runtime.platform.operationsRuntime.rmaCases}
              rmaEventsByCaseId={
                runtime.platform.operationsRuntime.rmaEventsByCaseId
              }
              onTransitionRma={
                runtime.platform.operationsRuntime.transitionRma
              }
            />
          </MdmRouteGate>
        ),
        supportCategories: (
          <MdmRouteGate
            action={MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_VIEW}
            resourceCode="MDM_CUSTOMER"
            message="Bạn không có quyền xem danh mục Khách hàng."
          >
            <SupportCategoriesPage catalog={catalog} access={runtime.adm.access} />
          </MdmRouteGate>
        ),
        importReconciliation: (
          <MdmRouteGate
            action={MDM_PERMISSION_ACTION_CODES.MDM_IMPORT_EXECUTE}
            resourceCode="MDM_IMPORT"
            message="Bạn không có quyền nhập và đối soát dữ liệu."
          >
            <SupportImportPage
              schemas={runtime.mdm.importSchemas}
              sources={runtime.mdm.importSources}
              dataSource={runtime.mdm.supportImportDataSource}
            />
          </MdmRouteGate>
        ),
      },
    }),
    [
      catalog,
      runtime.mdm.importSchemas,
      runtime.mdm.importSources,
      runtime.mdm.supportImportDataSource,
      runtime.platform.operationsRuntime,
    ],
  );
};

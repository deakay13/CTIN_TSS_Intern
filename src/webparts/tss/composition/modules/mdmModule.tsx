import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { MdmRouteKey } from "@core/config/tssRoutes/modules/mdmRoutes";
import { AccessDenied } from "@core/ui/AccessDenied";
import { PageState } from "@core/ui/page/PageState";
import { formatSupportDataAccessMessage, toSupportDataAccessMessage } from "@features/supportCore";
import {
  AssetsPage,
  MdmPageShell,
  MDM_PERMISSION_ACTION_CODES,
  SupportCategoriesPage,
  TicketChannelsPage,
  SupportProjectsPage,
  SharePointSupportCatalogManagement,
  useMdmAccess,
  type MdmPermissionActionCode,
  type ISupportCatalogManagement,
} from "@features/supportCatalog";
import type { IRmaRuntime } from "@features/rma";
import type { TssRuntime } from "@features/supportRuntime/useTssRuntime";
import type { ITssPageModule } from "../combineTssPageModules";
import ProjectDataImportPage from "@features/supportImport/pages/ProjectDataImportPage";
import CustomerImportModal from "@features/supportImport/components/CustomerImportModal";
import CustomerImportService from "@features/supportImport/services/CustomerImportService";
import SharePointCustomerImportRepository from "@features/supportImport/repositories/SharePointCustomerImportRepository";
import { createProjectDataImportDependencies } from "./createProjectDataImportDependencies";

import { ENV_TSS_DATA_SOURCE, ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import { RmaAssetsRoute } from "../rma/RmaAssetsRoute";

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
        message={toSupportDataAccessMessage(error, message)}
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
  rmaRuntime?: IRmaRuntime,
): ITssPageModule<MdmRouteKey> => {
  const catalog = React.useMemo<ISupportCatalogManagement>(() => {
    if (context && (ENV_TSS_DATA_SOURCE as string) === "sharepoint") {
      return new SharePointSupportCatalogManagement(context);
    }
    return runtime.mdm.supportCatalog;
  }, [context, runtime.mdm.supportCatalog]);

  React.useEffect(() => rmaRuntime?.subscribeMdmChanges?.((projectId) => {
    const invalidateDeviceData = (catalog as { invalidateDeviceData?: (contextProjectId?: number) => void }).invalidateDeviceData;
    if (invalidateDeviceData) invalidateDeviceData.call(catalog, projectId);
  }), [catalog, rmaRuntime]);

  const projectImportDependencies = React.useMemo(() => {
    if (!context) return undefined;
    const siteUrl = ENV_TSS_TARGET_SITE_URL || context.pageContext.web.absoluteUrl;
    return createProjectDataImportDependencies(context.spHttpClient, siteUrl, () => {
      catalog.invalidateCategoryData?.();
      catalog.invalidateDeviceData?.();
    });
  }, [catalog, context]);

  const customerImportService = React.useMemo(() => context && (ENV_TSS_DATA_SOURCE as string) === "sharepoint"
    ? new CustomerImportService(new SharePointCustomerImportRepository(context))
    : undefined, [context]);

  const renderCustomerImport = React.useCallback((props: {
    isOpen: boolean;
    onClose: () => void;
    onImported: () => void | Promise<void>;
  }) => customerImportService ? (
    <CustomerImportModal service={customerImportService} {...props} />
  ) : null, [customerImportService]);

  return React.useMemo(
    () => ({
      key: "mdm",
      pages: {
        supportProjects: (
          <MdmRouteGate
            action={MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_VIEW}
            resourceCode="MDM_PROJECT"
            message={formatSupportDataAccessMessage("Dự án")}
          >
            <MdmPageShell>
              <SupportProjectsPage catalog={catalog} access={runtime.adm.access} />
            </MdmPageShell>
          </MdmRouteGate>
        ),
        assets: (
          rmaRuntime ? (
            <RmaAssetsRoute
              runtime={rmaRuntime}
              renderAssets={(rmaHistoryNavigation) => (
                <MdmRouteGate
                  action={MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_VIEW}
                  resourceCode="MDM_DEVICE"
                  message={formatSupportDataAccessMessage("Thiết bị")}
                >
                  <MdmPageShell>
                    <AssetsPage
                      catalog={catalog}
                      access={runtime.adm.access}
                      rmaHistoryNavigation={rmaHistoryNavigation}
                    />
                  </MdmPageShell>
                </MdmRouteGate>
              )}
            />
          ) : (
            <MdmRouteGate
              action={MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_VIEW}
              resourceCode="MDM_DEVICE"
              message={formatSupportDataAccessMessage("Thiết bị")}
            >
              <MdmPageShell>
                <AssetsPage catalog={catalog} access={runtime.adm.access} />
              </MdmPageShell>
            </MdmRouteGate>
          )
        ),
        supportCategories: (
          <MdmRouteGate
            action={MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_VIEW}
            resourceCode="MDM_CUSTOMER"
            message={formatSupportDataAccessMessage("Khách hàng")}
          >
            <MdmPageShell>
              <SupportCategoriesPage
                catalog={catalog}
                access={runtime.adm.access}
                renderCustomerImport={customerImportService ? renderCustomerImport : undefined}
              />
            </MdmPageShell>
          </MdmRouteGate>
        ),
        ticketChannels: (
          <MdmRouteGate
            action={MDM_PERMISSION_ACTION_CODES.MDM_TICKET_CHANNEL_VIEW}
            resourceCode="MDM_TICKET_CHANNEL"
            message={formatSupportDataAccessMessage("Kênh tiếp nhận")}
          >
            <MdmPageShell>
              <TicketChannelsPage repository={runtime.mdm.ticketChannelRepository} />
            </MdmPageShell>
          </MdmRouteGate>
        ),
        projectDataImport: (
          <MdmRouteGate
            action={MDM_PERMISSION_ACTION_CODES.MDM_IMPORT_EXECUTE}
            resourceCode="MDM_DATA_IMPORT"
            message={formatSupportDataAccessMessage("Nhập dữ liệu")}
          >
            <MdmPageShell>
              {context && projectImportDependencies ? (
                <ProjectDataImportPage
                  dependencies={projectImportDependencies}
                  currentUser={{ email: context.pageContext.user?.email || "", displayName: context.pageContext.user?.displayName }}
                />
              ) : (
                <PageState kind="error" message="Không tìm thấy context SharePoint để thực thi import." />
              )}
            </MdmPageShell>
          </MdmRouteGate>
        ),
      },
    }),
    [
      catalog,
      runtime.platform.operationsRuntime,
      rmaRuntime,
      context,
      projectImportDependencies,
      customerImportService,
      renderCustomerImport,
      runtime.adm.access,
      runtime.mdm.ticketChannelRepository,
    ],
  );
};

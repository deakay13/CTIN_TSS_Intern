import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { MdmRouteKey } from "@core/config/tssRoutes/modules/mdmRoutes";
import {
  AssetsPage,
  SupportCategoriesPage,
  SupportProjectsPage,
  SharePointSupportCatalogManagement,
} from "@features/supportCatalog";
import { SupportImportPage } from "@features/supportImport";
import type { TssRuntime } from "@features/supportRuntime/useTssRuntime";
import type { ITssPageModule } from "../combineTssPageModules";

import { ENV_TSS_DATA_SOURCE } from "@config/EnvConfig";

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
          <SupportProjectsPage catalog={catalog} access={(runtime.platform.operationsRuntime as any).ticketAccess} />
        ),
        assets: (
          <AssetsPage
            catalog={catalog}
            access={(runtime.platform.operationsRuntime as any).ticketAccess}
            rmaCases={runtime.platform.operationsRuntime.rmaCases}
            rmaEventsByCaseId={
              runtime.platform.operationsRuntime.rmaEventsByCaseId
            }
            onTransitionRma={
              runtime.platform.operationsRuntime.transitionRma
            }
          />
        ),
        supportCategories: (
          <SupportCategoriesPage catalog={catalog} access={(runtime.platform.operationsRuntime as any).ticketAccess} />
        ),
        importReconciliation: (
          <SupportImportPage
            schemas={runtime.mdm.importSchemas}
            sources={runtime.mdm.importSources}
            dataSource={runtime.mdm.supportImportDataSource}
          />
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

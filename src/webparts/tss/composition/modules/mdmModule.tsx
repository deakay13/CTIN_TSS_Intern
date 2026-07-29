import * as React from "react";

import type { MdmRouteKey } from "@core/config/tssRoutes/modules/mdmRoutes";
import {
  AssetsPage,
  SupportCategoriesPage,
  SupportProjectsPage,
} from "@features/supportCatalog";
import { SupportImportPage } from "@features/supportImport";
import type { TssRuntime } from "@features/supportRuntime/useTssRuntime";
import type { ITssPageModule } from "../combineTssPageModules";

/**
 * Owner: feature/mdm-master-data.
 * AI scope: compose MDM pages here; do not edit the root registry.
 */
export const useMdmPageModule = (
  runtime: TssRuntime,
): ITssPageModule<MdmRouteKey> =>
  React.useMemo(
    () => ({
      key: "mdm",
      pages: {
        supportProjects: (
          <SupportProjectsPage catalog={runtime.mdm.supportCatalog} />
        ),
        assets: (
          <AssetsPage
            catalog={runtime.mdm.supportCatalog}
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
          <SupportCategoriesPage catalog={runtime.mdm.supportCatalog} />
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
      runtime.mdm.importSchemas,
      runtime.mdm.importSources,
      runtime.mdm.supportCatalog,
      runtime.mdm.supportImportDataSource,
      runtime.platform.operationsRuntime,
    ],
  );

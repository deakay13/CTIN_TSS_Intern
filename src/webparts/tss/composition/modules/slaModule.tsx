import * as React from "react";

import type { SlaRouteKey } from "@core/config/tssRoutes/modules/slaRoutes";
import type { TssRuntime } from "@features/supportRuntime/useTssRuntime";
import { SlaManagementPage } from "@features/supportSla";
import type { ITssPageModule } from "../combineTssPageModules";

/**
 * Owner: feature/sla-management.
 * AI scope: compose SLA pages here; do not edit the root registry.
 */
export const useSlaPageModule = (
  runtime: TssRuntime,
): ITssPageModule<SlaRouteKey> =>
  React.useMemo(
    () => ({
      key: "sla",
      pages: {
        slaPolicies: (
          <SlaManagementPage
            actor={runtime.adm.access}
            catalog={runtime.sla.slaPolicyCatalog}
            projects={runtime.mdm.supportProjects}
          />
        ),
      },
    }),
    [
      runtime.adm.access,
      runtime.mdm.supportProjects,
      runtime.sla.slaPolicyCatalog,
    ],
  );

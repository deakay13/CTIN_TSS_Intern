import * as React from "react";

import type { SlaRouteKey } from "@core/config/tssRoutes/modules/slaRoutes";
import type { TssRuntime } from "@features/supportRuntime/useTssRuntime";
import { SlaManagementPage, toSlaSupportAccess } from "@features/supportSla";
import { useAdmAccess } from "@features/supportAccess/ui";
import type { ITssPageModule } from "../combineTssPageModules";

/**
 * Owner: feature/sla-management.
 * AI scope: compose SLA pages here; do not edit the root registry.
 */
export const useSlaPageModule = (
  runtime: TssRuntime,
): ITssPageModule<SlaRouteKey> => {
  const { access } = useAdmAccess();
  const slaAccess = React.useMemo(() => toSlaSupportAccess(access), [access]);
  return React.useMemo(
    () => ({
      key: "sla",
      pages: {
        slaPolicies: (
          <SlaManagementPage
            actor={slaAccess}
            dataSource={runtime.sla.slaAdministrationDataSource}
          />
        ),
      },
    }),
    [
      slaAccess,
      runtime.sla.slaAdministrationDataSource,
    ],
  );
};

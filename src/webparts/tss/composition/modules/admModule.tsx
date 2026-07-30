import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { AdmRouteKey } from "@core/config/tssRoutes/modules/admRoutes";
import type { TssRuntime } from "@features/supportRuntime/useTssRuntime";
import { AdmHubPage } from "@features/supportOrganization";
import type { ITssPageModule } from "../combineTssPageModules";

/**
 * Owner: feature/adm-rbac-routing.
 * AI scope: compose ADM pages here; do not edit the root registry.
 */
export const useAdmPageModule = (
  runtime: TssRuntime,
  context?: WebPartContext,
): ITssPageModule<AdmRouteKey> =>
  React.useMemo(
    () => ({
      key: "adm",
      pages: {
        admHub: <AdmHubPage runtime={runtime} context={context} />,
      },
    }),
    [runtime, context],
  );

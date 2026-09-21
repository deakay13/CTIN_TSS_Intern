import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { AdmRouteKey } from "@core/config/tssRoutes/modules/admRoutes";
import type { TssRuntime } from "@features/supportRuntime/useTssRuntime";
import { AdmHubPage } from "@features/supportOrganization";
import {
  IntakeEmailExclusionManagementPanel,
  IntakeEmailExclusionService,
  MemoryIntakeEmailExclusionRepository,
  SharePointIntakeEmailExclusionRepository,
} from "@features/intakeEmailExclusions";
import { ENV_TSS_DATA_SOURCE } from "@config/EnvConfig";
import type { ITssPageModule } from "../combineTssPageModules";

/**
 * Owner: feature/adm-rbac-routing.
 * AI scope: compose ADM pages here; do not edit the root registry.
 */
export const useAdmPageModule = (
  runtime: TssRuntime,
  context?: WebPartContext,
): ITssPageModule<AdmRouteKey> => {
  const exclusionService = React.useMemo(() => {
    const repository = context && String(ENV_TSS_DATA_SOURCE).toLowerCase() === "sharepoint"
      ? new SharePointIntakeEmailExclusionRepository(context)
      : new MemoryIntakeEmailExclusionRepository();
    return new IntakeEmailExclusionService(repository);
  }, [context]);

  return React.useMemo(
    () => ({
      key: "adm",
      pages: {
        admHub: (
          <AdmHubPage
            runtime={runtime}
            context={context}
            intakeEmailExclusionsPanel={(
              <IntakeEmailExclusionManagementPanel service={exclusionService} />
            )}
          />
        ),
      },
    }),
    [runtime, context, exclusionService],
  );
};

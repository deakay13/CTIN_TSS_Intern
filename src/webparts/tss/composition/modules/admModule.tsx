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
import type { IIntakeEmailExclusionRepository } from "@features/intakeEmailExclusions";
import { useAdmAccess } from "@features/supportAccess/ui";
import { ENV_TSS_DATA_SOURCE } from "@config/EnvConfig";
import type { ITssPageModule } from "../combineTssPageModules";

/**
 * Owner: feature/adm-rbac-routing.
 * AI scope: compose ADM pages here; do not edit the root registry.
 */
const AuthorizedIntakeEmailExclusionsPanel: React.FC<{
  readonly repository: IIntakeEmailExclusionRepository;
}> = ({ repository }) => {
  const { access } = useAdmAccess();
  const service = React.useMemo(
    () => new IntakeEmailExclusionService(repository, access),
    [access, repository],
  );

  return <IntakeEmailExclusionManagementPanel service={service} />;
};

export const useAdmPageModule = (
  runtime: TssRuntime,
  context?: WebPartContext,
): ITssPageModule<AdmRouteKey> => {
  const exclusionRepository = React.useMemo(() => {
    const repository = context && String(ENV_TSS_DATA_SOURCE).toLowerCase() === "sharepoint"
      ? new SharePointIntakeEmailExclusionRepository(context)
      : new MemoryIntakeEmailExclusionRepository();
    return repository;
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
              <AuthorizedIntakeEmailExclusionsPanel repository={exclusionRepository} />
            )}
          />
        ),
      },
    }),
    [runtime, context, exclusionRepository],
  );
};

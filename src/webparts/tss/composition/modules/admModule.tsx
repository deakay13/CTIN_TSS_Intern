import * as React from "react";

import type { AdmRouteKey } from "@core/config/tssRoutes/modules/admRoutes";
import type { TssRuntime } from "@features/supportRuntime/useTssRuntime";
import { StaffSkillsPage } from "@features/staffSkills";
import { SupportOrganizationPage } from "@features/supportOrganization";
import type { ITssPageModule } from "../combineTssPageModules";

/**
 * Owner: feature/adm-rbac-routing.
 * AI scope: compose ADM pages here; do not edit the root registry.
 */
export const useAdmPageModule = (
  runtime: TssRuntime,
): ITssPageModule<AdmRouteKey> =>
  React.useMemo(
    () => ({
      key: "adm",
      pages: {
        staffSkills: (
          <StaffSkillsPage dataSource={runtime.adm.staffSkillDataSource} />
        ),
        supportOrganization: (
          <SupportOrganizationPage
            actor={runtime.adm.access}
            repository={runtime.adm.supportOrganizationRepository}
          />
        ),
      },
    }),
    [
      runtime.adm.access,
      runtime.adm.staffSkillDataSource,
      runtime.adm.supportOrganizationRepository,
    ],
  );

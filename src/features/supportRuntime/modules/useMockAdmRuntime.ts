import * as React from "react";

import type { ICurrentUser } from "@core/models";
import {
  createMockSupportAccess,
  MockStaffSkillDataSource,
  MockSupportOrganizationDataSource,
} from "@features/supportMock";

/**
 * Owner: feature/adm-rbac-routing.
 * AI scope: compose ADM mock dependencies here; do not extend the root runtime.
 */
export const useMockAdmRuntime = (currentUser: ICurrentUser) => {
  const access = React.useMemo(
    () => createMockSupportAccess(currentUser),
    [currentUser],
  );
  const staffSkillDataSource = React.useMemo(
    () => new MockStaffSkillDataSource(),
    [],
  );
  const supportOrganizationRepository = React.useMemo(
    () => new MockSupportOrganizationDataSource(),
    [],
  );

  return {
    access,
    staffSkillDataSource,
    supportOrganizationRepository,
  };
};

export type MockAdmRuntime = ReturnType<typeof useMockAdmRuntime>;

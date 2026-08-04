import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { ICurrentUser } from "@core/models";
import { createMockSupportAccess } from "@features/supportMock";
import SharePointSupportOrganizationRepository from
  "@features/supportOrganization/repositories/SharePointSupportOrganizationRepository";
import { MockStaffSkillDataSource } from "@features/supportMock";

export const useSharePointAdmRuntime = (
  context: WebPartContext,
  currentUser: ICurrentUser,
) => {
  const access = React.useMemo(
    () => createMockSupportAccess(currentUser),
    [currentUser],
  );

  const staffSkillDataSource = React.useMemo(
    () => new MockStaffSkillDataSource(),
    [],
  );

  const supportOrganizationRepository = React.useMemo(
    () => new SharePointSupportOrganizationRepository(context),
    [context],
  );

  return {
    access,
    staffSkillDataSource,
    supportOrganizationRepository: supportOrganizationRepository as any,
  };
};

export type SharePointAdmRuntime = ReturnType<typeof useSharePointAdmRuntime>;

import * as React from "react";

import type { ISupportAccess } from "@features/supportAccess";
import {
  createMockFrmRuntime,
  type IMockFrmActor,
  type IMockFrmRuntime,
  type MockFrmRole,
} from "@features/supportMock";

const hasRole = (
  access: ISupportAccess,
  role: ISupportAccess["roles"][number],
): boolean => access.roles.indexOf(role) >= 0;

export const toMockFrmActor = (
  access: ISupportAccess,
): IMockFrmActor => {
  const roles: MockFrmRole[] = [];

  if (hasRole(access, "OperationsManager")) {
    roles.push("OperationsManager");
  }
  if (hasRole(access, "RegionalLead")) {
    roles.push("RegionalLead");
  }
  if (
    hasRole(access, "L1") ||
    hasRole(access, "L2") ||
    hasRole(access, "L3")
  ) {
    roles.push("SupportEngineer");
  }

  return {
    isActive: access.isActive,
    roles,
  };
};

export const useMockFrmRuntime = (
  access: ISupportAccess,
): IMockFrmRuntime => {
  const actor = React.useMemo(
    () => toMockFrmActor(access),
    [access],
  );

  return React.useMemo(
    () => createMockFrmRuntime(actor),
    [actor],
  );
};

export type MockFrmRuntime = ReturnType<typeof useMockFrmRuntime>;

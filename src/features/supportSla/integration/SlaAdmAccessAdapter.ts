import {
  PERMISSION_ACTION_CODES,
  type IAdmAccessSnapshot,
  type ISupportAccess,
} from "@features/supportAccess";

/**
 * SLA consumes the effective permission result owned by ADM.  The mapping
 * stays in SLA so ADM remains the sole owner of assignments and evaluation.
 */
export const toSlaSupportAccess = (
  access: IAdmAccessSnapshot,
): ISupportAccess => {
  const isSlaAdmin = access.can(PERMISSION_ACTION_CODES.ADM_MANAGE_ROLES);
  const isTeamLead = !isSlaAdmin && (
    access.can(PERMISSION_ACTION_CODES.ADM_TEAM_MANAGE) ||
    access.can(PERMISSION_ACTION_CODES.ADM_ROUTING_MANAGE) ||
    // ADM_TEAM_LEAD is represented by the routing-evaluation permission
    // in the live ADM permission set.
    access.can(PERMISSION_ACTION_CODES.ADM_ROUTING_EVALUATE)
  );
  return {
    email: access.context.userEmail,
    displayName: access.context.userEmail || "SLA user",
    isActive: access.hasAnyAccess,
    roles: isSlaAdmin
      ? ["OperationsManager"]
      : isTeamLead
        ? ["RegionalLead"]
        : ["L1"],
    permittedRegions: [],
    permittedSupportProjectIds: [],
    skillIds: [],
  };
};

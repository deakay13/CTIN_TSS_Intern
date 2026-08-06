import type { ICurrentUser } from "@core/models";
import type { ISupportAccess } from "@features/supportAccess";
import { SUPPORT_REGIONS } from "@features/supportCore";

const isSharePointWorkbench = (): boolean =>
  typeof window !== "undefined" &&
  window.location.pathname.toLowerCase().indexOf("/_layouts/15/workbench.aspx") >= 0;

/**
 * Temporary TKT-only development bypass while the ADM RBAC implementation is
 * being completed. It is deliberately restricted to SharePoint Workbench and
 * retains the authenticated user's identity for all Ticket audit events.
 */
export const resolveTicketWorkbenchAccess = (
  access: ISupportAccess,
  currentUser: ICurrentUser,
): ISupportAccess => {
  if (!isSharePointWorkbench()) return access;

  console.warn("[TKT_RBAC_BYPASS] Enabled for SharePoint Workbench only.");
  return {
    email: currentUser.email || access.email,
    displayName: currentUser.displayName || access.displayName,
    isActive: true,
    roles: ["OperationsManager"],
    permittedRegions: SUPPORT_REGIONS,
    permittedSupportProjectIds: [],
    skillIds: access.skillIds,
  };
};

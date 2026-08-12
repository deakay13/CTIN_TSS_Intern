import type { ISlaCommandActor, SlaCommandRole } from "../models/ISlaControlWorkflow";
import type { ISlaRuntimeAccess } from "../models/ISlaRuntimeAccess";
import { SLA_PERMISSION_ACTION_CODES } from "../constants";

export interface ISlaActorAccess {
  role: SlaCommandRole;
  actor: ISlaCommandActor;
  canManageCatalog: boolean;
  canPublishCatalog: boolean;
  canManageCalendar: boolean;
  canManageMapping: boolean;
  canOperateSla: boolean;
  canApprovePause: boolean;
  canRejectPause: boolean;
  canResumeSla: boolean;
  canRecalculateSla: boolean;
  canManageNotifications: boolean;
}

/**
 * Resolves SLA workflow capabilities from the effective action grants returned
 * by SharePoint AuthorizationService. Permission-set codes remain diagnostic
 * source metadata; they never assign a user or role in TypeScript.
 */
export const resolveSlaActorAccess = (
  access: ISlaRuntimeAccess | undefined,
): ISlaActorAccess => {
  const userEmail = access?.context.userEmail || "";
  const can = (actionCode: string): boolean => Boolean(access?.can(actionCode));
  const role: SlaCommandRole = can(SLA_PERMISSION_ACTION_CODES.catalogManage)
    ? "SlaAdmin"
    : (can(SLA_PERMISSION_ACTION_CODES.pauseApprove) ||
      can(SLA_PERMISSION_ACTION_CODES.pauseReject) ||
      can(SLA_PERMISSION_ACTION_CODES.resume) ||
      can(SLA_PERMISSION_ACTION_CODES.recalculate)
      ? "TeamLead"
      : "SupportEngineer");

  const privileged = role === "SlaAdmin" || role === "TeamLead";
  const commandActor: ISlaCommandActor = {
    id: userEmail,
    displayName: userEmail || "SLA user",
    role,
  };

  return {
    role,
    actor: commandActor,
    canManageCatalog: can(SLA_PERMISSION_ACTION_CODES.catalogManage),
    canPublishCatalog: can(SLA_PERMISSION_ACTION_CODES.catalogPublish),
    canManageCalendar: can(SLA_PERMISSION_ACTION_CODES.calendarManage),
    canManageMapping: can(SLA_PERMISSION_ACTION_CODES.mappingManage),
    canOperateSla: can(SLA_PERMISSION_ACTION_CODES.ticketOperate),
    canApprovePause: can(SLA_PERMISSION_ACTION_CODES.pauseApprove),
    canRejectPause: can(SLA_PERMISSION_ACTION_CODES.pauseReject),
    canResumeSla: privileged && can(SLA_PERMISSION_ACTION_CODES.resume),
    canRecalculateSla: privileged && can(SLA_PERMISSION_ACTION_CODES.recalculate),
    canManageNotifications: can(SLA_PERMISSION_ACTION_CODES.notificationManage),
  };
};

export default resolveSlaActorAccess;

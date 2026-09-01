import {
  RMA_PERMISSION_ACTION_CODES,
  type IRmaCapabilities,
  type RmaPermissionActionCode,
} from "../domain/RmaPermissions";

export type RmaPermissionDecisions = Readonly<Partial<Record<RmaPermissionActionCode, boolean>>>;

export const isRmaActionAllowed = (
  decisions: RmaPermissionDecisions,
  action: RmaPermissionActionCode,
): boolean => decisions[action] === true;

export const buildRmaCapabilities = (decisions: RmaPermissionDecisions): IRmaCapabilities => ({
  canRead: isRmaActionAllowed(decisions, RMA_PERMISSION_ACTION_CODES.read),
  canCreate: isRmaActionAllowed(decisions, RMA_PERMISSION_ACTION_CODES.create),
  canUpdate: isRmaActionAllowed(decisions, RMA_PERMISSION_ACTION_CODES.update),
  canTransition: isRmaActionAllowed(decisions, RMA_PERMISSION_ACTION_CODES.transition),
  canAssign: isRmaActionAllowed(decisions, RMA_PERMISSION_ACTION_CODES.assign),
  canCancel: isRmaActionAllowed(decisions, RMA_PERMISSION_ACTION_CODES.cancel),
  canReopen: isRmaActionAllowed(decisions, RMA_PERMISSION_ACTION_CODES.reopen),
  canCorrect: isRmaActionAllowed(decisions, RMA_PERMISSION_ACTION_CODES.correct),
});

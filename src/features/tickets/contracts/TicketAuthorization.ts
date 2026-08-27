import type {
  EffectiveDataScopeExpression,
  IDataScopeResourceSnapshot,
  IEffectivePermissionEvaluation,
} from "@features/supportAccess/domain/models";

/** Canonical RBAC v2 action catalog owned by TKT. */
export const TICKET_PERMISSION_ACTION_CODES = {
  read: "ticket.read",
  create: "ticket.create",
  triage: "ticket.triage",
  assign: "ticket.assign",
  reassign: "ticket.reassign",
  statusUpdate: "ticket.status.update",
  worklogAdd: "ticket.worklog.add",
  worklogCorrect: "ticket.worklog.correct",
  milestoneRecord: "ticket.milestone.record",
  resolve: "ticket.resolve",
  approve: "ticket.approve",
  rejectResolution: "ticket.reject_resolution",
  close: "ticket.close",
  escalate: "ticket.escalate",
  reopen: "ticket.reopen",
  cancel: "ticket.cancel",
  outOfScopeCreate: "ticket.out_of_scope.create",
  scopeCorrect: "ticket.scope.correct",
} as const;

export type TicketPermissionActionCode =
  (typeof TICKET_PERMISSION_ACTION_CODES)[keyof typeof TICKET_PERMISSION_ACTION_CODES];

export const TICKET_PERMISSION_ACTION_CODE_LIST: readonly TicketPermissionActionCode[] = Object.freeze([
  TICKET_PERMISSION_ACTION_CODES.read,
  TICKET_PERMISSION_ACTION_CODES.create,
  TICKET_PERMISSION_ACTION_CODES.triage,
  TICKET_PERMISSION_ACTION_CODES.assign,
  TICKET_PERMISSION_ACTION_CODES.reassign,
  TICKET_PERMISSION_ACTION_CODES.statusUpdate,
  TICKET_PERMISSION_ACTION_CODES.worklogAdd,
  TICKET_PERMISSION_ACTION_CODES.worklogCorrect,
  TICKET_PERMISSION_ACTION_CODES.milestoneRecord,
  TICKET_PERMISSION_ACTION_CODES.resolve,
  TICKET_PERMISSION_ACTION_CODES.approve,
  TICKET_PERMISSION_ACTION_CODES.rejectResolution,
  TICKET_PERMISSION_ACTION_CODES.close,
  TICKET_PERMISSION_ACTION_CODES.escalate,
  TICKET_PERMISSION_ACTION_CODES.reopen,
  TICKET_PERMISSION_ACTION_CODES.cancel,
  TICKET_PERMISSION_ACTION_CODES.outOfScopeCreate,
  TICKET_PERMISSION_ACTION_CODES.scopeCorrect,
]);

/** `Region: All` grants every Ticket region without becoming an unrestricted All grant. */
export const hasAllTicketRegionScope = (
  scope: Pick<EffectiveDataScopeExpression, "keyedScopes">,
): boolean => Boolean(
  scope.keyedScopes.Region?.some((key) => key.trim().toLowerCase() === "all"),
);

export interface ITicketAuthorizationDecision {
  readonly action: TicketPermissionActionCode;
  readonly allowed: boolean;
  readonly decision: IEffectivePermissionEvaluation["decision"];
  readonly effectiveScope: EffectiveDataScopeExpression;
  readonly sources: IEffectivePermissionEvaluation["sources"];
  readonly issues: IEffectivePermissionEvaluation["issues"];
}

export interface ITicketAuthorizationSnapshot {
  readonly principalEmail: string;
  readonly decisions: Readonly<Record<TicketPermissionActionCode, ITicketAuthorizationDecision>>;
  readonly resolvedAt: number;
}

/** Resource shape used while filtering create-scope catalog options. */
export interface ITicketAuthorizationResource extends IDataScopeResourceSnapshot {
  readonly customerId?: number;
}

export interface ITicketRuntimeAccess {
  readonly snapshot: ITicketAuthorizationSnapshot;
  canAction(action: TicketPermissionActionCode): boolean;
  assertActionAllowed(action: TicketPermissionActionCode): Promise<void>;
}

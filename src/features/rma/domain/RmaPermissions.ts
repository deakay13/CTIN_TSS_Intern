export const RMA_PERMISSION_ACTION_CODES = {
  read: "rma.read",
  create: "rma.create",
  update: "rma.update",
  transition: "rma.transition",
  assign: "rma.assign",
  cancel: "rma.cancel",
  reopen: "rma.reopen",
  correct: "rma.correct",
} as const;

export type RmaPermissionActionCode =
  (typeof RMA_PERMISSION_ACTION_CODES)[keyof typeof RMA_PERMISSION_ACTION_CODES];

export interface IRmaCapabilities {
  readonly canRead: boolean;
  readonly canCreate: boolean;
  readonly canUpdate: boolean;
  readonly canTransition: boolean;
  readonly canAssign: boolean;
  readonly canCancel: boolean;
  readonly canReopen: boolean;
  readonly canCorrect: boolean;
}

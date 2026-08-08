/** Action identifiers understood by the SLA feature. Assignments and scopes
 * are resolved dynamically from SharePoint Permission Sets. */
export const SLA_PERMISSION_ACTION_CODES = {
  // These values must match the action codes already registered in the
  // SharePoint Permission Catalog (the property names are feature semantics).
  view: "sla.definition.view",
  catalogManage: "sla.definition.manage",
  ticketOperate: "sla.ticket.pause",
  pauseApprove: "sla.ticket.pause",
  recalculate: "sla.ticket.recalculate",
  notificationManage: "sla.escalation.manage",
} as const;

export type SlaPermissionActionCode = typeof SLA_PERMISSION_ACTION_CODES[
  keyof typeof SLA_PERMISSION_ACTION_CODES
];

export const SLA_PERMISSION_ACTION_CODE_LIST: readonly SlaPermissionActionCode[] = Object.freeze(
  Object.keys(SLA_PERMISSION_ACTION_CODES).map((key) =>
    SLA_PERMISSION_ACTION_CODES[key as keyof typeof SLA_PERMISSION_ACTION_CODES],
  ),
);

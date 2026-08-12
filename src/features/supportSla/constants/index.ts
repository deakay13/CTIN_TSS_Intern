/** Action identifiers understood by the SLA feature. Assignments and scopes
 * are resolved dynamically from SharePoint Permission Sets. */
export const SLA_PERMISSION_ACTION_CODES = {
  // These values must match the action codes already registered in the
  // SharePoint Permission Catalog (the property names are feature semantics).
  view: "sla.definition.view",
  catalogManage: "sla.definition.manage",
  catalogPublish: "sla.definition.publish",
  calendarManage: "sla.calendar.manage",
  mappingManage: "sla.mapping.manage",
  ticketView: "sla.ticket.view",
  ticketOperate: "sla.ticket.pause.request",
  pauseApprove: "sla.ticket.pause.approve",
  pauseReject: "sla.ticket.pause.reject",
  resume: "sla.ticket.resume",
  recalculate: "sla.ticket.recalculate",
  notificationManage: "sla.escalation.manage",
  /** Legacy action retained only for read/transition diagnostics. */
  legacyTicketPause: "sla.ticket.pause",
} as const;

export type SlaPermissionActionCode = typeof SLA_PERMISSION_ACTION_CODES[
  keyof typeof SLA_PERMISSION_ACTION_CODES
];

export const SLA_PERMISSION_ACTION_CODE_LIST: readonly SlaPermissionActionCode[] = Object.freeze(
  Object.keys(SLA_PERMISSION_ACTION_CODES).map((key) =>
    SLA_PERMISSION_ACTION_CODES[key as keyof typeof SLA_PERMISSION_ACTION_CODES],
  ),
);

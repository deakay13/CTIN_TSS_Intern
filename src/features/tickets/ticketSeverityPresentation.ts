import { formatTicketSeverityDisplay } from "@features/supportCore";

import type { ITicket } from "./models/ITicket";

export const OUT_OF_SCOPE_SEVERITY_LABEL = "Out of scope";

export const isTicketOutOfScope = (
  ticket: Pick<ITicket, "scopeResolutionState" | "scopeStatus">,
): boolean => ticket.scopeResolutionState === "OutOfScope" || ticket.scopeStatus === "OutOfScope";

/**
 * OutOfScope severity is derived from the published global SLA. The persisted
 * severity ID remains available for commands and reporting; this helper only
 * controls the user-facing label.
 */
export const getTicketSeverityDisplay = (ticket: ITicket): string => {
  if (isTicketOutOfScope(ticket)) return OUT_OF_SCOPE_SEVERITY_LABEL;
  const severity = ticket.severity || ticket.severityCode || ticket.severityLevel;
  return formatTicketSeverityDisplay(severity) || "Chưa phân loại";
};

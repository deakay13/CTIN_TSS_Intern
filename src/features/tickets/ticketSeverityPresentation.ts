import { formatTicketSeverityDisplay } from "@features/supportCore";

import type { ITicket } from "./models/ITicket";

export const OUT_OF_SCOPE_SEVERITY_LABEL = "Out of scope";

export const isTicketOutOfScope = (
  ticket: Pick<ITicket, "scopeResolutionState" | "scopeStatus">,
): boolean => ticket.scopeResolutionState === "OutOfScope" || ticket.scopeStatus === "OutOfScope";

export const getTicketSeverityDisplay = (ticket: ITicket): string => {
  const severity = ticket.severityLevel || ticket.severity || ticket.severityCode;
  return formatTicketSeverityDisplay(severity) || "Chưa phân loại";
};

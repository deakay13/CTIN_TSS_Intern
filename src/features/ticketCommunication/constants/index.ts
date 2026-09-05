export const TICKET_COMMUNICATION_CONTRACT_VERSION = "1.0" as const;

export const TICKET_COMMUNICATION_AUDIENCES = ["Customer", "Vendor"] as const;
export const TICKET_COMMUNICATION_DIRECTIONS = ["Inbound", "Outbound"] as const;
export const TICKET_COMMUNICATION_THREAD_STATUSES = ["Draft", "Active", "Closed", "Error"] as const;
export const TICKET_COMMUNICATION_DELIVERY_STATUSES = [
  "Received",
  "Pending",
  "Processing",
  "Sent",
  "Failed",
  "DeadLetter",
] as const;
export const TICKET_COMMUNICATION_ARCHIVE_STATUSES = ["Pending", "Succeeded", "Failed"] as const;
export const COMMUNICATION_ADDRESS_SOURCES = [
  "Profile",
  "TicketRequester",
  "InboundCarryForward",
  "Manual",
] as const;

export const TICKET_COMMUNICATION_ACTION_CODES = {
  view: "ticket.communication.view",
  customerSend: "ticket.communication.customer.send",
  vendorSend: "ticket.communication.vendor.send",
  vendorOpenCase: "ticket.communication.vendor.open-case",
  retry: "ticket.communication.retry",
  linkRma: "ticket.communication.link-rma",
  configureProfile: "ticket.communication.configure-profile",
} as const;

export const TICKET_COMMUNICATION_ERROR_CODES = [
  "TKT_COMM_THREAD_NOT_FOUND",
  "TKT_COMM_PROFILE_NOT_FOUND",
  "TKT_COMM_PROFILE_AMBIGUOUS",
  "TKT_COMM_RECIPIENT_INVALID",
  "TKT_COMM_AUDIENCE_MIXED",
  "TKT_COMM_PERMISSION_DENIED",
  "TKT_COMM_CONCURRENCY_CONFLICT",
  "TKT_COMM_DUPLICATE_OPERATION",
  "TKT_COMM_DELIVERY_FAILED",
  "TKT_COMM_DELIVERY_UNCERTAIN",
  "TKT_COMM_ARCHIVE_WARNING",
  "TKT_COMM_INBOUND_AMBIGUOUS",
  "TKT_COMM_RMA_MISMATCH",
] as const;

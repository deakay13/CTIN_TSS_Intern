"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.TICKET_COMMUNICATION_ERROR_CODES = exports.TICKET_COMMUNICATION_ACTION_CODES = exports.COMMUNICATION_ADDRESS_SOURCES = exports.TICKET_COMMUNICATION_ARCHIVE_STATUSES = exports.TICKET_COMMUNICATION_DELIVERY_STATUSES = exports.TICKET_COMMUNICATION_THREAD_STATUSES = exports.TICKET_COMMUNICATION_DIRECTIONS = exports.TICKET_COMMUNICATION_AUDIENCES = exports.TICKET_COMMUNICATION_CONTRACT_VERSION = void 0;
exports.TICKET_COMMUNICATION_CONTRACT_VERSION = "1.0";
exports.TICKET_COMMUNICATION_AUDIENCES = ["Customer", "Vendor"];
exports.TICKET_COMMUNICATION_DIRECTIONS = ["Inbound", "Outbound"];
exports.TICKET_COMMUNICATION_THREAD_STATUSES = ["Draft", "Active", "Closed", "Error"];
exports.TICKET_COMMUNICATION_DELIVERY_STATUSES = [
    "Received",
    "Pending",
    "Processing",
    "Sent",
    "Failed",
    "DeadLetter",
];
exports.TICKET_COMMUNICATION_ARCHIVE_STATUSES = ["Pending", "Succeeded", "Failed"];
exports.COMMUNICATION_ADDRESS_SOURCES = [
    "Profile",
    "TicketRequester",
    "InboundCarryForward",
    "Manual",
];
exports.TICKET_COMMUNICATION_ACTION_CODES = {
    view: "ticket.communication.view",
    customerSend: "ticket.communication.customer.send",
    vendorSend: "ticket.communication.vendor.send",
    vendorOpenCase: "ticket.communication.vendor.open-case",
    retry: "ticket.communication.retry",
    linkRma: "ticket.communication.link-rma",
    configureProfile: "ticket.communication.configure-profile",
};
exports.TICKET_COMMUNICATION_ERROR_CODES = [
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
];

import type { IRuntimeFormContext } from "../../models/runtimeForm";

export interface ISampleTicketItem {
  ticketCode: string;
  title: string;
  context: IRuntimeFormContext;
}

export const SAMPLE_TICKETS_CATALOG: readonly ISampleTicketItem[] = [
  {
    ticketCode: "TKT-2026-001",
    title: "TKT-2026-001 | Sự cố mất kết nối mạng (Project: PRJ-DEFAULT, Critical)",
    context: {
      action: "Resolve",
      projectKey: "PRJ-DEFAULT",
      severityCode: "Critical",
      statusKey: "InProgress",
      ticketTypeKey: "Incident",
    },
  },
  {
    ticketCode: "TKT-2026-002",
    title: "TKT-2026-002 | Yêu cầu hỗ trợ khách hàng (Customer: CUS-DEFAULT, Major)",
    context: {
      action: "Close",
      customerKey: "CUS-DEFAULT",
      severityCode: "Major",
      statusKey: "Resolved",
      ticketTypeKey: "ServiceRequest",
    },
  },
  {
    ticketCode: "TKT-2026-003",
    title: "TKT-2026-003 | Chuyển cấp xử lý hạ tầng (Severity: Critical)",
    context: {
      action: "Escalate",
      severityCode: "Critical",
      statusKey: "InProgress",
      ticketTypeKey: "Incident",
    },
  },
  {
    ticketCode: "TKT-2026-004",
    title: "TKT-2026-004 | Tiếp nhận sự cố mới (Phạm vi mặc định)",
    context: {
      action: "Create",
      statusKey: "Open",
      ticketTypeKey: "Incident",
    },
  },
];

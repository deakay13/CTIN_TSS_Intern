import type {
  SupportRegion,
  TicketSeverity,
  TicketSource,
  TicketStatus,
} from "@features/supportCore";

export interface ITicket {
  id: number;
  ticketNumber: string;
  source: TicketSource;
  status: TicketStatus;
  region: SupportRegion;
  summary: string;
  requesterEmail: string;
  severity?: TicketSeverity;
  supportProjectId?: number;
  assetId?: number;
  slaPolicyId?: number;
  assigneeEmail?: string;
  resolutionSummary?: string;
  closureEvidence?: string;
}

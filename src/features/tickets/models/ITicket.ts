import type {
  SupportRegion,
  TicketSeverity,
  TicketSource,
  TicketStatus,
} from "@features/supportCore";
import type { ITicketSla } from "@features/supportSla/models/ITicketSla";

export interface ITicket {
  id: number;
  ticketNumber: string;
  source: TicketSource;
  status: TicketStatus;
  region: SupportRegion;
  summary: string;
  requesterEmail: string;
  severityId?: number;
  severity?: TicketSeverity;
  severityLevel?: string;
  supportProjectId?: number;
  categoryId?: number;
  assetId?: number;
  slaPolicyId?: number;
  sla?: ITicketSla;
  assigneeEmail?: string;
  resolutionSummary?: string;
  closureEvidence?: string;
}

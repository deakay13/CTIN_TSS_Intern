import type {
  SupportRegion,
  TicketSeverity,
  TicketSource,
  TicketStatus,
} from "@features/supportCore";
import type { ITicketSla } from "@features/supportSla/models/ITicketSla";
import type {
  ITicketCustomerSnapshot,
  ITicketDeviceSnapshot,
  ITicketProjectSnapshot,
  ITicketSlaSnapshot,
  TktWaitingReason,
} from "../contracts/ITicketContracts";

export interface ITicket {
  id: number;
  ticketNumber: string;
  source: TicketSource;
  status: TicketStatus;
  region?: SupportRegion;
  summary: string;
  requesterEmail: string;
  requesterName?: string;
  description?: string;
  severityId?: number;
  severity?: TicketSeverity;
  severityLevel?: string;
  priority?: string;
  ticketType?: string;
  serialNumber?: string;
  customerId?: number;
  supportProjectId?: number;
  categoryId?: number;
  assetId?: number;
  slaPolicyId?: number;
  sla?: ITicketSla;
  assigneeEmail?: string;
  assignedTeamId?: number;
  resolutionSummary?: string;
  closureEvidence?: string;
  waitingReason?: TktWaitingReason;
  customerSnapshot?: ITicketCustomerSnapshot;
  projectSnapshot?: ITicketProjectSnapshot;
  deviceSnapshot?: ITicketDeviceSnapshot;
  slaSnapshot?: ITicketSlaSnapshot;
  version?: string;
}

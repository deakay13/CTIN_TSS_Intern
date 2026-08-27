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
  ITicketParticipantReadModel,
  ITicketSlaSnapshot,
  TktApprovalStatus,
  TktWaitingReason,
  TicketScopeStatus,
  TicketScopeResolutionState,
} from "../contracts/ITicketContracts";
import type { TicketSlaRelationState } from "../contracts/ITicketDependencyGateways";
import type { ISharePointAttachment } from "@core/models";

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
  severityCode?: string;
  severity?: TicketSeverity;
  severityLevel?: string;
  priority?: string;
  ticketType?: string;
  technologyKey?: string;
  serialNumber?: string;
  scopeStatus?: TicketScopeStatus;
  scopeResolutionState?: TicketScopeResolutionState;
  reportedProjectId?: number;
  reportedProjectText?: string;
  reportedCustomerId?: number;
  serialSource?: string;
  customerProvidedConfirmed?: boolean;
  scopeVerificationNote?: string;
  customerId?: number;
  supportProjectId?: number;
  categoryId?: number;
  assetId?: number;
  slaPolicyId?: number;
  sla?: ITicketSla;
  assigneeName?: string;
  assigneeEmail?: string;
  participants?: readonly ITicketParticipantReadModel[];
  assignedTeamId?: number;
  rootCause?: string;
  workaround?: string;
  resolution?: string;
  closureFormResponseId?: number;
  waitingReason?: TktWaitingReason;
  approvalStatus?: TktApprovalStatus;
  customerSnapshot?: ITicketCustomerSnapshot;
  projectSnapshot?: ITicketProjectSnapshot;
  deviceSnapshot?: ITicketDeviceSnapshot;
  slaSnapshot?: ITicketSlaSnapshot;
  slaRelationState?: TicketSlaRelationState;
  slaRelationMessage?: string;
  firstResponseAt?: Date;
  onsiteAt?: Date;
  workaroundAt?: Date;
  resolvedAt?: Date;
  closedAt?: Date;
  attachments?: readonly ISharePointAttachment[];
  workflowCapabilities?: Readonly<Record<string, boolean>>;
  version?: string;
  /** Transient warning returned when the Ticket exists but a downstream side effect is incomplete. */
  creationWarning?: string;
}

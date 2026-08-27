import type { SlaState, TicketSource, TicketStatus } from "@features/supportCore";
import type { ITicketReadModel, TktStatus } from "../contracts/ITicketContracts";
import type { ITicket } from "../models/ITicket";
import type { ITicketQueueItem } from "../viewmodels/useTicketListVM";

/** Maps canonical TKT read models to the legacy presentation contracts. */
export const mapCanonicalStatusToUiStatus = (status: TktStatus): TicketStatus => status as unknown as TicketStatus;

export const mapReadModelToTicket = (readModel: ITicketReadModel): ITicket => ({
  id: readModel.id,
  ticketNumber: readModel.ticketCode,
  source: readModel.source as TicketSource,
  status: mapCanonicalStatusToUiStatus(readModel.status),
  region: undefined,
  summary: readModel.subject,
  description: readModel.description,
  requesterEmail: readModel.requesterEmail || "",
  requesterName: readModel.requesterName,
  severityId: readModel.severityId,
  severityCode: readModel.severityCode,
  supportProjectId: readModel.projectId,
  customerId: readModel.customerId,
  assetId: readModel.deviceId,
  severity: readModel.severityCode as ITicket["severity"],
  priority: readModel.priority,
  ticketType: readModel.ticketType,
  serialNumber: readModel.serialNumber,
  scopeStatus: readModel.scopeStatus,
  scopeResolutionState: readModel.scopeResolutionState,
  reportedProjectId: readModel.reportedProjectId,
  reportedProjectText: readModel.reportedProjectText,
  reportedCustomerId: readModel.reportedCustomerId,
  serialSource: readModel.serialSource,
  customerProvidedConfirmed: readModel.customerProvidedConfirmed,
  scopeVerificationNote: readModel.scopeVerificationNote,
  severityLevel: readModel.severityLevel,
  rootCause: readModel.rootCause,
  workaround: readModel.workaround,
  resolution: readModel.resolution,
  closureFormResponseId: readModel.closureFormResponseId,
  assigneeName: readModel.primaryAssigneeName,
  assigneeEmail: readModel.primaryAssigneeId,
  participants: readModel.participants?.map((participant) => ({ ...participant })),
  assignedTeamId: readModel.assignedTeamId,
  waitingReason: readModel.waitingReason,
  approvalStatus: readModel.approvalStatus,
  customerSnapshot: readModel.customerSnapshot,
  projectSnapshot: readModel.projectSnapshot,
  deviceSnapshot: readModel.deviceSnapshot,
  slaSnapshot: readModel.slaSnapshot,
  firstResponseAt: readModel.firstResponseAt,
  onsiteAt: readModel.onsiteAt,
  workaroundAt: readModel.workaroundAt,
  resolvedAt: readModel.resolvedAt,
  closedAt: readModel.closedAt,
  version: readModel.version,
});

export const mapReadModelToQueueItem = (readModel: ITicketReadModel): ITicketQueueItem => ({
  ...mapReadModelToTicket(readModel),
  slaState: readModel.slaSnapshot?.state as SlaState | undefined,
  slaElapsedPercent: undefined,
});

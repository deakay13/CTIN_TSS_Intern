import type {
  ITicketActivityWriteResult,
  ITicketQueryInput,
  ITicketQueryPage,
  ITicketReadModel,
  TicketActivityPersistenceState,
} from "./ITicketContracts";
import type { ITicketActivityRecord } from "./ITicketDependencyGateways";

/**
 * TKT-owned persistence boundary for command and query use cases.
 *
 * It intentionally describes ticket-side persistence only. Implementations are
 * composed at the runtime boundary; UI and workflow services depend on this
 * contract rather than on a SharePoint repository.
 */
export interface ITicketCommandStore {
  getById(id: number): Promise<ITicketReadModel | undefined>;
  create(ticket: ITicketReadModel): Promise<ITicketReadModel>;
  update(id: number, changes: Partial<ITicketReadModel>, expectedVersion?: string): Promise<ITicketReadModel>;
  exists?(ticketNumber: string): Promise<boolean>;
  list?(input?: ITicketQueryInput): Promise<readonly ITicketReadModel[]>;
  listPage?(input?: ITicketQueryInput): Promise<ITicketQueryPage>;
  assignPrimaryAssignee?(ticketId: number, participantLogin: string): Promise<void>;
  addParticipant?(ticketId: number, participantLogin: string, role: "Assignee" | "Collaborator" | "Approver"): Promise<void>;
  synchronizeAssignmentParticipants?(ticketId: number, primaryAssigneeLogin: string, collaboratorLogins: readonly string[]): Promise<void>;
  appendActivity?(activity: {
    ticketId: number; type: string; actorId: string; occurredAt: Date;
    content?: string; durationMinutes?: number; previousValueJson?: string; newValueJson?: string;
    linksJson?: string; idempotencyKey?: string; persistenceState?: TicketActivityPersistenceState;
  }): Promise<ITicketActivityWriteResult>;
  updateActivityPersistenceState?(activityId: number, state: TicketActivityPersistenceState, expectedVersion?: string): Promise<void>;
  getActivity?(ticketId: number, activityId: number): Promise<ITicketActivityRecord | undefined>;
  listActivities?(ticketId: number): Promise<readonly ITicketActivityRecord[]>;
  listPendingActivities?(ticketId: number): Promise<readonly ITicketActivityRecord[]>;
}

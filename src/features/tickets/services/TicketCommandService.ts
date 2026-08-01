import type {
  ITicketAccessGateway,
  ITicketMasterDataGateway,
  ITicketNotificationGateway,
  ITicketSlaGateway,
} from "../contracts/ITicketDependencyGateways";
import type {
  IChangeTicketStatusCommand,
  IAssignTicketCommand,
  IApprovalCommand,
  ITicketActionCommand,
  ICreateTicketCommand,
  IMilestoneCommand,
  IResolveTicketCommand,
  IWorklogCommand,
  ITicketCommandResult,
  ITicketCommandService,
  ITicketReadModel,
} from "../contracts/ITicketContracts";
import { evaluateTktTransition } from "./policies/TicketTransitionPolicy";

export interface ITicketCommandStore {
  getById(id: number): Promise<ITicketReadModel | undefined>;
  create(ticket: ITicketReadModel): Promise<ITicketReadModel>;
  update(id: number, changes: Partial<ITicketReadModel>, expectedVersion?: string): Promise<ITicketReadModel>;
  list?(): Promise<readonly ITicketReadModel[]>;
  appendActivity?(activity: { ticketId: number; type: string; actorId: string; occurredAt: Date; content?: string; durationMinutes?: number }): Promise<void>;
}

export class TicketCommandService implements ITicketCommandService {
  public constructor(
    private readonly store: ITicketCommandStore,
    private readonly access: ITicketAccessGateway,
    private readonly masterData: ITicketMasterDataGateway,
    private readonly sla: ITicketSlaGateway,
    private readonly notifications: ITicketNotificationGateway,
    private readonly now: () => Date = () => new Date(),
  ) {}

  private readonly idempotentCreates = new Map<string, ITicketReadModel>();

  public async create(command: ICreateTicketCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    if (command.idempotencyKey) {
      const existing = this.idempotentCreates.get(command.idempotencyKey);
      if (existing) return { ok: true, value: existing, code: "DuplicateRequest" };
    }
    if (!command.subject.trim() || !command.description.trim()) return this.failure("ValidationFailed", "Subject and description are required.");
    if (!(await this.access.canCreate(command.actor))) return this.failure("Forbidden", "Actor cannot create a ticket.");
    const snapshot = await this.masterData.validateAndSnapshot(command);
    const createdAt = command.occurredAt || this.now();
    const ticket: ITicketReadModel = {
      id: 0,
      ticketCode: `TKT-${createdAt.getTime()}`,
      subject: command.subject.trim(),
      description: command.description.trim(),
      source: command.source,
      status: "New",
      requesterId: command.requesterId,
      customerId: snapshot.customerId,
      projectId: snapshot.projectId,
      deviceId: snapshot.deviceId,
      severityId: command.severityId,
      createdAt,
      version: "1",
    };
    const created = await this.store.create(ticket);
    if (command.idempotencyKey) this.idempotentCreates.set(command.idempotencyKey, created);
    await this.sla.start(created);
    await this.notifications.notify({ ticketId: created.id, type: "Created", actorId: command.actor.userId });
    return { ok: true, value: created };
  }

  public async changeStatus(command: IChangeTicketStatusCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    if (!(await this.access.canUpdate(command.actor, current))) return this.failure("Forbidden", "Actor cannot update this ticket.");
    const decision = evaluateTktTransition({ current: current.status, target: command.status, waitingReason: command.waitingReason });
    if (!decision.allowed) return this.failure("TransitionConflict", decision.reason || "Transition is not allowed.");
    if (command.expectedVersion && command.expectedVersion !== current.version) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    const updated = await this.store.update(command.ticketId, { status: command.status, waitingReason: command.waitingReason, version: String(Number(current.version || "0") + 1) }, command.expectedVersion);
    if (command.status === "Waiting" && command.waitingReason) await this.sla.pause(updated.id, command.waitingReason, command.occurredAt);
    if (current.status === "Waiting" && command.status === "InProgress") await this.sla.resume(updated.id, command.occurredAt);
    await this.notifications.notify({ ticketId: updated.id, type: "StatusChanged", actorId: command.actor.userId });
    return { ok: true, value: updated };
  }

  public async assign(command: IAssignTicketCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    if (!(await this.access.canUpdate(command.actor, current))) return this.failure("Forbidden", "Actor cannot assign this ticket.");
    if (!command.teamId || !command.assigneeId.trim()) return this.failure("ValidationFailed", "Team and assignee are required.");
    if (!this.isVersionValid(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    const updated = await this.store.update(command.ticketId, { status: "Assigned", version: this.nextVersion(current) });
    await this.notifications.notify({ ticketId: updated.id, type: "Assigned", actorId: command.actor.userId });
    return { ok: true, value: updated };
  }

  public async resolve(command: IResolveTicketCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    if (!(await this.access.canUpdate(command.actor, current))) return this.failure("Forbidden", "Actor cannot resolve this ticket.");
    const decision = evaluateTktTransition({ current: current.status, target: "Resolved", hasResolutionSummary: !!command.resolutionSummary.trim() });
    if (!decision.allowed) return this.failure("TransitionConflict", decision.reason || "Resolution is not allowed.");
    if (!this.isVersionValid(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    const updated = await this.store.update(command.ticketId, { status: "Resolved", version: this.nextVersion(current) });
    await this.sla.signalMilestone(updated.id, "Resolved", command.occurredAt);
    await this.notifications.notify({ ticketId: updated.id, type: "Resolved", actorId: command.actor.userId });
    return { ok: true, value: updated };
  }

  public async approveResolution(command: IApprovalCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    return this.completeApproval(command, true);
  }

  public async rejectResolution(command: IApprovalCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    if (!command.reason || !command.reason.trim()) return this.failure("ValidationFailed", "Rejection reason is required.");
    return this.completeApproval(command, false);
  }

  public async close(command: IApprovalCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    if (current.status !== "Resolved" && current.status !== "PendingApproval") return this.failure("TransitionConflict", "Only resolved tickets can be closed.");
    if (!(await this.access.canUpdate(command.actor, current))) return this.failure("Forbidden", "Actor cannot close this ticket.");
    if (!this.isVersionValid(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    const updated = await this.store.update(command.ticketId, { status: "Closed", version: this.nextVersion(current) });
    await this.sla.signalMilestone(updated.id, "Closed", command.occurredAt);
    await this.notifications.notify({ ticketId: updated.id, type: "Closed", actorId: command.actor.userId });
    return { ok: true, value: updated };
  }

  public async recordWorklog(command: IWorklogCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    if (!command.content.trim() || command.durationMinutes < 0) return this.failure("ValidationFailed", "Worklog content and duration are required.");
    if (!(await this.access.canUpdate(command.actor, current))) return this.failure("Forbidden", "Actor cannot add worklog.");
    if (this.store.appendActivity) await this.store.appendActivity({ ticketId: current.id, type: "Worklog", actorId: command.actor.userId, occurredAt: command.occurredAt, content: command.content.trim(), durationMinutes: command.durationMinutes });
    await this.notifications.notify({ ticketId: current.id, type: "Worklog", actorId: command.actor.userId });
    return { ok: true, value: current };
  }

  public async recordMilestone(command: IMilestoneCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    if (!(await this.access.canUpdate(command.actor, current))) return this.failure("Forbidden", "Actor cannot record milestone.");
    await this.sla.signalMilestone(current.id, command.milestone, command.occurredAt);
    return { ok: true, value: current };
  }

  public async reopen(command: ITicketActionCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    return this.action(command, "InProgress", "Reopened");
  }

  public async escalate(command: ITicketActionCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    if (!command.reason || !command.reason.trim()) return this.failure("ValidationFailed", "Escalation reason is required.");
    return this.action(command, undefined, "Escalated");
  }

  public async cancel(command: ITicketActionCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    if (!command.reason || !command.reason.trim()) return this.failure("ValidationFailed", "Cancellation reason is required.");
    return this.action(command, "Cancelled", "Cancelled");
  }

  private async action(command: ITicketActionCommand, status: "InProgress" | "Cancelled" | undefined, eventType: string): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    if (!(await this.access.canUpdate(command.actor, current))) return this.failure("Forbidden", "Actor cannot update this ticket.");
    if (!this.isVersionValid(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    const updated = status ? await this.store.update(command.ticketId, { status, version: this.nextVersion(current) }) : current;
    await this.notifications.notify({ ticketId: updated.id, type: eventType, actorId: command.actor.userId });
    return { ok: true, value: updated };
  }

  private async completeApproval(command: IApprovalCommand, approved: boolean): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    if (current.status !== "PendingApproval") return this.failure("TransitionConflict", "Ticket is not pending approval.");
    if (!(await this.access.canUpdate(command.actor, current))) return this.failure("Forbidden", "Actor cannot approve this ticket.");
    if (!this.isVersionValid(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    const updated = await this.store.update(command.ticketId, { status: approved ? "Closed" : "InProgress", version: this.nextVersion(current) });
    await this.notifications.notify({ ticketId: updated.id, type: approved ? "Approved" : "Rejected", actorId: command.actor.userId });
    return { ok: true, value: updated };
  }

  private isVersionValid(current: ITicketReadModel, expected?: string): boolean {
    return !expected || expected === current.version;
  }

  private nextVersion(current: ITicketReadModel): string {
    return String(Number(current.version || "0") + 1);
  }

  private failure<T>(code: NonNullable<ITicketCommandResult<T>["code"]>, message: string): ITicketCommandResult<T> {
    return { ok: false, code, message };
  }
}

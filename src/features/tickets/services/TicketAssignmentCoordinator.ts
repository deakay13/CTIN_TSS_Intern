import type { ITicketAssignmentEligibilityGateway, ITicketAccessGateway } from "../contracts/ITicketDependencyGateways";
import type { IAssignTicketCommand, ITicketActivityWriteResult, ITicketCommandResult, ITicketReadModel, TicketActivityPersistenceState } from "../contracts/ITicketContracts";
import type { ITicketCommandStore } from "../contracts/ITicketCommandStore";
import { ticketDiagnosticWarn } from "./ticketDiagnostics";
import { TicketPostCommitEffects } from "./TicketPostCommitEffects";

export interface ITicketAssignmentActivityWriter {
  (ticketId: number, type: string, command: IAssignTicketCommand, previous?: ITicketReadModel | string, next?: ITicketReadModel | string, content?: string, durationMinutes?: number, linksJson?: string, idempotencyKey?: string, persistenceState?: TicketActivityPersistenceState): Promise<ITicketActivityWriteResult>;
}

/** Owns the multi-list assignment transaction and its participant reconciliation. */
export class TicketAssignmentCoordinator {
  public constructor(
    private readonly store: ITicketCommandStore,
    private readonly access: ITicketAccessGateway,
    private readonly eligibility: ITicketAssignmentEligibilityGateway | undefined,
    private readonly effects: TicketPostCommitEffects,
    private readonly appendActivity: ITicketAssignmentActivityWriter,
    private readonly nextVersion: (ticket: ITicketReadModel) => string,
  ) {}

  public async assign(command: IAssignTicketCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    const assignmentAction = current.primaryAssigneeId ? "ticket.reassign" : "ticket.assign";
    if (!this.access.canPerform || !await this.access.canPerform(command.actor, current, assignmentAction)) {
      return this.failure("Forbidden", "Actor cannot assign this ticket.");
    }
    if (current.status !== "Triage" && current.status !== "Assigned") {
      return this.failure("TransitionConflict", "Only Triage or Assigned tickets can be assigned.");
    }
    if (!command.teamId || !command.assigneeId.trim()) return this.failure("ValidationFailed", "Team and assignee are required.");
    if (command.routingDomainKey !== undefined && !command.routingDomainKey.trim()) {
      return this.failure("ValidationFailed", "Lĩnh vực là bắt buộc khi phân bổ nhân sự.");
    }
    if (!command.expectedVersion || command.expectedVersion !== current.version) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    if (!this.eligibility) return this.failure("NotConfigured", "Ticket assignment eligibility is not configured.");
    try {
      const decision = await this.eligibility.validate({
        teamId: command.teamId,
        assigneeId: command.assigneeId,
        collaboratorIds: command.collaboratorIds || [],
        routingRegion: command.routingRegion !== undefined ? command.routingRegion : current.regionKey,
        routingProjectKey: command.routingProjectKey !== undefined ? command.routingProjectKey : (current.projectSnapshot?.code || String(current.projectId)),
        routingDomainKey: command.routingDomainKey !== undefined ? command.routingDomainKey : current.domainKey,
        routingSpecializationKey: command.routingSpecializationKey !== undefined ? command.routingSpecializationKey : current.specializationKey,
        routingTechnologyKey: command.routingTechnologyKey !== undefined ? command.routingTechnologyKey : undefined,
      });
      if (!decision.allowed) return this.failure("ValidationFailed", decision.reason || "Ticket assignment is not eligible.");
    } catch (error) {
      return this.failure("DependencyUnavailable", error instanceof Error ? error.message : "Ticket assignment eligibility validation failed.");
    }
    const assigneeId = command.assigneeId.trim();
    const collaborators = Array.from(new Set((command.collaboratorIds || []).map((value) => value.trim()).filter((value) => value && value.toLowerCase() !== assigneeId.toLowerCase())));
    const pending = await this.appendActivity(
      current.id, "Assign", command, current,
      JSON.stringify({ teamId: command.teamId, primaryAssigneeId: assigneeId, collaboratorIds: collaborators }),
      command.reason, undefined, undefined, `assignment:${current.id}:${command.correlationId}`, "Pending",
    );
    let updated: ITicketReadModel;
    try {
      updated = await this.store.update(command.ticketId, {
        status: "Assigned", assignedTeamId: command.teamId, primaryAssigneeId: assigneeId, version: this.nextVersion(current),
      }, command.expectedVersion);
    } catch (error) {
      await this.store.updateActivityPersistenceState?.(pending.id, "Completed", pending.version);
      if (error instanceof Error && error.message.includes("ConcurrencyConflict")) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
      throw error;
    }
    try {
      if (this.store.synchronizeAssignmentParticipants) {
        await this.store.synchronizeAssignmentParticipants(updated.id, assigneeId, collaborators);
      } else {
        if (this.store.assignPrimaryAssignee) await this.store.assignPrimaryAssignee(updated.id, assigneeId);
        if (this.store.addParticipant) for (const collaborator of collaborators) await this.store.addParticipant(updated.id, collaborator, "Collaborator");
      }
      await this.store.updateActivityPersistenceState?.(pending.id, "Completed", pending.version);
    } catch (error) {

      const detail = error instanceof Error ? error.message : String(error);
      ticketDiagnosticWarn("[TKT_ASSIGNMENT_PARTICIPANT_SYNC_FAILED]", JSON.stringify({
        ticketId: updated.id,
        correlationId: command.correlationId,
        detail: detail.slice(0, 1000),
      }));
      return { ok: true, value: updated, code: "CompletedWithWarnings", warning: `Ticket ${updated.ticketCode} đã được phân công nhưng đồng bộ người tham gia đang chờ xử lý (${command.correlationId}).` };
    }
    try {
      await this.effects.notify(updated.id, "Assigned", command.actor.userId);
      return { ok: true, value: updated };
    } catch (_error) {
      ticketDiagnosticWarn("[TKT_ASSIGNMENT_NOTIFICATION_FAILED]", JSON.stringify({ ticketId: updated.id, correlationId: command.correlationId }));
      return { ok: true, value: updated, code: "CompletedWithWarnings", warning: `Ticket ${updated.ticketCode} đã được phân công nhưng chưa gửi được thông báo (${command.correlationId}).` };
    }
  }

  private failure<T>(code: NonNullable<ITicketCommandResult<T>["code"]>, message: string): ITicketCommandResult<T> {
    return { ok: false, code, message };
  }
}

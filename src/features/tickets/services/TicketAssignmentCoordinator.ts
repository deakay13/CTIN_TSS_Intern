import type { ITicketAssignmentEligibilityGateway, ITicketAccessGateway } from "../contracts/ITicketDependencyGateways";
import type { IAssignTicketCommand, ITicketActivityWriteResult, ITicketCommandResult, ITicketReadModel, TicketActivityPersistenceState } from "../contracts/ITicketContracts";
import type { ITicketCommandStore } from "../contracts/ITicketCommandStore";
import { ticketDiagnosticWarn } from "./ticketDiagnostics";
import { TicketPostCommitEffects } from "./TicketPostCommitEffects";
import { TicketSlaTransitionCoordinator, parsePayload, reviveChanges, ticketAlreadyHasChanges } from "./TicketSlaTransitionCoordinator";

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
    private readonly transitions?: TicketSlaTransitionCoordinator,
  ) {}

  public async assign(command: IAssignTicketCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    // The Ticket row and its pending activities live in separate lists and
    // don't depend on each other, so fetch them concurrently.
    const [current, pendingRaw] = await Promise.all([
      this.store.getById(command.ticketId),
      this.store.listPendingActivities
        ? this.store.listPendingActivities(command.ticketId)
        : this.store.listActivities?.(command.ticketId),
    ]);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    const pending = this.store.listPendingActivities
      ? (pendingRaw || [])
      : (pendingRaw || []).filter((activity) => activity.persistenceState === "Pending");
    const assignmentJournals = pending.filter((activity) => activity.type === "Assign");
    const previous = assignmentJournals[0] && parsePayload(assignmentJournals[0].newValueJson);
    const assignmentAction = previous?.assignment ? previous.actionCode : current.primaryAssigneeId ? "ticket.reassign" : "ticket.assign";
    if (!this.access.canPerform || !await this.access.canPerform(command.actor, current, assignmentAction)) {
      return this.failure("Forbidden", "Actor cannot assign this ticket.");
    }
    if (current.status !== "Triage" && current.status !== "Assigned" && current.status !== "InProgress") {
      return this.failure("TransitionConflict", "Only Triage, Assigned or InProgress tickets can be assigned.");
    }
    if (!command.teamId || !command.assigneeId.trim()) return this.failure("ValidationFailed", "Team and assignee are required.");
    if (Number.isNaN(command.occurredAt.getTime()) || command.occurredAt < current.createdAt) {
      return this.failure("ValidationFailed", "Thời điểm phân bổ không hợp lệ.");
    }
    if (command.routingDomainKey !== undefined && !command.routingDomainKey.trim()) {
      return this.failure("ValidationFailed", "Lĩnh vực là bắt buộc khi phân bổ nhân sự.");
    }
    if (!command.expectedVersion || command.expectedVersion !== current.version) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    if (!this.eligibility) return this.failure("NotConfigured", "Ticket assignment eligibility is not configured.");
    let resolvedAssigneeRegion = command.assigneeRegion?.trim() || current.region;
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
      resolvedAssigneeRegion = decision.assigneeRegion?.trim() || resolvedAssigneeRegion;
    } catch (error) {
      return this.failure("DependencyUnavailable", error instanceof Error ? error.message : "Ticket assignment eligibility validation failed.");
    }
    const assigneeId = command.assigneeId.trim().toLowerCase();
    const collaborators = Array.from(new Set((command.collaboratorIds || []).map((value) => value.trim().toLowerCase()).filter((value) => value && value !== assigneeId))).sort();
    if (!this.transitions) {
      return this.assignLegacy({ ...command, assigneeRegion: resolvedAssigneeRegion }, current, assigneeId, collaborators);
    }
    if (!this.store.synchronizeAssignmentParticipants || !this.store.updateActivityPersistenceState ||
      (!this.store.listPendingActivities && !this.store.listActivities)) {
      return this.failure("NotConfigured", "Assignment reconciliation is not configured.");
    }
    if (assignmentJournals.length > 1) return this.failure("RetryRequired", "Có nhiều thao tác phân bổ đang chờ đối soát.");
    if (assignmentJournals.length && !previous?.assignment) {
      return this.failure("RetryRequired", "Phân bổ cũ chưa đồng bộ người tham gia; cần đối soát trước khi phân bổ tiếp.");
    }
    if (pending.some((activity) => activity.type === "Status" || activity.type === "Approval")) {
      return this.failure("RetryRequired", "Ticket còn thao tác SLA đang chờ đồng bộ.");
    }
    if (previous) {
      const normalize = (values: readonly string[]): string => values.map((value) => value.toLowerCase()).sort().join(";");
      if (previous.changes.assignedTeamId !== command.teamId || previous.assignment!.primaryAssigneeId.toLowerCase() !== assigneeId.toLowerCase() ||
        normalize(previous.assignment!.collaboratorIds) !== normalize(collaborators)) {
        return this.failure("RetryRequired", "Hãy hoàn tất phân bổ đang chờ với cùng nhóm và nhân sự trước khi thay đổi lựa chọn.");
      }
      if (previous.expectedVersion !== current.version && !ticketAlreadyHasChanges(current, reviveChanges(previous.changes))) {
        return this.failure("ConcurrencyConflict", "Ticket đã thay đổi trong khi phân bổ đang chờ; cần đối soát dữ liệu.");
      }
      if (!await this.access.canPerform(command.actor, current, previous.actionCode)) return this.failure("Forbidden", "Actor cannot reconcile this assignment.");
    }
    const start = current.status !== "InProgress" && !current.firstResponseAt;
    const isReassignment = current.status === "InProgress" && Boolean(current.primaryAssigneeId);
    const assignmentContent = previous?.content || (command.reason
      ? `${isReassignment ? "Cập nhật phân bổ" : "Phân công và thực hiện"}: ${command.reason}`
      : (isReassignment ? "Cập nhật phân bổ nhân sự." : "Phân công và thực hiện phiếu yêu cầu."));
    const result = await this.transitions.execute({
      ticket: current,
      command: previous ? { ...command, occurredAt: new Date(previous.occurredAt) } : command,
      operationType: "AssignAndStart",
      activityType: "Assign",
      actionCode: previous?.actionCode || assignmentAction,
      targetStatus: "InProgress",
      changes: previous ? reviveChanges(previous.changes) : {
        status: "InProgress", assignedTeamId: command.teamId, primaryAssigneeId: assigneeId,
        region: resolvedAssigneeRegion,
        ...(start ? { firstResponseAt: command.occurredAt } : {}), version: this.nextVersion(current),
      },
      assignment: previous?.assignment || {
        primaryAssigneeId: assigneeId,
        collaboratorIds: collaborators,
        routingContext: {
          domainKey: command.routingDomainKey,
          specializationKey: command.routingSpecializationKey,
          technologyKey: command.routingTechnologyKey,
        },
      },
      content: assignmentContent,
      slaStep: previous ? previous.slaStep : start ? { kind: "milestone", milestone: "FirstResponse" } : undefined,
      operationKeyOverride: previous?.slaEventKey || `assignment:${current.id}:${current.version}`,
    });
    if (!result.ok || !result.value) return result;
    const updated = result.value;
    try {
      await this.effects.notify(updated.id, "Assigned", command.actor.userId);
      return { ok: true, value: updated };
    } catch (_error) {
      ticketDiagnosticWarn("[TKT_ASSIGNMENT_NOTIFICATION_FAILED]", JSON.stringify({ ticketId: updated.id, correlationId: command.correlationId }));
      return { ok: true, value: updated, code: "CompletedWithWarnings", warning: `Ticket ${updated.ticketCode} ${isReassignment ? "đã cập nhật phân bổ" : "đã được phân công và thực hiện"} nhưng chưa gửi được thông báo (${command.correlationId}).` };
    }
  }

  /**
   * Keeps the coordinator usable for callers that provide only the original
   * assignment dependencies. The command service always injects the SLA
   * transition coordinator, so production assignment uses AssignAndStart;
   * this path is limited to legacy/test integrations that have not opted in.
   */
  private async assignLegacy(
    command: IAssignTicketCommand,
    current: ITicketReadModel,
    assigneeId: string,
    collaborators: readonly string[],
  ): Promise<ITicketCommandResult<ITicketReadModel>> {
    const pending = await this.appendActivity(
      current.id,
      "Assign",
      command,
      current,
      JSON.stringify({
        teamId: command.teamId,
        primaryAssigneeId: assigneeId,
        collaboratorIds: collaborators,
        routingContext: {
          domainKey: command.routingDomainKey,
          specializationKey: command.routingSpecializationKey,
          technologyKey: command.routingTechnologyKey,
        },
      }),
      command.reason,
      undefined,
      undefined,
      `assignment:${current.id}:${command.correlationId}`,
      "Pending",
    );
    let updated: ITicketReadModel;
    try {
      updated = await this.store.update(command.ticketId, {
        status: "Assigned",
        assignedTeamId: command.teamId,
        primaryAssigneeId: assigneeId,
        region: command.assigneeRegion?.trim() || current.region,
        version: this.nextVersion(current),
      }, command.expectedVersion);
    } catch (error) {
      await this.store.updateActivityPersistenceState?.(pending.id, "Completed", pending.version);
      if (error instanceof Error && error.message.includes("ConcurrencyConflict")) {
        return this.failure("ConcurrencyConflict", "Ticket version has changed.");
      }
      throw error;
    }
    try {
      if (this.store.synchronizeAssignmentParticipants) {
        await this.store.synchronizeAssignmentParticipants(updated.id, assigneeId, collaborators);
      } else {
        if (this.store.assignPrimaryAssignee) await this.store.assignPrimaryAssignee(updated.id, assigneeId);
        if (this.store.addParticipant) {
          for (const collaborator of collaborators) await this.store.addParticipant(updated.id, collaborator, "Collaborator");
        }
      }
      await this.store.updateActivityPersistenceState?.(pending.id, "Completed", pending.version);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      ticketDiagnosticWarn("[TKT_ASSIGNMENT_PARTICIPANT_SYNC_FAILED]", JSON.stringify({
        ticketId: updated.id,
        correlationId: command.correlationId,
        detail: detail.slice(0, 1000),
      }));
      return {
        ok: true,
        value: updated,
        code: "CompletedWithWarnings",
        warning: `Ticket ${updated.ticketCode} đã được phân công nhưng đồng bộ người tham gia đang chờ xử lý (${command.correlationId}).`,
      };
    }
    try {
      await this.effects.notify(updated.id, "Assigned", command.actor.userId);
      return { ok: true, value: updated };
    } catch (_error) {
      ticketDiagnosticWarn("[TKT_ASSIGNMENT_NOTIFICATION_FAILED]", JSON.stringify({ ticketId: updated.id, correlationId: command.correlationId }));
      return {
        ok: true,
        value: updated,
        code: "CompletedWithWarnings",
        warning: `Ticket ${updated.ticketCode} đã được phân công nhưng chưa gửi được thông báo (${command.correlationId}).`,
      };
    }
  }

  private failure<T>(code: NonNullable<ITicketCommandResult<T>["code"]>, message: string): ITicketCommandResult<T> {
    return { ok: false, code, message };
  }
}

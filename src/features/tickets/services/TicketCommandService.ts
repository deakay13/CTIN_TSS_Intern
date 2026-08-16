import type {
  ITicketAccessGateway,
  ITicketActivityAttachmentGateway,
  ITicketActivityRecord,
  ITicketMasterDataGateway,
  ITicketNotificationGateway,
  ITicketRoutingGateway,
  ITicketSlaGateway,
  ITicketAssignmentEligibilityGateway,
} from "../contracts/ITicketDependencyGateways";
import type {
  IChangeTicketStatusCommand,
  IAssignTicketCommand,
  IApprovalCommand,
  ITicketActionCommand,
  ICreateTicketCommand,
  ITriageTicketCommand,
  IMilestoneCommand,
  IResolveTicketCommand,
  IUpdateTicketResolutionContentCommand,
  ITicketResolutionContent,
  ITicketCommandMeta,
  ICorrectWorklogCommand,
  IWorklogCommand,
  IRetryWorklogAttachmentsCommand,
  IWorklogAttachmentInput,
  IWorklogLink,
  ITicketActivityWriteResult,
  TicketActivityPersistenceState,
  ITicketCommandResult,
  ITicketCommandService,
  ITicketReadModel,
  ITicketSlaSnapshot,
} from "../contracts/ITicketContracts";
import { evaluateTktTransition } from "./policies/TicketTransitionPolicy";
import type { ITicketWorkflowFormGateway, IIntakeTicketSourceGateway, ITicketDynamicFormContext, TicketDynamicFormAction } from "../contracts/ITicketDependencyGateways";
import TicketNumberService from "./TicketNumberService";
import { TKT_CHANNELS } from "../contracts/ITicketContracts";
import { TICKET_PERMISSION_ACTION_CODES, type ITicketAuthorizationResource, type TicketPermissionActionCode } from "../contracts/TicketAuthorization";
import { getTicketEmailTemplateType, type TicketNotificationEventType } from "./policies/ticketEmailTemplatePolicy";
import { ticketDiagnosticWarn } from "./ticketDiagnostics";

export interface ITicketCommandStore {
  getById(id: number): Promise<ITicketReadModel | undefined>;
  create(ticket: ITicketReadModel): Promise<ITicketReadModel>;
  update(id: number, changes: Partial<ITicketReadModel>, expectedVersion?: string): Promise<ITicketReadModel>;
  exists?(ticketNumber: string): Promise<boolean>;
  list?(input?: import("../contracts/ITicketContracts").ITicketQueryInput): Promise<readonly ITicketReadModel[]>;
  listPage?(input?: import("../contracts/ITicketContracts").ITicketQueryInput): Promise<import("../contracts/ITicketContracts").ITicketQueryPage>;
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
}

export class TicketCommandService implements ITicketCommandService {
  public constructor(
    private readonly store: ITicketCommandStore,
    private readonly access: ITicketAccessGateway,
    private readonly masterData: ITicketMasterDataGateway,
    private readonly sla: ITicketSlaGateway,
    private readonly notifications: ITicketNotificationGateway,
    routingOrNow?: ITicketRoutingGateway | (() => Date),
    now: () => Date = () => new Date(),
    private readonly closureForm?: ITicketWorkflowFormGateway,
    private readonly intake?: IIntakeTicketSourceGateway,
    private readonly numberService?: TicketNumberService,
    private readonly activityAttachments?: ITicketActivityAttachmentGateway,
    private readonly assignmentEligibility?: ITicketAssignmentEligibilityGateway,
  ) {
    this.routing = typeof routingOrNow === "function" ? undefined : routingOrNow;
    this.now = typeof routingOrNow === "function" ? routingOrNow : now;
  }

  private readonly routing?: ITicketRoutingGateway;
  private readonly now: () => Date;

  private readonly idempotentCreates = new Map<string, ITicketCommandResult<ITicketReadModel>>();
  private readonly inFlightCreates = new Map<string, Promise<ITicketCommandResult<ITicketReadModel>>>();

  public async create(command: ICreateTicketCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    if (!command.idempotencyKey) return this.createInternal(command);

    const existing = this.idempotentCreates.get(command.idempotencyKey);
    if (existing) return { ...existing, code: "DuplicateRequest" };

    const pending = this.inFlightCreates.get(command.idempotencyKey);
    if (pending) return pending;

    let operation: Promise<ITicketCommandResult<ITicketReadModel>>;
    operation = this.createInternal(command)
      .then((result) => {
        if (result.ok && result.value) this.idempotentCreates.set(command.idempotencyKey as string, result);
        return result;
      })
      .finally(() => {
        if (this.inFlightCreates.get(command.idempotencyKey as string) === operation) {
          this.inFlightCreates.delete(command.idempotencyKey as string);
        }
      });
    this.inFlightCreates.set(command.idempotencyKey, operation);
    return operation;
  }

  private async createInternal(command: ICreateTicketCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    const requesterEmail = command.requesterEmail?.trim().toLowerCase() || "";
    const requesterName = command.requesterName?.trim() || "";
    if (!command.subject.trim() || !command.description.trim() || !command.ticketType.trim() || !command.priority.trim()) return this.failure("ValidationFailed", "Subject, ticket type and priority are required.");
    if (!requesterEmail && !requesterName) return this.failure("RequesterRequired", "Requester email or requester name is required.");
    if (requesterEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(requesterEmail)) return this.failure("RequesterEmailInvalid", "Requester email is invalid.");
    if (command.source === "Email" && !requesterEmail) return this.failure("EmailChannelRequiresRequesterEmail", "Email channel requires requester email.");
    if (!TKT_CHANNELS.includes(command.source as (typeof TKT_CHANNELS)[number])) return this.failure("ValidationFailed", `Channel '${command.source}' is not configured for TKT.`);
    if (this.intake && !(await this.intake.isConfirmed(command.source))) return this.failure("ValidationFailed", "Intake source is not confirmed.");
    if (!(await this.isActionAllowed(command.actor, undefined, TICKET_PERMISSION_ACTION_CODES.create))) return this.failure("Forbidden", "Actor cannot create a ticket.");
    let snapshot;
    try {
      snapshot = await this.masterData.validateAndSnapshot(command);
    } catch (error) {
      return this.failure(this.classifyMasterDataError(error), error instanceof Error ? error.message : "Master data validation failed.");
    }
    const createResource: ITicketAuthorizationResource = {
      id: 0,
      customerId: snapshot.customerId,
      customerKey: snapshot.customerCode,
      projectKey: snapshot.projectCode,
      createdByEmail: command.actor.email.trim().toLowerCase(),
    };
    if (!(await this.isActionAllowed(command.actor, createResource, TICKET_PERMISSION_ACTION_CODES.create))) {
      return this.failure("Forbidden", "Actor cannot create a ticket in the selected data scope.");
    }
    const createdAt = command.occurredAt || this.now();

    const allocator = this.numberService || (this.store.exists
      ? new TicketNumberService({ exists: (ticketNumber) => this.store.exists!(ticketNumber) })
      : undefined);
    if (!allocator) return this.failure("NotConfigured", "Ticket number allocator is not configured.");
    let ticketCode: string;
    try {
      ticketCode = await allocator.allocate({
        prefix: "TSS",
        occurredAt: createdAt,
        initialSequence: 1,
      });
    } catch (error) {
      return this.failure("TicketCodeAllocationFailed", error instanceof Error ? error.message : "Unable to allocate a unique TicketCode.");
    }

    const draftTicket: ITicketReadModel = {
      id: 0,
      ticketCode,
      subject: command.subject.trim(),
      description: command.description.trim(),
      source: command.source,
      status: "New",
      approvalStatus: "NotRequired",
      requesterEmail: requesterEmail || undefined,
      requesterName: requesterName || undefined,
      createdByEmail: command.actor.email.trim().toLowerCase(),
      customerId: snapshot.customerId,
      projectId: snapshot.projectId,
      deviceId: snapshot.deviceId,
      severityId: command.severityId,
      priority: command.priority,
      ticketType: command.ticketType,
      serialNumber: command.serialNumber || snapshot.serialNumber,
      customerSnapshot: { id: snapshot.customerId, code: snapshot.customerCode, name: snapshot.customerName },
      projectSnapshot: { id: snapshot.projectId, code: snapshot.projectCode, name: snapshot.projectName },
      deviceSnapshot: snapshot.deviceId ? { id: snapshot.deviceId, code: snapshot.deviceCode, serialNumber: snapshot.serialNumber } : undefined,
      createdAt,
      version: "1",
    };

    const slaValidator = this.sla as ITicketSlaGateway & {
      validateConfiguration?(ticket: ITicketReadModel): Promise<ITicketSlaSnapshot>;
    };
    if (!slaValidator.validateConfiguration) {
      return this.failure("NotConfigured", "SLA configuration preflight is not configured for Ticket creation.");
    }

    let preparedSlaSnapshot: ITicketSlaSnapshot;
    try {
      preparedSlaSnapshot = await slaValidator.validateConfiguration(draftTicket);
    } catch (error) {
      return this.failure("SlaNotConfigured", error instanceof Error ? error.message : "Unable to resolve SLA configuration.");
    }
    if (preparedSlaSnapshot.state === "NotConfigured" || !preparedSlaSnapshot.policyCode) {
      return this.failure(
        "SlaNotConfigured",
        `No Published SLA Definition maps Project #${draftTicket.projectId} and Severity #${draftTicket.severityId}, including the Project default SLA.`,
      );
    }

    const ticket: ITicketReadModel = { ...draftTicket, slaSnapshot: preparedSlaSnapshot };
    const created = await this.store.create(ticket);
    if (!created.version) throw new Error(`Ticket #${created.id} was created without a SharePoint version/ETag.`);

    let finalTicket = created;
    const failedSideEffects: string[] = [];

    try {
      const slaSnapshotResult = await this.sla.start(created);
      if (!slaSnapshotResult) throw new Error(`Ticket #${created.id} did not receive a persisted SLA snapshot.`);
      finalTicket = { ...created, slaSnapshot: slaSnapshotResult };
    } catch (error) {
      let persistedSla: ITicketReadModel["slaSnapshot"];
      let verificationError: unknown;
      if (this.sla.get) {
        try {
          persistedSla = await this.sla.get(created.id);
        } catch (caught) {
          verificationError = caught;
        }
      }
      if (persistedSla) {
        finalTicket = { ...created, slaSnapshot: persistedSla };
        failedSideEffects.push("SLA đã tồn tại nhưng event START chưa được xác nhận");
      } else if (verificationError) {
        failedSideEffects.push("không thể xác nhận trạng thái SLA");
      } else {
        failedSideEffects.push("chưa khởi tạo SLA");
      }
      ticketDiagnosticWarn("[TKT_CREATE_SLA_FAILED]", {
        ticketId: created.id,
        ticketCode: created.ticketCode,
        phase: "sla.start",
        persistedSlaFound: Boolean(persistedSla),
        error,
        verificationError,
      });
    }

    try {
      await this.appendActivity(finalTicket.id, "Created", command, undefined, finalTicket);
    } catch (error) {
      failedSideEffects.push("nhật ký hoạt động");
      ticketDiagnosticWarn("[TKT_CREATE_ACTIVITY_FAILED]", { ticketId: created.id });
    }

    try {
      await this.notify(finalTicket.id, "Created", command.actor.userId);
    } catch (error) {
      failedSideEffects.push("notification");
      ticketDiagnosticWarn("[TKT_CREATE_NOTIFICATION_FAILED]", { ticketId: created.id });
    }

    if (failedSideEffects.length > 0) {
      const warning = `Ticket ${finalTicket.ticketCode} đã được tạo, nhưng chưa hoàn tất: ${failedSideEffects.join(", ")}. Không tạo lại Ticket; cần thực hiện hậu kiểm.`;
      return { ok: true, value: finalTicket, code: "CreatedWithWarnings", warning };
    }

    return { ok: true, value: finalTicket };
  }

  public async triage(command: ITriageTicketCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    if (!(await this.isActionAllowed(command.actor, current, "ticket.triage"))) return this.failure("Forbidden", "Actor cannot triage this ticket.");
    if (!this.isVersionValid(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    if (!Number.isInteger(command.severityId) || command.severityId <= 0) return this.failure("SeverityNotFound", "A valid active severity is required.");
    if (!command.ticketType.trim()) return this.failure("ValidationFailed", "Ticket type is required for triage.");
    const routingScopeType = command.routingScopeType || "Technology";
    const routingScopeValue = (command.routingScopeValue || command.technologyKey || "").trim();
    if (!routingScopeValue) return this.failure("ValidationFailed", "Routing scope is required for triage.");
    if (!this.routing) return this.failure("DependencyUnavailable", "Ticket routing is not configured.");
    try {
      const scopes = await this.routing.listActiveRoutingScopes();
      if (!scopes.some((scope) => scope.type === routingScopeType && scope.value.trim().toUpperCase() === routingScopeValue.toUpperCase())) {
        return this.failure("ValidationFailed", `Routing scope '${routingScopeType}: ${routingScopeValue}' is not active in TeamScopes.`);
      }
    } catch (error) {
      return this.failure("DependencyUnavailable", error instanceof Error ? error.message : "Routing scope catalog could not be loaded.");
    }
    try {
      await this.masterData.validateAndSnapshot({
        customerId: current.customerId,
        projectId: current.projectId,
        deviceId: current.deviceId,
        severityId: command.severityId,
        priority: command.priority || current.priority || "",
        ticketType: command.ticketType.trim(),
      });
    } catch (error) {
      return this.failure(this.classifyMasterDataError(error), error instanceof Error ? error.message : "Triage master data validation failed.");
    }

    const updated = await this.store.update(command.ticketId, {
      status: "Triage",
      severityId: command.severityId,
      ticketType: command.ticketType,
      technologyKey: routingScopeType === "Technology" ? routingScopeValue.toUpperCase() : current.technologyKey,
      priority: command.priority || current.priority,
      version: this.nextVersion(current),
    }, command.expectedVersion);

    await this.appendActivity(updated.id, "Triage", command, current, updated, `Triaged: Severity ${command.severityId}, Scope ${routingScopeType}: ${routingScopeValue}, Type ${command.ticketType}`);
    await this.notify(updated.id, "Triaged", command.actor.userId);

    return { ok: true, value: updated };
  }

  public async changeStatus(command: IChangeTicketStatusCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    if (!(await this.isActionAllowed(command.actor, current, "ticket.status.update"))) return this.failure("Forbidden", "Actor cannot update this ticket status.");
    if (command.status === "Resolved") {
      return this.failure("ValidationFailed", "Resolved status must be changed through the resolve command.");
    }
    if (command.status === "Cancelled") {
      return this.failure("ValidationFailed", "Cancelled status must be changed through the cancel command.");
    }
    if (command.status !== "InProgress" && command.status !== "Waiting") {
      return this.failure("ValidationFailed", `Status '${command.status}' is not supported by the status update command.`);
    }
    const decision = evaluateTktTransition({
      current: current.status,
      target: command.status,
      waitingReason: command.waitingReason,
      hasAssignedTeam: !!current.assignedTeamId,
      hasPrimaryAssignee: !!current.primaryAssigneeId,
      hasResolution: !!current.resolution,
    });
    if (!decision.allowed) return this.failure("TransitionConflict", decision.reason || "Transition is not allowed.");
    if (!this.isVersionValid(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    const updated = await this.store.update(command.ticketId, {
      status: command.status,
      waitingReason: command.status === "Waiting" ? command.waitingReason : undefined,
      firstResponseAt: command.status === "InProgress" && !current.firstResponseAt ? command.occurredAt : current.firstResponseAt,
      version: this.nextVersion(current),
    }, command.expectedVersion);
    if (command.status === "Waiting" && command.waitingReason) await this.sla.pause(updated.id, command.waitingReason, command.occurredAt);
    if (current.status === "Waiting" && command.status === "InProgress") await this.sla.resume(updated.id, command.occurredAt);
    if (command.status === "InProgress" && !current.firstResponseAt) await this.sla.signalMilestone(updated.id, "FirstResponse", command.occurredAt);
    await this.appendActivity(updated.id, "Status", command, current, updated, command.reason);
    await this.notify(updated.id, "StatusChanged", command.actor.userId);
    return { ok: true, value: updated };
  }

  public async assign(command: IAssignTicketCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    // A routed Team without a primary assignee is still the first assignment.
    const assignmentAction = current.primaryAssigneeId ? "ticket.reassign" : "ticket.assign";
    if (!(await this.isActionAllowed(command.actor, current, assignmentAction))) return this.failure("Forbidden", "Actor cannot assign this ticket.");
    if (!command.teamId || !command.assigneeId.trim()) return this.failure("ValidationFailed", "Team and assignee are required.");
    if (!this.isVersionValid(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    if (!this.assignmentEligibility) return this.failure("NotConfigured", "Ticket assignment eligibility is not configured.");
    try {
      const eligibility = await this.assignmentEligibility.validate({
        teamId: command.teamId,
        assigneeId: command.assigneeId,
        collaboratorIds: command.collaboratorIds || [],
      });
      if (!eligibility.allowed) {
        return this.failure("ValidationFailed", eligibility.reason || "Ticket assignment is not eligible.");
      }
    } catch (error) {
      return this.failure("DependencyUnavailable", error instanceof Error ? error.message : "Ticket assignment eligibility validation failed.");
    }
    const collaborators = Array.from(new Set((command.collaboratorIds || [])
      .map((value) => value.trim())
      .filter((value) => value && value.toLowerCase() !== command.assigneeId.trim().toLowerCase())));
    const pending = await this.appendActivity(
      current.id,
      "Assign",
      command,
      current,
      JSON.stringify({ teamId: command.teamId, primaryAssigneeId: command.assigneeId.trim(), collaboratorIds: collaborators }),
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
        primaryAssigneeId: command.assigneeId.trim(),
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
        await this.store.synchronizeAssignmentParticipants(updated.id, command.assigneeId.trim(), collaborators);
      } else {
        if (this.store.assignPrimaryAssignee) await this.store.assignPrimaryAssignee(updated.id, command.assigneeId.trim());
        if (this.store.addParticipant) for (const collaborator of collaborators) await this.store.addParticipant(updated.id, collaborator, "Collaborator");
      }
      await this.store.updateActivityPersistenceState?.(pending.id, "Completed", pending.version);
    } catch (_error) {
      return {
        ok: true,
        value: updated,
        code: "CompletedWithWarnings",
        warning: `Ticket ${updated.ticketCode} đã được phân công nhưng đồng bộ người tham gia đang chờ xử lý (${command.correlationId}).`,
      };
    }
    try {
      await this.notify(updated.id, "Assigned", command.actor.userId);
      return { ok: true, value: updated };
    } catch (_error) {
      ticketDiagnosticWarn("[TKT_ASSIGNMENT_NOTIFICATION_FAILED]", JSON.stringify({
        ticketId: updated.id, correlationId: command.correlationId,
      }));
      return {
        ok: true,
        value: updated,
        code: "CompletedWithWarnings",
        warning: `Ticket ${updated.ticketCode} đã được phân công nhưng chưa gửi được thông báo (${command.correlationId}).`,
      };
    }
  }

  public async resolve(command: IResolveTicketCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    if (!(await this.isActionAllowed(command.actor, current, "ticket.resolve"))) return this.failure("Forbidden", "Actor cannot resolve this ticket.");
    const content = this.mergeResolutionContent(current, command);
    const decision = evaluateTktTransition({ current: current.status, target: "Resolved", hasResolution: !!content.resolution });
    if (!decision.allowed) return this.failure("TransitionConflict", decision.reason || "Resolution is not allowed.");
    if (!this.isVersionValid(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    if (!Number.isInteger(command.closureFormResponseId) || command.closureFormResponseId <= 0) {
      return this.failure("ValidationFailed", "Closure form response is required before resolving the Ticket.");
    }
    if (!this.closureForm) {
      return this.failure("NotConfigured", "FRM closure form gateway is not configured.");
    }
    try {
      const context = this.dynamicFormContext(current, "Resolve");
      if (!context) return this.failure("ValidationFailed", "Ticket thiếu Customer hoặc Project snapshot để xác thực biểu mẫu.");
      const form = await this.closureForm.validate(command.ticketId, command.closureFormResponseId, context);
      if (!form.valid || form.responseId !== command.closureFormResponseId) return this.failure("ValidationFailed", "Closure form response is invalid.");
    } catch (error) {
      return this.failure("DependencyUnavailable", error instanceof Error ? error.message : "FRM response validation failed.");
    }
    const updated = await this.store.update(command.ticketId, {
      status: "Resolved",
      approvalStatus: "NotRequired",
      ...this.toPersistedResolutionChanges(content),
      closureFormResponseId: command.closureFormResponseId,
      resolvedAt: command.occurredAt,
      version: this.nextVersion(current),
    }, command.expectedVersion);
    return this.completeTransitionEffects(
      command,
      current,
      updated,
      "Resolve",
      "Resolved",
      content.resolution,
      "Resolved",
    );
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
    if (current.status !== "Resolved") return this.failure("TransitionConflict", "Only resolved tickets can be closed directly; pending approval must be approved first.");
    if (!(await this.isActionAllowed(command.actor, current, "ticket.close"))) return this.failure("Forbidden", "Actor cannot close this ticket.");
    if (!this.isVersionValid(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    const content = this.mergeResolutionContent(current, command);
    const decision = evaluateTktTransition({ current: current.status, target: "Closed", hasCompleteClosureContent: this.hasCompleteClosureContent(content) });
    if (!decision.allowed) return this.failure("TransitionConflict", decision.reason || "Closure is not allowed.");
    if (!Number.isInteger(command.formResponseId) || (command.formResponseId || 0) <= 0) {
      return this.failure("ValidationFailed", "Cần lưu biểu mẫu Close hợp lệ trước khi đóng Ticket.");
    }
    if (!this.closureForm) return this.failure("NotConfigured", "FRM workflow form gateway is not configured.");
    try {
      const context = this.dynamicFormContext(current, "Close");
      if (!context) return this.failure("ValidationFailed", "Ticket thiếu Customer hoặc Project snapshot để xác thực biểu mẫu.");
      const form = await this.closureForm.validate(current.id, command.formResponseId!, context);
      if (!form.valid || form.responseId !== command.formResponseId) return this.failure("ValidationFailed", "Biểu mẫu Close không hợp lệ.");
    } catch (error) {
      return this.failure("DependencyUnavailable", error instanceof Error ? error.message : "FRM response validation failed.");
    }
    const updated = await this.store.update(command.ticketId, {
      status: "Closed",
      approvalStatus: "NotRequired",
      ...this.toPersistedResolutionChanges(content),
      closureFormResponseId: command.formResponseId,
      closedAt: command.occurredAt,
      version: this.nextVersion(current),
    }, command.expectedVersion);
    return this.completeTransitionEffects(
      command,
      current,
      updated,
      "Close",
      "Closed",
      command.reason,
      "Closed",
    );
  }

  public async recordWorklog(command: IWorklogCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    if (!command.content.trim() || !Number.isFinite(command.durationMinutes) || command.durationMinutes < 0) return this.failure("ValidationFailed", "Worklog content and duration are required.");
    if (!(await this.isActionAllowed(command.actor, current, "ticket.worklog.add"))) return this.failure("Forbidden", "Actor cannot add worklog.");
    if (!this.isVersionValid(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket version has changed.");

    const normalizedLinks = this.normalizeWorklogLinks(command.links);
    const validAttachments = this.validWorklogAttachments(command.attachments);
    const invalidAttachmentCount = (command.attachments || []).length - validAttachments.length;
    const warnings: string[] = [];
    if (invalidAttachmentCount > 0) {
      warnings.push(`${invalidAttachmentCount} tệp đính kèm không hợp lệ đã được bỏ qua.`);
    }
    if ((command.links || []).length !== normalizedLinks.length) {
      warnings.push("Một hoặc nhiều liên kết không hợp lệ đã được bỏ qua.");
    }

    const activity = await this.appendActivity(
      current.id,
      "Worklog",
      command,
      undefined,
      undefined,
      command.content.trim(),
      command.durationMinutes,
      JSON.stringify(normalizedLinks),
      command.idempotencyKey || `worklog:${current.id}:${command.correlationId}`,
      validAttachments.length > 0 ? "Pending" : "Completed",
    );

    if (validAttachments.length > 0) {
      const uploadWarning = await this.completeActivityAttachments(activity, validAttachments);
      if (uploadWarning) warnings.push(uploadWarning);
    } else if (activity.persistenceState === "Pending") {
      try { await this.markActivityCompleted(activity.id, activity.version); } catch (error) {
        warnings.push("Worklog đã tồn tại nhưng chưa thể cập nhật trạng thái hoàn tất.");
        ticketDiagnosticWarn("[TKT_WORKLOG_PERSISTENCE_STATE_FAILED]", { activityId: activity.id });
      }
    }

    try {
      await this.notify(current.id, "Worklog", command.actor.userId);
    } catch (error) {
      warnings.push("Thông báo Worklog chưa được tạo.");
      ticketDiagnosticWarn("[TKT_WORKLOG_NOTIFICATION_FAILED]", {
        ticketId: current.id,
        correlationId: command.correlationId,
        error,
      });
    }

    return warnings.length > 0
      ? { ok: true, value: current, code: "CompletedWithWarnings", warning: warnings.join(" ") }
      : { ok: true, value: current };
  }

  public async correctWorklog(command: ICorrectWorklogCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    if (!command.content.trim() || !Number.isFinite(command.durationMinutes) || command.durationMinutes < 0 || !command.correctionReason.trim()) {
      return this.failure("ValidationFailed", "Nội dung, thời lượng và lý do correction là bắt buộc.");
    }
    if (!(await this.isActionAllowed(command.actor, current, TICKET_PERMISSION_ACTION_CODES.worklogCorrect))) {
      return this.failure("Forbidden", "Actor cannot correct a Worklog.");
    }
    const source = await this.getActivity(current.id, command.sourceActivityId);
    if (!source) return this.failure("NotFound", `Worklog #${command.sourceActivityId} was not found.`);
    if (source.type !== "Worklog" && source.type !== "WorklogCorrection") {
      return this.failure("ValidationFailed", "Only a Worklog activity can be corrected.");
    }
    const normalizedLinks = this.normalizeWorklogLinks(command.links);
    const validAttachments = this.validWorklogAttachments(command.attachments);
    const warnings: string[] = [];
    if ((command.attachments || []).length !== validAttachments.length) warnings.push("Một hoặc nhiều tệp đính kèm không hợp lệ đã được bỏ qua.");
    if ((command.links || []).length !== normalizedLinks.length) warnings.push("Một hoặc nhiều liên kết không hợp lệ đã được bỏ qua.");
    let sourceAttachments: readonly { fileName: string; length?: number }[] = [];
    if (this.activityAttachments && source.id) {
      try {
        sourceAttachments = (await this.activityAttachments.list(source.id)).map((attachment) => ({
          fileName: attachment.fileName,
          length: attachment.length,
        }));
      } catch (error) {
        warnings.push("Không thể đọc danh sách attachment cũ để đưa vào audit correction.");
        ticketDiagnosticWarn("[TKT_WORKLOG_CORRECTION_AUDIT_FAILED]", {
          activityId: source.id,
          error,
        });
      }
    }

    const correctionPayload = JSON.stringify({
      schemaVersion: 1,
      correctionOfActivityId: command.sourceActivityId,
      correctionReason: command.correctionReason.trim(),
      activityType: "WorklogCorrection",
      content: command.content.trim(),
      durationMinutes: command.durationMinutes,
      links: normalizedLinks,
      attachments: validAttachments.map((attachment) => ({
        fileName: attachment.name.trim(),
        length: attachment.size,
        contentType: attachment.contentType,
      })),
    });
    const activity = await this.appendActivity(
      current.id,
      "WorklogCorrection",
      command,
      JSON.stringify({
        activityId: source.id,
        type: source.type,
        content: source.content,
        durationMinutes: source.durationMinutes,
        links: source.links,
        attachments: sourceAttachments,
      }),
      correctionPayload,
      command.content.trim(),
      command.durationMinutes,
      JSON.stringify(normalizedLinks),
      command.idempotencyKey || `worklog-correction:${current.id}:${command.sourceActivityId}:${command.correlationId}`,
      validAttachments.length > 0 ? "Pending" : "Completed",
    );
    if (validAttachments.length > 0) {
      const uploadWarning = await this.completeActivityAttachments(activity, validAttachments);
      if (uploadWarning) warnings.push(uploadWarning);
    } else if (activity.persistenceState === "Pending") {
      try { await this.markActivityCompleted(activity.id, activity.version); } catch (error) {
        warnings.push("Correction đã tồn tại nhưng chưa thể cập nhật trạng thái hoàn tất.");
        ticketDiagnosticWarn("[TKT_CORRECTION_PERSISTENCE_STATE_FAILED]", { activityId: activity.id });
      }
    }
    return warnings.length > 0
      ? { ok: true, value: current, code: "CompletedWithWarnings", warning: warnings.join(" ") }
      : { ok: true, value: current };
  }

  public async retryWorklogAttachments(command: IRetryWorklogAttachmentsCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    if (!(await this.isActionAllowed(command.actor, current, TICKET_PERMISSION_ACTION_CODES.worklogAdd))) {
      return this.failure("Forbidden", "Actor cannot retry Worklog attachments.");
    }
    const activity = await this.getActivity(current.id, command.activityId);
    if (!activity) return this.failure("NotFound", `Worklog #${command.activityId} was not found.`);
    if (activity.type !== "Worklog" && activity.type !== "WorklogCorrection") {
      return this.failure("ValidationFailed", "Only a Worklog activity can receive attachments.");
    }
    const validAttachments = this.validWorklogAttachments(command.attachments);
    if (!validAttachments.length) return this.failure("ValidationFailed", "At least one valid attachment is required for retry.");
    const warning = await this.completeActivityAttachments({
      id: command.activityId,
      idempotencyKey: `retry:${command.activityId}`,
      persistenceState: "Pending",
    }, validAttachments);
    return warning
      ? { ok: true, value: current, code: "CompletedWithWarnings", warning }
      : { ok: true, value: current };
  }

  public async updateResolutionContent(command: IUpdateTicketResolutionContentCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    if (current.status !== "InProgress" && current.status !== "Waiting") {
      return this.failure("TransitionConflict", "Resolution content can only be updated while the ticket is InProgress or Waiting.");
    }
    if (!(await this.isActionAllowed(command.actor, current, "ticket.worklog.add"))) {
      return this.failure("Forbidden", "Actor cannot update resolution content.");
    }
    if (!this.isVersionValid(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    const content = this.mergeResolutionContent(current, command);
    if (
      content.rootCause === this.normalizeText(current.rootCause) &&
      content.workaround === this.normalizeText(current.workaround) &&
      content.resolution === this.normalizeText(current.resolution)
    ) {
      return this.failure("ValidationFailed", "At least one resolution content field must change.");
    }
    const updated = await this.store.update(command.ticketId, {
      ...this.toPersistedResolutionChanges(content),
      version: this.nextVersion(current),
    }, command.expectedVersion);
    await this.appendActivity(updated.id, "ResolutionContentUpdated", command, current, updated);
    return { ok: true, value: updated };
  }

  public async recordMilestone(command: IMilestoneCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    if (!(await this.isActionAllowed(command.actor, current, "ticket.milestone.record"))) return this.failure("Forbidden", "Actor cannot record milestone.");
    if (!this.isVersionValid(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    const field = this.milestoneField(command.milestone);
    const updated = field && !current[field]
      ? await this.store.update(current.id, { [field]: command.occurredAt, version: this.nextVersion(current) }, command.expectedVersion)
      : current;
    await this.sla.signalMilestone(current.id, command.milestone, command.occurredAt);
    await this.appendActivity(current.id, command.milestone, command, current, updated);
    return { ok: true, value: updated };
  }

  public async reopen(command: ITicketActionCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    return this.action(command, "InProgress", "Reopened", "ticket.reopen");
  }

  public async escalate(command: ITicketActionCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    if (!command.reason || !command.reason.trim()) return this.failure("ValidationFailed", "Escalation reason is required.");
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    if (!(await this.isActionAllowed(command.actor, current, "ticket.escalate"))) return this.failure("Forbidden", "Actor cannot escalate this ticket.");
    if (!this.isVersionValid(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    if (!Number.isInteger(command.formResponseId) || (command.formResponseId || 0) <= 0) return this.failure("ValidationFailed", "Escalate form response is required before escalation.");
    if (!this.closureForm) return this.failure("NotConfigured", "FRM workflow form gateway is not configured.");
    try {
      const context = this.dynamicFormContext(current, "Escalate");
      if (!context) return this.failure("ValidationFailed", "Ticket thiếu Customer hoặc Project snapshot để xác thực biểu mẫu.");
      const form = await this.closureForm.validate(current.id, command.formResponseId!, context);
      if (!form.valid || form.responseId !== command.formResponseId) return this.failure("ValidationFailed", "Escalate form response is invalid.");
    } catch (error) {
      return this.failure("DependencyUnavailable", error instanceof Error ? error.message : "FRM response validation failed.");
    }
    const updated = await this.store.update(command.ticketId, {
      closureFormResponseId: command.formResponseId,
      version: this.nextVersion(current),
    }, command.expectedVersion);
    await this.appendActivity(current.id, "Escalated", command, current, updated, command.reason.trim());
    await this.notify(current.id, "Escalated", command.actor.userId);
    return { ok: true, value: updated };
  }

  public async cancel(command: ITicketActionCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    if (!command.reason || !command.reason.trim()) return this.failure("ValidationFailed", "Cancellation reason is required.");
    return this.action(command, "Cancelled", "Cancelled", "ticket.cancel");
  }

  private classifyMasterDataError(error: unknown): "MasterDataNotFound" | "MasterDataInactive" | "DeviceProjectMismatch" | "SeverityNotFound" | "ValidationFailed" {
    const message = error instanceof Error ? error.message.toLowerCase() : "";
    if (message.includes("severity")) return "SeverityNotFound";
    if (message.includes("does not belong") || message.includes("mismatch")) return "DeviceProjectMismatch";
    if (message.includes("inactive") || message.includes("operating") || message.includes("active status") || message.includes("service period")) return "MasterDataInactive";
    if (message.includes("not found") || message.includes("not configured")) return "MasterDataNotFound";
    return "ValidationFailed";
  }

  private async action(command: ITicketActionCommand, status: "InProgress" | "Cancelled" | undefined, eventType: "Reopened" | "Cancelled", actionCode: TicketPermissionActionCode): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    if (!(await this.isActionAllowed(command.actor, current, actionCode))) return this.failure("Forbidden", "Actor cannot perform this ticket action.");
    if (status) {
      const decision = evaluateTktTransition({ current: current.status, target: status, hasAssignedTeam: !!current.assignedTeamId, hasPrimaryAssignee: !!current.primaryAssigneeId });
      if (!decision.allowed) return this.failure("TransitionConflict", decision.reason || "Transition is not allowed.");
    }
    if (!this.isVersionValid(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    const updated = status ? await this.store.update(command.ticketId, {
      status,
      approvalStatus: status === "InProgress" ? "NotRequired" : current.approvalStatus,
      version: this.nextVersion(current),
    }, command.expectedVersion) : current;
    if (eventType === "Reopened") await this.sla.signalMilestone(updated.id, "Reopen", command.occurredAt);
    if (eventType === "Cancelled") await this.sla.signalMilestone(updated.id, "Cancel", command.occurredAt);
    await this.appendActivity(updated.id, eventType, command, current, updated, command.reason);
    await this.notify(updated.id, eventType, command.actor.userId);
    return { ok: true, value: updated };
  }

  private async completeApproval(command: IApprovalCommand, approved: boolean): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    if (current.status !== "PendingApproval") return this.failure("TransitionConflict", "Ticket is not pending approval.");
    const actionCode = approved ? "ticket.approve" : "ticket.reject_resolution";
    if (!(await this.isActionAllowed(command.actor, current, actionCode))) return this.failure("Forbidden", approved ? "Actor cannot approve this ticket." : "Actor cannot reject this resolution.");
    if (!this.isVersionValid(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    if (approved) {
      if (!this.hasCompleteClosureContent(current)) {
        return this.failure("ValidationFailed", "Root cause, workaround and resolution are required before approving closure.");
      }
      if (!Number.isInteger(command.formResponseId) || (command.formResponseId || 0) <= 0) {
        return this.failure("ValidationFailed", "Cần lưu biểu mẫu Approve hợp lệ trước khi phê duyệt Ticket.");
      }
      if (!this.closureForm) return this.failure("NotConfigured", "FRM workflow form gateway is not configured.");
      try {
        const context = this.dynamicFormContext(current, "Approve");
        if (!context) return this.failure("ValidationFailed", "Ticket thiếu Customer hoặc Project snapshot để xác thực biểu mẫu.");
        const form = await this.closureForm.validate(current.id, command.formResponseId!, context);
        if (!form.valid || form.responseId !== command.formResponseId) return this.failure("ValidationFailed", "Biểu mẫu Approve không hợp lệ.");
      } catch (error) {
        return this.failure("DependencyUnavailable", error instanceof Error ? error.message : "FRM response validation failed.");
      }
    }
    const updated = await this.store.update(command.ticketId, {
      status: approved ? "Closed" : "InProgress",
      approvalStatus: approved ? "Approved" : "Rejected",
      closureFormResponseId: approved ? command.formResponseId : current.closureFormResponseId,
      closedAt: approved ? command.occurredAt : current.closedAt,
      version: this.nextVersion(current),
    }, command.expectedVersion);
    if (approved) {
      return this.completeTransitionEffects(
        command,
        current,
        updated,
        "Approval",
        "Approved",
        command.reason,
        "Closed",
      );
    }
    await this.appendActivity(updated.id, "RejectApproval", command, current, updated, command.reason);
    await this.notify(updated.id, "Rejected", command.actor.userId);
    return { ok: true, value: updated };
  }

  private isVersionValid(current: ITicketReadModel, expected?: string): boolean {
    return Boolean(expected) && expected === current.version;
  }

  private normalizeResolutionContent(content: ITicketResolutionContent): ITicketResolutionContent {
    return {
      rootCause: this.normalizeText(content.rootCause),
      workaround: this.normalizeText(content.workaround),
      resolution: this.normalizeText(content.resolution),
    };
  }

  private mergeResolutionContent(current: ITicketReadModel, content: ITicketResolutionContent): ITicketResolutionContent {
    return this.normalizeResolutionContent({
      rootCause: content.rootCause !== undefined ? content.rootCause : current.rootCause,
      workaround: content.workaround !== undefined ? content.workaround : current.workaround,
      resolution: content.resolution !== undefined ? content.resolution : current.resolution,
    });
  }

  private hasCompleteClosureContent(content: ITicketResolutionContent): boolean {
    const normalized = this.normalizeResolutionContent(content);
    return Boolean(normalized.rootCause && normalized.workaround && normalized.resolution);
  }

  private toPersistedResolutionChanges(content: ITicketResolutionContent): Pick<ITicketReadModel, "rootCause" | "workaround" | "resolution"> {
    return {
      rootCause: content.rootCause || "",
      workaround: content.workaround || "",
      resolution: content.resolution || "",
    };
  }

  private normalizeText(value?: string): string | undefined {
    const normalized = value?.trim();
    return normalized || undefined;
  }

  private notify(
    ticketId: number,
    eventType: TicketNotificationEventType,
    actorId: string,
  ): Promise<void> {
    return this.notifications.notify({
      ticketId,
      type: eventType,
      actorId,
      templateType: getTicketEmailTemplateType(eventType),
    });
  }

  private milestoneField(milestone: IMilestoneCommand["milestone"]): "firstResponseAt" | "onsiteAt" | "workaroundAt" | "resolvedAt" | "closedAt" {
    switch (milestone) {
      case "FirstResponse": return "firstResponseAt";
      case "Onsite": return "onsiteAt";
      case "Workaround": return "workaroundAt";
      case "Resolved": return "resolvedAt";
      case "Closed": return "closedAt";
    }
  }

  private async completeTransitionEffects(
    command: ITicketCommandMeta & { ticketId: number },
    current: ITicketReadModel,
    updated: ITicketReadModel,
    activityType: string,
    notificationType: TicketNotificationEventType,
    activityContent: string | undefined,
    milestone: string,
  ): Promise<ITicketCommandResult<ITicketReadModel>> {
    const failedSideEffects: string[] = [];
    try {
      await this.sla.signalMilestone(updated.id, milestone, command.occurredAt);
    } catch (error) {
      failedSideEffects.push("SLA");
      ticketDiagnosticWarn("[TKT_POST_COMMIT_SLA_FAILED]", JSON.stringify({
        ticketId: updated.id, correlationId: command.correlationId, milestone,
      }));
    }
    try {
      await this.appendActivity(updated.id, activityType, command, current, updated, activityContent);
    } catch (error) {
      failedSideEffects.push("activity");
      ticketDiagnosticWarn("[TKT_POST_COMMIT_ACTIVITY_FAILED]", JSON.stringify({
        ticketId: updated.id, correlationId: command.correlationId, activityType,
      }));
    }
    try {
      await this.notify(updated.id, notificationType, command.actor.userId);
    } catch (error) {
      failedSideEffects.push("notification");
      ticketDiagnosticWarn("[TKT_POST_COMMIT_NOTIFICATION_FAILED]", JSON.stringify({
        ticketId: updated.id, correlationId: command.correlationId, notificationType,
      }));
    }
    if (failedSideEffects.length === 0) return { ok: true, value: updated };
    return {
      ok: true,
      value: updated,
      code: "CompletedWithWarnings",
      warning: `Ticket ${updated.ticketCode} đã được cập nhật thành công, nhưng chưa hoàn tất: ${failedSideEffects.join(", ")}. Cần hậu kiểm side effect.`,
    };
  }

  private async appendActivity(
    ticketId: number,
    type: string,
    command: { actor: { userId: string }; occurredAt: Date; correlationId?: string },
    previous?: ITicketReadModel | string,
    next?: ITicketReadModel | string,
    content?: string,
    durationMinutes?: number,
    linksJson?: string,
    idempotencyKey?: string,
    persistenceState: TicketActivityPersistenceState = "Completed",
  ): Promise<ITicketActivityWriteResult> {
    if (!this.store.appendActivity) throw new Error("Ticket activity repository is not configured.");
    return this.store.appendActivity({
      ticketId, type, actorId: command.actor.userId, occurredAt: command.occurredAt,
      content, durationMinutes,
      previousValueJson: previous ? typeof previous === "string" ? previous : JSON.stringify(previous) : undefined,
      newValueJson: next ? typeof next === "string" ? next : JSON.stringify(next) : undefined,
      linksJson,
      idempotencyKey: idempotencyKey || `activity:${ticketId}:${type}:${command.correlationId || command.occurredAt.getTime()}`,
      persistenceState,
    });
  }

  /** Builds the FRM context only from the persisted Ticket snapshot. */
  private dynamicFormContext(
    ticket: ITicketReadModel,
    action: TicketDynamicFormAction,
  ): ITicketDynamicFormContext | undefined {
    const customerKey = ticket.customerSnapshot?.code?.trim();
    const projectKey = ticket.projectSnapshot?.code?.trim();
    if (!customerKey || !projectKey) return undefined;
    return {
      ticketId: ticket.id,
      action,
      customerKey,
      projectKey,
      ticketTypeKey: ticket.ticketType,
      severityCode: ticket.severityCode,
      statusKey: ticket.status,
    };
  }

  private async getActivity(ticketId: number, activityId: number): Promise<ITicketActivityRecord | undefined> {
    if (this.store.getActivity) return this.store.getActivity(ticketId, activityId);
    if (this.store.listActivities) {
      const records = await this.store.listActivities(ticketId);
      return records.find((record) => record.id === activityId);
    }
    return undefined;
  }

  private normalizeWorklogLinks(links?: readonly IWorklogLink[]): readonly IWorklogLink[] {
    return (links || [])
      .filter((link): link is IWorklogLink => Boolean(link && typeof link.url === "string"))
      .map((link) => ({ url: link.url.trim(), label: typeof link.label === "string" ? link.label.trim() || undefined : undefined }))
      .filter((link) => this.isAllowedWorklogUrl(link.url));
  }

  private isAllowedWorklogUrl(value: string): boolean {
    try {
      const parsed = new URL(value);
      return (parsed.protocol === "http:" || parsed.protocol === "https:") && Boolean(parsed.hostname);
    } catch {
      return false;
    }
  }

  private validWorklogAttachments(attachments?: readonly IWorklogAttachmentInput[]): readonly IWorklogAttachmentInput[] {
    const maxBytes = 10 * 1024 * 1024;
    const allowedExtensions = /\.(7z|csv|doc|docx|gif|jpg|jpeg|log|pdf|png|ppt|pptx|txt|xls|xlsx|zip)$/i;
    const allowedMimeTypes = new Set([
      "application/pdf", "application/zip", "application/x-7z-compressed", "text/csv", "text/plain", "text/log",
      "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "application/vnd.ms-powerpoint", "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      "image/gif", "image/jpeg", "image/png",
    ]);
    return (attachments || []).filter((attachment): attachment is IWorklogAttachmentInput => {
      if (!attachment || typeof attachment.name !== "string" || !attachment.file) return false;
      const name = attachment.name.trim();
      const intrinsicSize = attachment.file instanceof ArrayBuffer
        ? attachment.file.byteLength
        : typeof Blob !== "undefined" && attachment.file instanceof Blob
          ? attachment.file.size
          : undefined;
      const size = attachment.size
        ?? intrinsicSize;
      const contentType = attachment.contentType?.trim().toLowerCase();
      return Boolean(name)
        && name.length <= 255
        && !/[\\/]/.test(name)
        && allowedExtensions.test(name)
        && size <= maxBytes
        && (!contentType || allowedMimeTypes.has(contentType));
    });
  }

  private async completeActivityAttachments(
    activity: ITicketActivityWriteResult,
    attachments: readonly IWorklogAttachmentInput[],
  ): Promise<string | undefined> {
    if (!this.activityAttachments) {
      return "Bộ lưu attachment của Worklog chưa được cấu hình; Worklog đang chờ tải tệp.";
    }
    try {
      const existing = await this.activityAttachments.list(activity.id);
      const existingNames = new Set(existing.map((item) => item.fileName.toLowerCase()));
      for (const attachment of attachments) {
        if (existingNames.has(attachment.name.trim().toLowerCase())) continue;
        await this.activityAttachments.upload(activity.id, attachment.name.trim(), attachment.file);
        existingNames.add(attachment.name.trim().toLowerCase());
      }
      await this.markActivityCompleted(activity.id, activity.version);
      return undefined;
    } catch (error) {
      ticketDiagnosticWarn("[TKT_WORKLOG_ATTACHMENT_UPLOAD_FAILED]", {
        activityId: activity.id,
        error,
      });
      return `Worklog đã lưu nhưng tải attachment chưa hoàn tất: ${error instanceof Error ? error.message : String(error)}`;
    }
  }

  private async markActivityCompleted(activityId: number, expectedVersion?: string): Promise<void> {
    if (this.store.updateActivityPersistenceState) {
      await this.store.updateActivityPersistenceState(activityId, "Completed", expectedVersion);
    }
  }

  private async isActionAllowed(actor: import("../contracts/ITicketContracts").ITicketActor, ticket: ITicketReadModel | ITicketAuthorizationResource | undefined, actionCode: TicketPermissionActionCode): Promise<boolean> {
    if (!this.access.canPerform) return false;
    return this.access.canPerform(actor, ticket, actionCode);
  }

  private nextVersion(current: ITicketReadModel): string {
    return String(Number(current.version || "0") + 1);
  }

  private failure<T>(code: NonNullable<ITicketCommandResult<T>["code"]>, message: string): ITicketCommandResult<T> {
    return { ok: false, code, message };
  }
}

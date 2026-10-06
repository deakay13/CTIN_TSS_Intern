import type {
  ITicketAccessGateway,
  ITicketActivityAttachmentGateway,
  ITicketActivityRecord,
  ITicketMasterDataGateway,
  ITicketNotificationGateway,
  ITicketRoutingGateway,
  ITicketSlaGateway,
  ITicketAssignmentEligibilityGateway,
  ITicketCatalogGateway,
} from "../contracts/ITicketDependencyGateways";
import type {
  IChangeTicketStatusCommand,
  IDecideTicketWaitingCommand,
  IAssignTicketCommand,
  IApprovalCommand,
  ITicketActionCommand,
  ICreateTicketCommand,
  ICorrectTicketScopeCommand,
  ITriageTicketCommand,
  IMilestoneCommand,
  IResolveTicketCommand,
  IUpdateTicketResolutionContentCommand,
  IUpdateTicketMetadataCommand,
  ITicketResolutionContent,
  ITicketCommandMeta,
  ICorrectWorklogCommand,
  IWorklogCommand,
  IRetryWorklogAttachmentsCommand,
  IReconcilePendingSlaCommand,
  IWorklogAttachmentInput,
  ITicketActivityWriteResult,
  TicketActivityPersistenceState,
  ITicketCommandResult,
  ITicketCommandService,
  ITicketReadModel,
  ITicketSlaSnapshot,
} from "../contracts/ITicketContracts";
import { normalizeTicketScopeResolutionState } from "../contracts/ITicketContracts";
import { evaluateTktTransition } from "./policies/TicketTransitionPolicy";
import type { ITicketWorkflowFormGateway, IIntakeTicketSourceGateway } from "../contracts/ITicketDependencyGateways";
import TicketNumberService from "./TicketNumberService";
import { TICKET_PERMISSION_ACTION_CODES, type ITicketAuthorizationResource, type TicketPermissionActionCode } from "../contracts/TicketAuthorization";
import type { TicketNotificationEventType } from "./policies/ticketEmailTemplatePolicy";
import { ticketDiagnosticInfo, ticketDiagnosticWarn } from "./ticketDiagnostics";
import type { ITicketCommandStore } from "../contracts/ITicketCommandStore";
import { createTicketDynamicFormContext } from "./policies/TicketDynamicFormContextPolicy";
import { TicketPostCommitEffects } from "./TicketPostCommitEffects";
import { TicketAssignmentCoordinator } from "./TicketAssignmentCoordinator";
import { normalizeWorklogLinks, validWorklogAttachments } from "./policies/TicketWorklogInputPolicy";
import { hasCompleteClosureContent, mergeResolutionContent, normalizeResolutionText, toPersistedResolutionChanges } from "./policies/TicketResolutionContentPolicy";
import { isExpectedTicketVersion, nextTicketVersion } from "./policies/TicketVersionPolicy";
import { getTicketCreateRequester, validateTicketCreateInput } from "./policies/TicketCreateInputPolicy";
import { classifyTicketMasterDataError } from "./policies/TicketMasterDataErrorPolicy";
import { TicketSlaTransitionCoordinator, parsePayload } from "./TicketSlaTransitionCoordinator";
import { isInvalidTicketSerial, ticketTypeAllowsMissingSerial } from "@features/supportCore";

/** @deprecated Import ITicketCommandStore from contracts/ITicketCommandStore. */
export type { ITicketCommandStore } from "../contracts/ITicketCommandStore";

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
    private readonly ticketCatalog?: ITicketCatalogGateway,
  ) {
    this.routing = typeof routingOrNow === "function" ? undefined : routingOrNow;
    this.now = typeof routingOrNow === "function" ? routingOrNow : now;
    this.postCommitEffects = new TicketPostCommitEffects(
      this.sla,
      this.notifications,
      (ticketId, type, command, previous, next, content) => this.appendActivity(ticketId, type, command, previous, next, content),
    );
    this.slaTransitionCoordinator = new TicketSlaTransitionCoordinator({
      store: this.store,
      sla: this.sla,
      appendActivity: (ticketId, type, command, previous, next, content, durationMinutes, linksJson, idempotencyKey, persistenceState) =>
        this.appendActivity(ticketId, type, command, previous, next, content, durationMinutes, linksJson, idempotencyKey, persistenceState),
      canPerform: (action, actor, ticket) => this.isActionAllowed(actor, ticket, action),
      notifyAssignment: (ticketId, actorId) => this.postCommitEffects.notify(ticketId, "Assigned", actorId),
    });
    this.assignmentCoordinator = new TicketAssignmentCoordinator(
      this.store,
      this.access,
      this.assignmentEligibility,
      this.postCommitEffects,
      (ticketId, type, command, previous, next, content, durationMinutes, linksJson, idempotencyKey, persistenceState) =>
        this.appendActivity(ticketId, type, command, previous, next, content, durationMinutes, linksJson, idempotencyKey, persistenceState),
      nextTicketVersion,
      this.slaTransitionCoordinator,
    );
  }

  private readonly routing?: ITicketRoutingGateway;
  private readonly now: () => Date;
  private readonly postCommitEffects: TicketPostCommitEffects;
  private readonly assignmentCoordinator: TicketAssignmentCoordinator;
  private readonly slaTransitionCoordinator: TicketSlaTransitionCoordinator;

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
    const createStartedAt = Date.now();
    let stageStartedAt = createStartedAt;
    const logCreateDuration = (stage: string, startedAt: number): void => {
      const now = Date.now();
      ticketDiagnosticInfo("[TKT_CREATE_PERFORMANCE]", JSON.stringify({
        stage,
        durationMs: now - startedAt,
        totalMs: now - createStartedAt,
        correlationId: command.correlationId,
      }));
    };
    const logCreateStage = (stage: string): void => {
      logCreateDuration(stage, stageStartedAt);
      const now = Date.now();
      stageStartedAt = now;
    };
    const validationError = validateTicketCreateInput(command);
    if (validationError) {
      const code = validationError === "Requester email or requester name is required." ? "RequesterRequired"
        : validationError === "Requester email is invalid." ? "RequesterEmailInvalid"
        : validationError === "Email channel requires requester email." ? "EmailChannelRequiresRequesterEmail" : "ValidationFailed";
      return this.failure(code, validationError);
    }
    const requester = getTicketCreateRequester(command);
    const requesterEmail = requester.email;
    const requesterName = requester.name;
    const createdAt = command.occurredAt || this.now();
    const scopeResolutionState = command.scopeResolutionState || normalizeTicketScopeResolutionState(command.scopeStatus);
    const isOutOfScope = scopeResolutionState === "OutOfScope";
    const isCorrected = scopeResolutionState === "Corrected";
    const serialNumber = command.serialNumber?.trim() || "";
    const serialMayBeEmpty = !serialNumber && ticketTypeAllowsMissingSerial(command.ticketType);
    if (serialNumber && isInvalidTicketSerial(serialNumber)) {
      return this.failure("ValidationFailed", "Số sê-ri không hợp lệ. Không được dùng N/A, NA, Unknown hoặc Test.");
    }
    let resolvedChannel: { id?: number; code: string };
    try {
      resolvedChannel = await this.resolveCreateChannel(command);
      logCreateStage("resolve-channel");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Kênh tiếp nhận không hợp lệ.";
      return this.failure(/yêu cầu.*email|email.*yêu cầu/i.test(message) ? "EmailChannelRequiresRequesterEmail" : "ValidationFailed", message);
    }
    // Manual SN-first creation always requires a verified serial. Intake keeps
    // its legacy compatibility until its caller audit is complete.
    if ((command.creationContext === "Manual" || command.scopeResolutionState !== undefined) && !serialNumber && !serialMayBeEmpty) {
      return this.failure("ValidationFailed", "Số sê-ri là bắt buộc khi tạo Ticket.");
    }
    if (serialMayBeEmpty && !isOutOfScope && (command.customerId === undefined || command.projectId === undefined)) {
      return this.failure("ValidationFailed", "Ticket Phần mềm/Dịch vụ không có số sê-ri phải chọn Khách hàng và Dự án trong phạm vi hỗ trợ.");
    }
    if (scopeResolutionState === "NeedsReview") {
      return this.failure("ValidationFailed", "Thiết bị thuộc nhiều Dự án; cần chọn Dự án trước khi tạo Ticket.");
    }
    if (isCorrected) {
      return this.failure("ValidationFailed", "Ticket đã bổ sung phạm vi phải được cập nhật tại màn hình chi tiết, không tạo mới từ form.");
    }
    if (isOutOfScope && (command.projectId !== undefined || command.deviceId !== undefined)) {
      return this.failure("ValidationFailed", "Ticket Ngoài phạm vi có thể gắn Customer; Project và Device phải để trống ở bước tạo.");
    }
    if (isCorrected && (command.customerId === undefined || command.projectId === undefined)) {
      return this.failure("ValidationFailed", "Ticket hiệu chỉnh phải có Customer và Project hợp lệ.");
    }
    if (!isOutOfScope && !isCorrected && (command.customerId === undefined || command.projectId === undefined)) {
      return this.failure("ValidationFailed", "Customer và Project phải được xác định từ số sê-ri trước khi tạo Ticket.");
    }
    // OutOfScope creation intentionally reuses the canonical Ticket create
    // permission. It stores only the customer-provided serial, the OutOfScope
    // state and the resolved OutOfScope SLA; canonical scope fields are added
    // later through the Ticket-detail correction flow.
    if (this.intake && !(await this.intake.isConfirmed(command.source))) return this.failure("ValidationFailed", "Intake source is not confirmed.");
    if (!(await this.isActionAllowed(command.actor, undefined, TICKET_PERMISSION_ACTION_CODES.create))) return this.failure("Forbidden", "Actor cannot create a ticket.");
    logCreateStage("authorize-create");

    let snapshot: {
      customerId: number;
      projectId: number;
      deviceId?: number;
      customerCode?: string;
      customerName?: string;
      projectCode?: string;
      projectName?: string;
      deviceCode?: string;
      deviceName?: string;
      serialNumber?: string;
    } | undefined;
    let customerSnapshot: import("../contracts/ITicketContracts").ITicketCustomerSnapshot | undefined;
    let outOfScopeSla: { severityId: number; snapshot: ITicketSlaSnapshot } | undefined;
    if (isOutOfScope) {
      if (command.customerId !== undefined) {
        try {
          customerSnapshot = await this.masterData.validateCustomerAndSnapshot(command.customerId);
        } catch (error) {
          const classification = classifyTicketMasterDataError(error);
          return this.failure(classification.code, error instanceof Error ? error.message : "Customer validation failed.", classification.context);
        }
        const createResource: ITicketAuthorizationResource = {
          id: 0,
          customerId: customerSnapshot.id,
          customerKey: customerSnapshot.code,
          createdByEmail: command.actor.email.trim().toLowerCase(),
        };
        if (!(await this.isActionAllowed(command.actor, createResource, TICKET_PERMISSION_ACTION_CODES.create))) {
          return this.failure("Forbidden", "Actor cannot create a ticket in the selected Customer scope.");
        }
      }
      logCreateStage("validate-scope");
      const outOfScopeResolver = this.sla as ITicketSlaGateway & {
        resolveOutOfScope?(input: { slaCode: string; occurredAt?: Date }): Promise<{ severityId: number; snapshot: ITicketSlaSnapshot }>;
      };
      if (!outOfScopeResolver.resolveOutOfScope) {
        return this.failure("NotConfigured", "SLA Ngoài phạm vi chưa được cấu hình cho Ticket.");
      }
      try {
        outOfScopeSla = await outOfScopeResolver.resolveOutOfScope({ slaCode: "Out of scope", occurredAt: createdAt });
        logCreateStage("resolve-out-of-scope-sla");
      } catch (error) {
        return this.failure(
          "SlaNotConfigured",
          error instanceof Error ? error.message : "Không thể xác định SLA Ngoài phạm vi.",
          { scope: "SLA" },
        );
      }
    } else {
      try {
        snapshot = await this.masterData.validateAndSnapshot({
          customerId: command.customerId as number,
          projectId: command.projectId as number,
          deviceId: command.deviceId,
        });
      } catch (error) {
        const classification = classifyTicketMasterDataError(error);
        return this.failure(classification.code, error instanceof Error ? error.message : "Master data validation failed.", classification.context);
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
      logCreateStage("validate-scope");
    }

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
      logCreateStage("allocate-ticket-number");
    } catch (error) {
      return this.failure("TicketCodeAllocationFailed", error instanceof Error ? error.message : "Unable to allocate a unique TicketCode.");
    }

    const draftTicket: ITicketReadModel = {
      id: 0,
      ticketCode,
      subject: command.subject.trim(),
      description: command.description.trim(),
      source: resolvedChannel.code,
      channelId: resolvedChannel.id,
      status: "New",
      approvalStatus: "NotRequired",
      requesterEmail: requesterEmail || undefined,
      requesterName: requesterName || undefined,
      createdByEmail: command.actor.email.trim().toLowerCase(),
      customerId: snapshot?.customerId ?? customerSnapshot?.id,
      projectId: snapshot?.projectId,
      deviceId: snapshot?.deviceId,
      severityId: outOfScopeSla?.severityId,
      // Out-of-scope tickets skip the normal Project triage and keep the
      // classification supplied by the create form.
      priority: (isOutOfScope || isCorrected) ? command.priority : undefined,
      ticketType: (isOutOfScope || isCorrected) ? command.ticketType : undefined,
      serialNumber: command.serialNumber?.trim() || snapshot?.serialNumber,
      scopeResolutionState: scopeResolutionState || (snapshot ? "Matched" : undefined),
      scopeStatus: String(scopeResolutionState) === "Matched" ? "InScope" : String(scopeResolutionState) === "NeedsReview" ? "NeedsReview" : String(scopeResolutionState) === "OutOfScope" ? "OutOfScope" : command.scopeStatus,
      customerSnapshot: snapshot
        ? { id: snapshot.customerId, code: snapshot.customerCode, name: snapshot.customerName }
        : customerSnapshot,
      projectSnapshot: snapshot ? { id: snapshot.projectId, code: snapshot.projectCode, name: snapshot.projectName } : undefined,
      deviceSnapshot: snapshot?.deviceId
        ? {
          id: snapshot.deviceId,
          code: snapshot.deviceCode,
          name: snapshot.deviceName,
          serialNumber: snapshot.serialNumber,
        }
        : undefined,
      slaSnapshot: outOfScopeSla?.snapshot,
      createdAt,
      version: "1",
    };

    const created = await this.store.create(draftTicket);
    logCreateStage("create-ticket-item");
    if (!created.version) throw new Error(`Ticket #${created.id} was created without a SharePoint version/ETag.`);

    const failedSideEffects: string[] = [];
    const postCommitStartedAt = Date.now();
    const persistSla = isOutOfScope ? (async (): Promise<void> => {
      try {
        const slaResult = await this.slaTransitionCoordinator.execute({
          ticket: created,
          command: { ...command, ticketId: created.id },
          operationType: "CreateOutOfScopeSla",
          activityType: "Status",
          actionCode: TICKET_PERMISSION_ACTION_CODES.create,
          changes: {},
          slaStep: { kind: "startOutOfScope", slaCode: "Out of scope" },
        });
        if (!slaResult.ok) {
          failedSideEffects.push("đồng bộ SLA Ngoài phạm vi (đã ghi journal Pending để thử lại)");
        }
        logCreateDuration("persist-out-of-scope-sla", postCommitStartedAt);
      } catch (error) {
        failedSideEffects.push("đồng bộ SLA Ngoài phạm vi (đã tạo Ticket, cần thử lại)");
        ticketDiagnosticWarn("[TKT_CREATE_OUT_OF_SCOPE_SLA_FAILED]", { ticketId: created.id, error });
      }
    })() : Promise.resolve();

    const createNotification = (async (): Promise<void> => {
      try {
        await this.notify(created.id, "Created", command.actor.userId);
        logCreateDuration("create-notification-log", postCommitStartedAt);
      } catch (error) {
        failedSideEffects.push("notification");
        ticketDiagnosticWarn("[TKT_CREATE_NOTIFICATION_FAILED]", { ticketId: created.id });
      }
    })();
    await Promise.all([persistSla, createNotification]);
    stageStartedAt = Date.now();

    try {
      await this.appendActivity(created.id, "Created", command, undefined, created);
      logCreateStage("append-created-activity");
    } catch (error) {
      failedSideEffects.push("nhật ký hoạt động");
      ticketDiagnosticWarn("[TKT_CREATE_ACTIVITY_FAILED]", { ticketId: created.id });
    }

    if (failedSideEffects.length > 0) {
      const warning = `Ticket ${created.ticketCode} đã được tạo, nhưng chưa hoàn tất: ${failedSideEffects.join(", ")}. Không tạo lại Ticket; cần thực hiện hậu kiểm.`;
      return { ok: true, value: created, code: "CreatedWithWarnings", warning };
    }

    return { ok: true, value: created };
  }

  private async resolveCreateChannel(command: ICreateTicketCommand): Promise<{
    id?: number;
    code: string;
  }> {
    const source = command.source.trim();
    if (!this.ticketCatalog?.getTicketChannels) {
      if (source === "Email" && !command.requesterEmail?.trim()) {
        throw new Error("Kênh Email yêu cầu phải có email người yêu cầu.");
      }
      return { id: command.channelId, code: source };
    }

    const channels = await this.ticketCatalog.getTicketChannels();
    const byId = command.channelId === undefined ? undefined : channels.find((channel) => channel.id === command.channelId);
    const byCode = channels.find((channel) => channel.code.toLocaleLowerCase() === source.toLocaleLowerCase());
    const selected = byId || byCode;
    if (!selected) throw new Error("Kênh tiếp nhận không tồn tại hoặc đã ngừng áp dụng. Vui lòng tải lại danh mục.");
    if (byId && byCode && byId.id !== byCode.id) throw new Error("Mã và định danh kênh tiếp nhận không khớp.");
    if (byId && byId.code.toLocaleLowerCase() !== source.toLocaleLowerCase()) {
      throw new Error("Mã và định danh kênh tiếp nhận không khớp.");
    }
    if (selected.code === "Email" && !command.requesterEmail?.trim()) {
      throw new Error(`Kênh ${selected.label} yêu cầu phải có email người yêu cầu.`);
    }
    return { id: selected.id, code: selected.code };
  }

  public async correctScope(command: ICorrectTicketScopeCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    if (current.status === "Resolved" || current.status === "Closed" || current.status === "Cancelled") {
      return this.failure("TransitionConflict", "Cần mở lại Ticket trước khi hiệu chỉnh phạm vi.");
    }
    const currentState = current.scopeResolutionState || normalizeTicketScopeResolutionState(current.scopeStatus);
    if (currentState !== "OutOfScope") return this.failure("ValidationFailed", "Chỉ Ticket ngoài phạm vi mới được hiệu chỉnh phạm vi.");
    if (!isExpectedTicketVersion(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket đã thay đổi; vui lòng tải lại trước khi hiệu chỉnh.");
    if (!command.reason.trim()) return this.failure("ValidationFailed", "Lý do hiệu chỉnh phạm vi là bắt buộc.");
    // Scope correction is an edit/update of an existing Ticket. Per the
    // business override, reuse the existing status-update permission instead
    // of introducing a new RBAC action.
    if (!(await this.isActionAllowed(command.actor, current, TICKET_PERMISSION_ACTION_CODES.statusUpdate))) {
      return this.failure("Forbidden", "Bạn không có quyền hiệu chỉnh phạm vi Ticket.");
    }

    let snapshot: Awaited<ReturnType<ITicketMasterDataGateway["validateAndSnapshot"]>>;
    try {
      snapshot = await this.masterData.validateAndSnapshot({
        customerId: command.customerId,
        projectId: command.projectId,
        deviceId: command.deviceId,
      });
    } catch (error) {
      const classification = classifyTicketMasterDataError(error);
      return this.failure(classification.code, error instanceof Error ? error.message : "Không thể xác minh quan hệ Customer–Project–Device.", classification.context);
    }

    // Filling canonical Customer/Project/Device later is a data correction,
    // not a new SLA decision. The Ticket keeps the OutOfScope SLA that was
    // started at creation even when the selected Project has its own SLA.
    const candidate: ITicketReadModel = {
      ...current,
      customerId: snapshot.customerId,
      projectId: snapshot.projectId,
      deviceId: snapshot.deviceId,
      scopeResolutionState: "OutOfScope",
      scopeStatus: "OutOfScope",
      customerSnapshot: { id: snapshot.customerId, code: snapshot.customerCode, name: snapshot.customerName },
      projectSnapshot: { id: snapshot.projectId, code: snapshot.projectCode, name: snapshot.projectName },
      deviceSnapshot: snapshot.deviceId
        ? {
          id: snapshot.deviceId,
          code: snapshot.deviceCode,
          name: snapshot.deviceName,
          serialNumber: snapshot.serialNumber || current.serialNumber,
        }
        : undefined,
      version: nextTicketVersion(current),
    };
    const warnings: string[] = [];
    const transitionResult = await this.slaTransitionCoordinator.execute({
      ticket: current,
      command,
      operationType: "ScopeCorrection",
      activityType: "Status",
      actionCode: TICKET_PERMISSION_ACTION_CODES.statusUpdate,
      changes: {
        customerId: candidate.customerId,
        projectId: candidate.projectId,
        deviceId: candidate.deviceId,
        scopeResolutionState: candidate.scopeResolutionState,
        scopeStatus: candidate.scopeStatus,
        customerSnapshot: candidate.customerSnapshot,
        projectSnapshot: candidate.projectSnapshot,
        deviceSnapshot: candidate.deviceSnapshot,
        version: nextTicketVersion(current),
      },
    });
    if (!transitionResult.ok || !transitionResult.value) return transitionResult;
    const updated = transitionResult.value;
    try {
      await this.appendActivity(updated.id, "ScopeCorrection", command, current, updated, command.reason.trim(), undefined, undefined, `scope-correction:${updated.id}:${command.correlationId}`);
    } catch (error) {
      warnings.push("nhật ký hiệu chỉnh phạm vi");
      ticketDiagnosticWarn("[TKT_SCOPE_CORRECTION_ACTIVITY_FAILED]", { ticketId: updated.id, error });
    }
    return warnings.length
      ? { ok: true, value: updated, code: "CompletedWithWarnings", warning: `Ticket đã hiệu chỉnh, nhưng còn: ${warnings.join(", ")}.` }
      : { ok: true, value: updated };
  }

  public async updateMetadata(command: IUpdateTicketMetadataCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);

    const isAllowedStatus = current.status === "New" || current.status === "Triage" || current.status === "Assigned" || current.status === "InProgress";
    if (!isAllowedStatus) {
      return this.failure("ValidationFailed", "Chỉ được phép chỉnh sửa thông tin khi phiếu ở trạng thái Mới tạo, Đã phân loại, Đã phân công hoặc Đang xử lý.");
    }

    const isScopeAttempted =
      (command.customerId !== undefined && command.customerId !== current.customerId) ||
      (command.projectId !== undefined && command.projectId !== current.projectId) ||
      (command.deviceId !== undefined && command.deviceId !== current.deviceId) ||
      (command.serialNumber !== undefined && command.serialNumber.trim() !== (current.serialNumber || "").trim());

    if (current.status !== "New" && isScopeAttempted) {
      return this.failure("ValidationFailed", "Chỉ được phép thay đổi Khách hàng, Dự án và Thiết bị khi phiếu ở trạng thái Mới tạo.");
    }
    if (!command.summary || !command.summary.trim()) {
      return this.failure("ValidationFailed", "Tiêu đề yêu cầu không được để trống.");
    }
    if (current.status === "New" && (!command.description || !command.description.trim())) {
      return this.failure("ValidationFailed", "Mô tả yêu cầu không được để trống.");
    }
    if (!command.reason || !command.reason.trim()) {
      return this.failure("ValidationFailed", "Lý do chỉnh sửa là bắt buộc.");
    }

    let snapshot: Awaited<ReturnType<ITicketMasterDataGateway["validateAndSnapshot"]>> | undefined;
    if (current.status === "New" && (command.customerId !== undefined || command.projectId !== undefined || command.deviceId !== undefined)) {
      try {
        snapshot = await this.masterData.validateAndSnapshot({
          customerId: command.customerId ?? current.customerId,
          projectId: command.projectId ?? current.projectId,
          deviceId: command.deviceId,
        });
      } catch (error) {
        const classification = classifyTicketMasterDataError(error);
        return this.failure(classification.code, error instanceof Error ? error.message : "Không thể xác minh quan hệ Khách hàng - Dự án - Thiết bị.", classification.context);
      }
    }

    const updated = await this.store.update(command.ticketId, {
      subject: command.summary.trim(),
      description: command.description.trim() || current.description,
      requesterName: command.requesterName?.trim() || undefined,
      requesterEmail: command.requesterEmail?.trim() || undefined,
      source: command.source?.trim() || current.source,
      customerId: current.status === "New"
        ? (snapshot ? snapshot.customerId : (command.customerId ?? current.customerId))
        : current.customerId,
      projectId: current.status === "New"
        ? (snapshot ? snapshot.projectId : (command.projectId ?? current.projectId))
        : current.projectId,
      deviceId: current.status === "New"
        ? (snapshot ? snapshot.deviceId : (command.deviceId !== undefined ? command.deviceId : current.deviceId))
        : current.deviceId,
      serialNumber: current.status === "New"
        ? (snapshot?.serialNumber || command.serialNumber || current.serialNumber)
        : current.serialNumber,
      customerSnapshot: current.status === "New" && snapshot
        ? { id: snapshot.customerId, code: snapshot.customerCode, name: snapshot.customerName }
        : current.customerSnapshot,
      projectSnapshot: current.status === "New" && snapshot
        ? { id: snapshot.projectId, code: snapshot.projectCode, name: snapshot.projectName }
        : current.projectSnapshot,
      deviceSnapshot: current.status === "New" && snapshot?.deviceId
        ? { id: snapshot.deviceId, code: snapshot.deviceCode, name: snapshot.deviceName, serialNumber: snapshot.serialNumber }
        : current.deviceSnapshot,
      version: nextTicketVersion(current),
    }, current.version);

    try {
      await this.appendActivity(
        updated.id,
        "MetadataUpdated",
        command,
        current,
        updated,
        command.reason.trim(),
        undefined,
        undefined,
        `metadata-updated:${updated.id}:${command.occurredAt?.getTime() || Date.now()}`
      );
    } catch (error) {
      ticketDiagnosticWarn("[TKT_METADATA_UPDATE_ACTIVITY_FAILED]", { ticketId: updated.id, error });
    }

    return { ok: true, value: updated };
  }

  public async triage(command: ITriageTicketCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    const currentScopeState = current.scopeResolutionState || normalizeTicketScopeResolutionState(current.scopeStatus);
    const isOutOfScope = currentScopeState === "OutOfScope";
    if (!(await this.isActionAllowed(command.actor, current, "ticket.triage"))) return this.failure("Forbidden", "Actor cannot triage this ticket.");
    if (current.status !== "New" && current.status !== "Triage") {
      return this.failure("TransitionConflict", "Only New or Triage tickets can be triaged.");
    }
    if (!isExpectedTicketVersion(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    if (!Number.isInteger(command.severityId) || command.severityId <= 0) return this.failure("SeverityNotFound", "A valid active severity is required.");
    if (!command.ticketType.trim()) return this.failure("ValidationFailed", "Ticket type is required for triage.");
    const priority = command.priority || current.priority;
    if (!priority?.trim()) return this.failure("ValidationFailed", "Priority is required for triage.");

    if (isOutOfScope) {
      const outOfScopeGateway = this.sla as ITicketSlaGateway & {
        resolveOutOfScope?(input: { slaCode: string; occurredAt?: Date }): Promise<{ severityId: number; snapshot: ITicketSlaSnapshot }>;
      };
      let effectiveSeverityId = current.severityId;
      let effectiveSlaSnapshot = current.slaSnapshot;

      // A Ticket created through the SN-first flow already carries the
      // published OutOfScope snapshot. Resolve it only for legacy/incomplete
      // rows so triage never falls back to a Project mapping.
      if (!effectiveSeverityId || !effectiveSlaSnapshot?.policyCode) {
        if (!outOfScopeGateway.resolveOutOfScope) {
          return this.failure("NotConfigured", "SLA Ngoài phạm vi chưa được cấu hình cho Ticket.");
        }
        try {
          const resolved = await outOfScopeGateway.resolveOutOfScope({
            slaCode: "Out of scope",
            occurredAt: command.occurredAt,
          });
          effectiveSeverityId = resolved.severityId;
          effectiveSlaSnapshot = resolved.snapshot;
        } catch (error) {
          return this.failure("SlaNotConfigured", error instanceof Error ? error.message : "Không thể xác định SLA Ngoài phạm vi.");
        }
      }

      if (!effectiveSeverityId || command.severityId !== effectiveSeverityId) {
        return this.failure("ValidationFailed", "Mức độ nghiêm trọng phải khớp với SLA Ngoài phạm vi đã được cấu hình.", {
          scope: "Severity",
          severityId: effectiveSeverityId,
        });
      }

      const updated = await this.store.update(command.ticketId, {
        status: "Triage",
        severityId: effectiveSeverityId,
        ticketType: command.ticketType.trim(),
        priority,
        ...(effectiveSlaSnapshot && !current.slaSnapshot ? { slaSnapshot: effectiveSlaSnapshot } : {}),
        version: nextTicketVersion(current),
      }, command.expectedVersion);

      let finalTicket = effectiveSlaSnapshot && !updated.slaSnapshot
        ? { ...updated, slaSnapshot: effectiveSlaSnapshot }
        : updated;
      let slaWarning: string | undefined;
      if (this.sla.startOutOfScope) {
        try {
          const started = await this.sla.startOutOfScope(updated, "Out of scope");
          if (started) {
            // Keep any historical deadline/state fields when an idempotent
            // gateway returns only the relation identity.
            finalTicket = {
              ...finalTicket,
              slaSnapshot: { ...(finalTicket.slaSnapshot || {}), ...started },
            };
          }
        } catch (error) {
          slaWarning = `Ticket ${updated.ticketCode} đã phân loại nhưng chưa đồng bộ được SLA Ngoài phạm vi.`;
          ticketDiagnosticWarn("[TKT_TRIAGE_OUT_OF_SCOPE_SLA_FAILED]", {
            ticketId: updated.id,
            ticketCode: updated.ticketCode,
            error,
          });
        }
      }

      await this.appendActivity(finalTicket.id, "Triage", command, current, finalTicket, `Triaged OutOfScope: Severity ${effectiveSeverityId}, Type ${command.ticketType}`);
      await this.notify(finalTicket.id, "Triaged", command.actor.userId);

      return slaWarning
        ? { ok: true, value: finalTicket, code: "CompletedWithWarnings", warning: slaWarning }
        : { ok: true, value: finalTicket };
    }

    try {
      await this.masterData.validateAndSnapshot({
        customerId: current.customerId,
        projectId: current.projectId,
        deviceId: current.deviceId,
        severityId: command.severityId,
        priority,
        ticketType: command.ticketType.trim(),
      });
    } catch (error) {
      const classification = classifyTicketMasterDataError(error);
      return this.failure(classification.code, error instanceof Error ? error.message : "Triage master data validation failed.", classification.context);
    }

    const reopenActivities = await this.store.listActivities?.(current.id) || [];
    const lastReopenedAt = reopenActivities
      .filter((activity) => activity.persistenceState === "Completed" &&
        parsePayload(activity.newValueJson)?.operationType === "Reopened")
      .reduce<Date | undefined>((latest, activity) =>
        !latest || activity.occurredAt > latest ? activity.occurredAt : latest, undefined);
    const slaOpenedAt = lastReopenedAt || current.createdAt;
    const candidate: ITicketReadModel = {
      ...current,
      createdAt: slaOpenedAt,
      status: "Triage",
      severityId: command.severityId,
      ticketType: command.ticketType.trim(),
      priority,
    };
    const slaValidator = this.sla as ITicketSlaGateway & {
      validateConfiguration?(ticket: ITicketReadModel): Promise<ITicketSlaSnapshot>;
    };
    if (!slaValidator.validateConfiguration) {
      return this.failure("NotConfigured", "SLA configuration preflight is not configured for Ticket triage.");
    }
    let preparedSlaSnapshot: ITicketSlaSnapshot;
    try {
      preparedSlaSnapshot = await slaValidator.validateConfiguration(candidate);
    } catch (error) {
      return this.failure("SlaNotConfigured", error instanceof Error ? error.message : "Unable to resolve SLA configuration.");
    }
    if (preparedSlaSnapshot.state === "NotConfigured" || !preparedSlaSnapshot.policyCode) {
      return this.failure("SlaNotConfigured", "Dự án chưa có SLA đã phát hành phù hợp với mức độ nghiêm trọng đã chọn.");
    }

    const updated = await this.store.update(command.ticketId, {
      status: "Triage",
      severityId: command.severityId,
      ticketType: command.ticketType.trim(),
      priority,
      slaSnapshot: preparedSlaSnapshot,
      version: nextTicketVersion(current),
    }, command.expectedVersion);

    let finalTicket = updated;
    let slaWarning: string | undefined;
    try {
      const startedSla = await this.sla.start({ ...updated, createdAt: slaOpenedAt });
      finalTicket = { ...updated, slaSnapshot: startedSla || preparedSlaSnapshot };
    } catch (error) {
      slaWarning = `Ticket ${updated.ticketCode} đã phân loại nhưng chưa khởi tạo được SLA.`;
      ticketDiagnosticWarn("[TKT_TRIAGE_SLA_START_FAILED]", {
        ticketId: updated.id,
        ticketCode: updated.ticketCode,
        error,
      });
    }

    await this.appendActivity(finalTicket.id, "Triage", command, current, finalTicket, `Triaged: Severity ${command.severityId}, Type ${command.ticketType}`);
    await this.notify(finalTicket.id, "Triaged", command.actor.userId);

    return slaWarning
      ? { ok: true, value: finalTicket, code: "CompletedWithWarnings", warning: slaWarning }
      : { ok: true, value: finalTicket };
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
    const isGenericStatusTransition =
      command.status === "InProgress" && (current.status === "Assigned" || current.status === "Waiting") ||
      command.status === "Waiting" && current.status === "InProgress";
    if (!isGenericStatusTransition) {
      return this.failure("TransitionConflict", "This status change must use its dedicated workflow command.");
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
    if (!isExpectedTicketVersion(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    const waitingTransition = command.status === "Waiting";
    const waitingPause = waitingTransition && Boolean(this.sla.approvePause && this.sla.rejectPause);
    if (waitingPause && (!current.severityId || current.slaSnapshot?.state === "NotConfigured" || current.slaSnapshot?.state === "Not Configured")) {
      return this.failure("SlaNotConfigured", "Không thể gửi yêu cầu chờ khi Ticket chưa có SLA khả dụng.");
    }
    const result = await this.slaTransitionCoordinator.execute({
      ticket: current,
      command,
      operationType: command.status === "Waiting" ? "StatusWaiting" : "StatusInProgress",
      activityType: "Status",
      actionCode: "ticket.status.update",
      targetStatus: command.status,
      waitingReason: command.waitingReason,
      changes: waitingPause ? {} : {
        status: command.status,
        waitingReason: waitingTransition ? command.waitingReason : undefined,
        firstResponseAt: !current.firstResponseAt ? command.occurredAt : current.firstResponseAt,
        version: nextTicketVersion(current),
      },
      slaStep: waitingTransition
        ? { kind: "pause", reason: command.waitingReason as string, note: command.reason }
        : current.status === "Waiting" && command.status === "InProgress"
          ? { kind: "resume" }
          : command.status === "InProgress" && !current.firstResponseAt
            ? { kind: "milestone", milestone: "FirstResponse" }
            : undefined,
    });
    if (!result.ok || !result.value) return result;
    try {
      await this.notify(
        result.value.id,
        waitingPause ? "PauseRequested" : "StatusChanged",
        command.actor.userId,
        waitingPause ? `${command.waitingReason}: ${command.reason || "Không có ghi chú"}` : undefined,
        waitingPause ? "waitApproval" : undefined,
      );
    } catch (error) {
      return { ...result, code: "CompletedWithWarnings", warning: `Ticket ${result.value.ticketCode} đã cập nhật nhưng chưa gửi được thông báo: ${error instanceof Error ? error.message : String(error)}` };
    }
    return result;
  }

  public async approveWaiting(command: IDecideTicketWaitingCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    if (current.status !== "InProgress") return this.failure("TransitionConflict", "Ticket phải đang xử lý để phê duyệt chuyển sang chờ.");
    if (!isExpectedTicketVersion(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    const pauseRequest = (await this.sla.get?.(current.id))?.pauseRequest;
    if (!pauseRequest || pauseRequest.status !== "PendingApproval") {
      return this.failure("TransitionConflict", "Ticket không có yêu cầu chuyển sang chờ đang chờ duyệt.");
    }
    const result = await this.slaTransitionCoordinator.execute({
      ticket: current,
      command,
      operationType: "ApproveWaiting",
      activityType: "Approval",
      actionCode: "ticket.status.update",
      targetStatus: "Waiting",
      waitingReason: pauseRequest.waitingReason,
      changes: {
        status: "Waiting",
        waitingReason: pauseRequest.waitingReason,
        version: nextTicketVersion(current),
      },
      slaStep: { kind: "approvePause", note: command.note },
    });
    if (result.ok && result.value) {
      try { await this.notify(result.value.id, "StatusChanged", command.actor.userId); } catch (_error) { /* persisted transition remains authoritative */ }
    }
    return result;
  }

  public async rejectWaiting(command: IDecideTicketWaitingCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    if (!command.note?.trim()) return this.failure("ValidationFailed", "Vui lòng nhập lý do từ chối.");
    if (!isExpectedTicketVersion(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    return this.slaTransitionCoordinator.execute({
      ticket: current,
      command,
      operationType: "RejectWaiting",
      activityType: "Approval",
      actionCode: "ticket.status.update",
      changes: { version: nextTicketVersion(current) },
      slaStep: { kind: "rejectPause", note: command.note.trim() },
    });
  }

  public async reconcilePendingSla(command: IReconcilePendingSlaCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    return this.slaTransitionCoordinator.reconcile(current, command, command.mode);
  }

  public async assign(command: IAssignTicketCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    return this.assignmentCoordinator.assign(command);
  }

 public async resolve(command: IResolveTicketCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    if (!(await this.isActionAllowed(command.actor, current, "ticket.resolve"))) return this.failure("Forbidden", "Actor cannot resolve this ticket.");
    const content = mergeResolutionContent(current, command);
    const decision = evaluateTktTransition({ current: current.status, target: "Resolved", hasResolution: !!content.resolution });
    if (!decision.allowed) return this.failure("TransitionConflict", decision.reason || "Resolution is not allowed.");
    if (!isExpectedTicketVersion(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    if (!Number.isInteger(command.closureFormResponseId) || command.closureFormResponseId <= 0) {
      return this.failure("ValidationFailed", "Closure form response is required before resolving the Ticket.");
    }
    if (!this.closureForm) {
      return this.failure("NotConfigured", "FRM closure form gateway is not configured.");
    }
    try {
      const context = createTicketDynamicFormContext(current, "Resolve");
      if (!context) return this.failure("ValidationFailed", "Ticket thiếu Customer hoặc Project snapshot để xác thực biểu mẫu.");
      const form = await this.closureForm.validate(command.ticketId, command.closureFormResponseId, context);
      if (!form.valid || form.responseId !== command.closureFormResponseId) return this.failure("ValidationFailed", "Closure form response is invalid.");
    } catch (error) {
      return this.failure("DependencyUnavailable", error instanceof Error ? error.message : "FRM response validation failed.");
    }
    const result = await this.slaTransitionCoordinator.execute({
      ticket: current,
      command,
      operationType: "Resolve",
      activityType: "Status",
      actionCode: "ticket.resolve",
      targetStatus: "Resolved",
      changes: {
        status: "Resolved",
        approvalStatus: "NotRequired",
        ...toPersistedResolutionChanges(content),
        closureFormResponseId: command.closureFormResponseId,
        resolvedAt: command.occurredAt,
        version: nextTicketVersion(current),
      },
      slaStep: { kind: "milestone", milestone: "Resolved" },
    });
    if (!result.ok || !result.value) return result;
    try { await this.notify(result.value.id, "Resolved", command.actor.userId); } catch (error) {
      return { ...result, code: "CompletedWithWarnings", warning: `Ticket ${result.value.ticketCode} đã resolve nhưng chưa gửi được thông báo: ${error instanceof Error ? error.message : String(error)}` };
    }
    return result;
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
    if (current.status !== "InProgress" && current.status !== "Resolved") return this.failure("TransitionConflict", "Only in-progress or resolved tickets can be closed directly; pending approval must be approved first.");
    if (!(await this.isActionAllowed(command.actor, current, "ticket.close"))) return this.failure("Forbidden", "Actor cannot close this ticket.");
    if (!isExpectedTicketVersion(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    const content = mergeResolutionContent(current, command);
    const decision = evaluateTktTransition({ current: current.status, target: "Closed", hasCompleteClosureContent: hasCompleteClosureContent(content) });
    if (!decision.allowed) return this.failure("TransitionConflict", decision.reason || "Closure is not allowed.");
    if (!Number.isInteger(command.formResponseId) || (command.formResponseId || 0) <= 0) {
      return this.failure("ValidationFailed", "Cần lưu biểu mẫu Close hợp lệ trước khi đóng Ticket.");
    }
    if (!this.closureForm) return this.failure("NotConfigured", "FRM workflow form gateway is not configured.");
    try {
      const context = createTicketDynamicFormContext(current, "Close");
      if (!context) return this.failure("ValidationFailed", "Ticket thiếu Customer hoặc Project snapshot để xác thực biểu mẫu.");
      const form = await this.closureForm.validate(current.id, command.formResponseId!, context);
      if (!form.valid || form.responseId !== command.formResponseId) return this.failure("ValidationFailed", "Biểu mẫu Close không hợp lệ.");
    } catch (error) {
      return this.failure("DependencyUnavailable", error instanceof Error ? error.message : "FRM response validation failed.");
    }
    const result = await this.slaTransitionCoordinator.execute({
      ticket: current,
      command,
      operationType: "Close",
      activityType: "Approval",
      actionCode: "ticket.close",
      targetStatus: "Closed",
      changes: {
        status: "Closed",
        approvalStatus: "NotRequired",
        ...toPersistedResolutionChanges(content),
        closureFormResponseId: command.formResponseId,
        ...(current.status === "InProgress" ? { resolvedAt: command.occurredAt } : {}),
        closedAt: command.occurredAt,
        version: nextTicketVersion(current),
      },
      slaStep: { kind: "milestone", milestone: "Closed" },
    });
    if (!result.ok || !result.value) return result;
    try { await this.notify(result.value.id, "Closed", command.actor.userId); } catch (error) {
      return { ...result, code: "CompletedWithWarnings", warning: `Ticket ${result.value.ticketCode} đã đóng nhưng chưa gửi được thông báo: ${error instanceof Error ? error.message : String(error)}` };
    }
    return result;
  }

  public async recordWorklog(command: IWorklogCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    if (!command.content.trim() || !Number.isFinite(command.durationMinutes) || command.durationMinutes < 0) return this.failure("ValidationFailed", "Worklog content and duration are required.");
    if (!(await this.isActionAllowed(command.actor, current, "ticket.worklog.add"))) return this.failure("Forbidden", "Actor cannot add worklog.");
    if (current.status !== "InProgress") return this.failure("TransitionConflict", "Worklog can only be added while the ticket is InProgress.");
    if (!isExpectedTicketVersion(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket version has changed.");

    const normalizedLinks = normalizeWorklogLinks(command.links);
    const validAttachments = validWorklogAttachments(command.attachments);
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
    const normalizedLinks = normalizeWorklogLinks(command.links);
    const validAttachments = validWorklogAttachments(command.attachments);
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
    const validAttachments = validWorklogAttachments(command.attachments);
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
    if (!isExpectedTicketVersion(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    const content = mergeResolutionContent(current, command);
    if (
      content.rootCause === normalizeResolutionText(current.rootCause) &&
      content.workaround === normalizeResolutionText(current.workaround) &&
      content.resolution === normalizeResolutionText(current.resolution)
    ) {
      return this.failure("ValidationFailed", "At least one resolution content field must change.");
    }
    const updated = await this.store.update(command.ticketId, {
      ...toPersistedResolutionChanges(content),
      version: nextTicketVersion(current),
    }, command.expectedVersion);
    await this.appendActivity(updated.id, "ResolutionContentUpdated", command, current, updated);
    return { ok: true, value: updated };
  }

  public async recordMilestone(command: IMilestoneCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    if (!(await this.isActionAllowed(command.actor, current, "ticket.milestone.record"))) return this.failure("Forbidden", "Actor cannot record milestone.");
    if (current.status !== "InProgress") return this.failure("TransitionConflict", "Milestones can only be recorded while the ticket is InProgress.");
    if (!isExpectedTicketVersion(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    const field = this.milestoneField(command.milestone);
    const result = await this.slaTransitionCoordinator.execute({
      ticket: current,
      command,
      operationType: command.milestone,
      activityType: "Status",
      actionCode: "ticket.milestone.record",
      changes: field && !current[field]
        ? { [field]: command.occurredAt, version: nextTicketVersion(current) }
        : {},
      slaStep: { kind: "milestone", milestone: command.milestone },
    });
    return result;
  }

  public async reopen(command: ITicketActionCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    return this.action(command, "InProgress", "Reopened", "ticket.reopen");
  }

  public async escalate(command: ITicketActionCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    if (!command.reason || !command.reason.trim()) return this.failure("ValidationFailed", "Escalation reason is required.");
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    if (!(await this.isActionAllowed(command.actor, current, "ticket.escalate"))) return this.failure("Forbidden", "Actor cannot escalate this ticket.");
    if (!isExpectedTicketVersion(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    if (!Number.isInteger(command.formResponseId) || (command.formResponseId || 0) <= 0) return this.failure("ValidationFailed", "Escalate form response is required before escalation.");
    if (!this.closureForm) return this.failure("NotConfigured", "FRM workflow form gateway is not configured.");
    try {
      const context = createTicketDynamicFormContext(current, "Escalate");
      if (!context) return this.failure("ValidationFailed", "Ticket thiếu Customer hoặc Project snapshot để xác thực biểu mẫu.");
      const form = await this.closureForm.validate(current.id, command.formResponseId!, context);
      if (!form.valid || form.responseId !== command.formResponseId) return this.failure("ValidationFailed", "Escalate form response is invalid.");
    } catch (error) {
      return this.failure("DependencyUnavailable", error instanceof Error ? error.message : "FRM response validation failed.");
    }
    const updated = await this.store.update(command.ticketId, {
      closureFormResponseId: command.formResponseId,
      version: nextTicketVersion(current),
    }, command.expectedVersion);
    await this.appendActivity(current.id, "Escalated", command, current, updated, command.reason.trim());
    await this.notify(current.id, "Escalated", command.actor.userId);
    return { ok: true, value: updated };
  }

  public async cancel(command: ITicketActionCommand): Promise<ITicketCommandResult<ITicketReadModel>> {
    if (!command.reason || !command.reason.trim()) return this.failure("ValidationFailed", "Cancellation reason is required.");
    return this.action(command, "Cancelled", "Cancelled", "ticket.cancel");
  }

  private async action(command: ITicketActionCommand, status: "New" | "InProgress" | "Cancelled" | undefined, eventType: "Reopened" | "Cancelled", actionCode: TicketPermissionActionCode): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    if (!(await this.isActionAllowed(command.actor, current, actionCode))) return this.failure("Forbidden", "Actor cannot perform this ticket action.");
    if (eventType === "Reopened" && current.status === "Cancelled" && (!current.assignedTeamId || !current.primaryAssigneeId)) {
      status = "New";
    }
    if (status) {
      const decision = evaluateTktTransition({ current: current.status, target: status, hasAssignedTeam: !!current.assignedTeamId, hasPrimaryAssignee: !!current.primaryAssigneeId });
      if (!decision.allowed) return this.failure("TransitionConflict", decision.reason || "Transition is not allowed.");
    }
    if (!isExpectedTicketVersion(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    if (!status) return { ok: true, value: current };
    const restartTerminalSla = eventType === "Reopened" && (current.status === "Cancelled" || current.status === "Closed");
    const result = await this.slaTransitionCoordinator.execute({
      ticket: current,
      command,
      operationType: eventType,
      activityType: "Status",
      actionCode,
      targetStatus: status,
      changes: {
        status,
        approvalStatus: status === "InProgress" ? "NotRequired" : current.approvalStatus,
        ...(restartTerminalSla ? {
          firstResponseAt: null,
          onsiteAt: null,
          workaroundAt: null,
          resolvedAt: null,
          closedAt: null,
          slaSnapshot: {
            policyCode: current.slaSnapshot?.policyCode,
            policyRevisionLabel: current.slaSnapshot?.policyRevisionLabel,
            policyVersion: current.slaSnapshot?.policyVersion,
            state: current.severityId ? "OnTrack" : "NotStarted",
          },
        } : {}),
        version: nextTicketVersion(current),
      },
      slaStep: { kind: "milestone", milestone: eventType === "Reopened" ? "Reopen" : "Cancel" },
    });
    if (!result.ok || !result.value) return result;
    try { await this.notify(result.value.id, eventType, command.actor.userId); } catch (error) {
      return { ...result, code: "CompletedWithWarnings", warning: `Ticket ${result.value.ticketCode} đã cập nhật nhưng chưa gửi được thông báo: ${error instanceof Error ? error.message : String(error)}` };
    }
    return result;
  }

  private async completeApproval(command: IApprovalCommand, approved: boolean): Promise<ITicketCommandResult<ITicketReadModel>> {
    const current = await this.store.getById(command.ticketId);
    if (!current) return this.failure("NotFound", `Ticket #${command.ticketId} was not found.`);
    if (current.status !== "PendingApproval") return this.failure("TransitionConflict", "Ticket is not pending approval.");
    const actionCode = approved ? "ticket.approve" : "ticket.reject_resolution";
    if (!(await this.isActionAllowed(command.actor, current, actionCode))) return this.failure("Forbidden", approved ? "Actor cannot approve this ticket." : "Actor cannot reject this resolution.");
    if (!isExpectedTicketVersion(current, command.expectedVersion)) return this.failure("ConcurrencyConflict", "Ticket version has changed.");
    if (approved) {
      if (!hasCompleteClosureContent(current)) {
        return this.failure("ValidationFailed", "Root cause, workaround and resolution are required before approving closure.");
      }
      if (!Number.isInteger(command.formResponseId) || (command.formResponseId || 0) <= 0) {
        return this.failure("ValidationFailed", "Cần lưu biểu mẫu Approve hợp lệ trước khi phê duyệt Ticket.");
      }
      if (!this.closureForm) return this.failure("NotConfigured", "FRM workflow form gateway is not configured.");
      try {
        const context = createTicketDynamicFormContext(current, "Approve");
        if (!context) return this.failure("ValidationFailed", "Ticket thiếu Customer hoặc Project snapshot để xác thực biểu mẫu.");
        const form = await this.closureForm.validate(current.id, command.formResponseId!, context);
        if (!form.valid || form.responseId !== command.formResponseId) return this.failure("ValidationFailed", "Biểu mẫu Approve không hợp lệ.");
      } catch (error) {
        return this.failure("DependencyUnavailable", error instanceof Error ? error.message : "FRM response validation failed.");
      }
    }
    if (approved) {
      const result = await this.slaTransitionCoordinator.execute({
        ticket: current,
        command,
        operationType: "ApproveClose",
        activityType: "Approval",
        actionCode,
        targetStatus: "Closed",
        changes: {
          status: "Closed",
          approvalStatus: "Approved",
          closureFormResponseId: command.formResponseId,
          closedAt: command.occurredAt,
          version: nextTicketVersion(current),
        },
        slaStep: { kind: "milestone", milestone: "Closed" },
      });
      if (!result.ok || !result.value) return result;
      try { await this.notify(result.value.id, "Closed", command.actor.userId); } catch (error) {
        return { ...result, code: "CompletedWithWarnings", warning: `Ticket ${result.value.ticketCode} đã duyệt nhưng chưa gửi được thông báo: ${error instanceof Error ? error.message : String(error)}` };
      }
      return result;
    }
    const updated = await this.store.update(command.ticketId, {
      status: "InProgress",
      approvalStatus: "Rejected",
      closureFormResponseId: current.closureFormResponseId,
      closedAt: current.closedAt,
      version: nextTicketVersion(current),
    }, command.expectedVersion);
    await this.appendActivity(updated.id, "RejectApproval", command, current, updated, command.reason);
    await this.notify(updated.id, "Rejected", command.actor.userId);
    return { ok: true, value: updated };
  }

  private notify(
    ticketId: number,
    eventType: TicketNotificationEventType,
    actorId: string,
    detail?: string,
    portalAction?: string,
  ): Promise<void> {
    return this.postCommitEffects.notify(ticketId, eventType, actorId, detail, portalAction);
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

  private async getActivity(ticketId: number, activityId: number): Promise<ITicketActivityRecord | undefined> {
    if (this.store.getActivity) return this.store.getActivity(ticketId, activityId);
    if (this.store.listActivities) {
      const records = await this.store.listActivities(ticketId);
      return records.find((record) => record.id === activityId);
    }
    return undefined;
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

  private failure<T>(
    code: NonNullable<ITicketCommandResult<T>["code"]>,
    message: string,
    context?: import("../contracts/ITicketContracts").ITicketCommandErrorContext,
  ): ITicketCommandResult<T> {
    return { ok: false, code, message, context };
  }
}

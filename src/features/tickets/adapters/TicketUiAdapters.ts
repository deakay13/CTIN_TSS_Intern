import type {
  ITicketCommandService,
  ITicketQueryService,
  ITicketActor,
  ITicketReadModel,
  ITicketScopeCorrectionInput,
  ITicketWorkflowCapabilities,
  ICreateTicketCommand,
  ITriageTicketCommand,
  IAssignTicketCommand,
  ITicketQueryInput,
  TktStatus,
  ITicketCommandErrorContext,
  TicketCommandErrorCode,
} from "../contracts/ITicketContracts";
import type {
  ITicketCatalogGateway,
  ITicketActivityRecord,
  ITicketActivityQuery,
  ITicketActivityAttachmentGateway,
  ITicketSlaReadGateway,
  ITicketSeverityOption,
  ITicketChannelOption,
  ITicketPriorityOption,
  ITicketTypeOption,
  ITicketAttachmentGateway,
  ITicketWorkflowFormGateway,
  ITicketStoredFormResponse,
  ITicketAccessGateway,
  ITicketRoutingGateway,
  ITicketSlaReadIssue,
  TicketSlaRelationState,
} from "../contracts/ITicketDependencyGateways";
import type { TicketEventType } from "@features/supportCore";
import { formatTicketTypeDisplay, isInvalidTicketSerial, ticketTypeAllowsMissingSerial } from "@features/supportCore";
import type { ITicketAuthorizationResource, ITicketRuntimeAccess } from "../contracts/TicketAuthorization";
import type { ITicketFormValues } from "../components/TicketForm/TicketForm";
import type {
  ITicketCustomerOption,
  ITicketDeviceOption,
  ITicketPriorityOption as IFormPriorityOption,
  ITicketSeverityOption as IFormSeverityOption,
  ITicketSupportProjectOption,
  ITicketTypeOption as IFormTypeOption,
} from "../components/TicketForm/TicketForm";
import type { ITicket } from "../models/ITicket";
import type { ITicketEvent } from "../models/ITicketEvent";
import type { ISharePointAttachment } from "@core/models";
import type { ITicketCreationDataSource } from "../pages/createPage/TicketCreatePage";
import type { ITicketQueueDataSource, ITicketQueueItem, TicketQueueKind } from "../viewmodels/useTicketListVM";
import type { ITicketDetailDataSource } from "../viewmodels/useTicketDetailVM";
import { ticketDiagnosticInfo, ticketDiagnosticWarn } from "../services/ticketDiagnostics";
import { toTicketUserMessage } from "../viewmodels/ticketUserMessage";
import {
  ticketAttachmentValidationMessage,
  validateTicketAttachment,
} from "../services/policies/TicketAttachmentPolicy";
import {
  mapCanonicalStatusToUiStatus,
  mapReadModelToQueueItem,
  mapReadModelToTicket,
} from "./TicketUiReadModelMapper";
import { getTicketAdapterErrorMessage, loadOperationalSla, relationFromSlaError } from "./TicketOperationalSlaLoader";
import {
  TICKET_PERMISSION_ACTION_CODES,
  type TicketPermissionActionCode,
} from "../contracts/TicketAuthorization";

export { mapCanonicalStatusToUiStatus, mapReadModelToQueueItem, mapReadModelToTicket } from "./TicketUiReadModelMapper";
export const dedupeTicketActivityRecords = (
  records: readonly ITicketActivityRecord[],
): readonly ITicketActivityRecord[] => {
  const seen = new Set<string>();
  return records.filter((record) => {
    const identity = record.idempotencyKey?.trim()
      ? `idempotency:${record.idempotencyKey.trim()}`
      : record.id
        ? `id:${record.id}`
        : undefined;
    if (!identity) return true;
    if (seen.has(identity)) {
      ticketDiagnosticWarn("[TKT_ACTIVITY_DUPLICATE_SUPPRESSED]", {
        activityId: record.id,
        idempotencyKey: record.idempotencyKey,
      });
      return false;
    }
    seen.add(identity);
    return true;
  });
};

export interface ITicketWorkflowCapabilitiesGateway {
  get(actor: ITicketActor, ticket: ITicketReadModel): Promise<Readonly<Record<string, boolean>>>;
  getMany?(actor: ITicketActor, tickets: readonly ITicketReadModel[]): Promise<readonly Readonly<Record<string, boolean>>[]>;
}

export interface ITicketSlaConfigurationPreview {
  readonly severityId?: number;
  readonly severityLevel?: string;
  readonly policyCode?: string;
  readonly policyRevisionLabel?: string;
  readonly state?: string;
  /** @deprecated Legacy preview field. */
  readonly slaCodeVersion?: string;
  /** @deprecated Compatibility projection derived from policyRevisionLabel. */
  readonly policyVersion?: number;
  /** Optional legacy duration; live SLA preview is represented by dueAt fields. */
  readonly responseMinutes?: number;
  readonly onsiteMinutes?: number;
  readonly workaroundMinutes?: number;
  readonly resolutionMinutes?: number;
  readonly responseDueAt?: Date;
  readonly onsiteDueAt?: Date;
  readonly workaroundDueAt?: Date;
  readonly resolutionDueAt?: Date;
}

export type TicketSlaConfigurationIssueCode =
  | "NoMapping"
  | "NotEffective"
  | "NotPublished"
  | "SeverityMismatch"
  | "PriorityConflict"
  | "MissingCalendar";

export interface ITicketProjectSlaCoverage {
  readonly projectId: number;
  /** Severity selected automatically from the active mapping, project default, or expired-project Out of scope policy. */
  readonly preferredSeverityId?: number;
  /** Severity inherited from the Project default SLA when no effective mapping exists. */
  readonly defaultSeverityId?: number;
  readonly severities: readonly {
    readonly id: number;
    readonly code: string;
    readonly level: string;
  }[];
  readonly issues: readonly {
    readonly severityId?: number;
    readonly code: TicketSlaConfigurationIssueCode;
    readonly message: string;
  }[];
}

export interface ITicketSlaConfigurationGateway {
  preview(input: { projectId: number; severityId: number; occurredAt?: Date }): Promise<ITicketSlaConfigurationPreview>;
  resolveOutOfScope?(input?: { occurredAt?: Date }): Promise<ITicketSlaConfigurationPreview>;
  getProjectCoverage(input: { projectId: number; occurredAt?: Date }): Promise<ITicketProjectSlaCoverage>;
}

/** Canonical UI integration boundary seam */
export interface ITicketUiRuntime {
  readonly commandService: ITicketCommandService;
  readonly queryService: ITicketQueryService;
  readonly catalogGateway: ITicketCatalogGateway;
  readonly routingGateway?: ITicketRoutingGateway;
  readonly actor: ITicketActor;
  readonly access?: ITicketRuntimeAccess;
  readonly accessGateway?: ITicketAccessGateway;
  readonly activityQuery?: ITicketActivityQuery;
  readonly activityAttachmentGateway?: ITicketActivityAttachmentGateway;
  readonly slaReadGateway?: ITicketSlaReadGateway;
  readonly capabilitiesGateway?: ITicketWorkflowCapabilitiesGateway;
  readonly attachmentGateway?: ITicketAttachmentGateway;
  readonly slaConfigurationGateway?: ITicketSlaConfigurationGateway;
  readonly idGenerator?: () => { correlationId: string; idempotencyKey: string };
  readonly closureFormGateway?: ITicketWorkflowFormGateway;
}

function mergeOperationalSla(
  readModel: ITicketReadModel,
  operational: NonNullable<ITicketReadModel["slaSnapshot"]>,
): ITicketReadModel {
  const historical = readModel.slaSnapshot;
  return {
    ...readModel,
    slaSnapshot: {
      ...operational,
      policyCode: historical?.policyCode || operational.policyCode,
      policyRevisionLabel: historical?.policyRevisionLabel || operational.policyRevisionLabel,
      policyVersion: historical?.policyVersion || operational.policyVersion,
      state: operational.state,
      responseDueAt: operational.responseDueAt,
      onsiteDueAt: operational.onsiteDueAt,
      workaroundDueAt: operational.workaroundDueAt,
      resolutionDueAt: operational.resolutionDueAt,
      pauseRequest: operational.pauseRequest,
      canApprovePause: operational.canApprovePause,
      canRejectPause: operational.canRejectPause,
    },
  };
}

const validateCreateAttachments = (attachments: ITicketFormValues["attachments"]): void => {
  for (const attachment of attachments || []) {
    const validationCode = validateTicketAttachment({
      name: attachment.name,
      file: attachment.file,
      size: attachment.size,
      contentType: attachment.file?.type,
    });
    if (validationCode) {
      const detail = attachment.errorMessage || ticketAttachmentValidationMessage(validationCode);
      throw new Error(`Tệp "${attachment.name}" không thể đính kèm: ${detail}.`);
    }
  }
};

/** Adapter for Create Ticket UI */
export class TicketCreateAdapter implements ITicketCreationDataSource {
  private static sequence = 1;
  private readonly createIdentityByPayload = new Map<string, { correlationId: string; idempotencyKey: string }>();
  private readonly inFlightCreates = new Map<string, Promise<ITicket>>();

  public constructor(private readonly runtime: ITicketUiRuntime) {}

  public async createTicket(values: ITicketFormValues): Promise<ITicket> {
    if (this.runtime.access && !this.runtime.access.canAction("ticket.create")) {
      throw new Error("TKT_PERMISSION_DENIED");
    }
    if (values.isOverride) {
      throw new Error("TKT_SCOPE_OVERRIDE_NOT_CONFIGURED");
    }
    const explicitScopeResolutionState = values.scopeResolutionState;
    const scopeResolutionState = explicitScopeResolutionState || (values.scopeStatus === "InScope" ? "Matched" : values.scopeStatus);
    const isOutOfScope = scopeResolutionState === "OutOfScope";
    const serial = values.serial?.trim() || "";
    const serialMayBeEmpty = !serial && ticketTypeAllowsMissingSerial(values.ticketType);
    // This adapter is the manual create boundary. Incident always needs a
    // serial, even when a caller has not populated the scope fields yet.
    if (!serial && !serialMayBeEmpty) {
      throw new Error("Vui lòng nhập và kiểm tra số sê-ri thiết bị.");
    }
    if (serial && isInvalidTicketSerial(serial)) {
      throw new Error("Số sê-ri không hợp lệ hoặc chưa được kiểm tra.");
    }
    const projectId = values.supportProjectId ?? values.projectId;
    if (isOutOfScope && (projectId !== undefined || values.deviceId !== undefined)) {
      throw new Error("Ticket ngoài phạm vi có thể gắn Khách hàng; Dự án và Thiết bị phải để trống ở bước tạo.");
    }
    if (!isOutOfScope && scopeResolutionState === "NeedsReview" && (values.supportProjectId ?? values.projectId) === undefined) {
      throw new Error("Vui lòng chọn Project liên kết trước khi tạo Ticket.");
    }
    if (!isOutOfScope && values.customerId === undefined) {
      throw new Error("Vui lòng chọn Customer hoặc hoàn tất tra cứu số sê-ri.");
    }
    if (!isOutOfScope && (projectId === undefined || projectId === null)) {
      throw new Error("Vui lòng chọn Project hoặc hoàn tất tra cứu số sê-ri.");
    }
    if (scopeResolutionState === "Corrected") {
      throw new Error("Ticket đã bổ sung phạm vi phải được cập nhật tại màn hình chi tiết, không tạo lại từ form mới.");
    }
    if (!isOutOfScope && (values.severityId === undefined || values.severityId === null)) {
      throw new Error("Vui lòng chọn Severity.");
    }
    if (!values.priority) {
      throw new Error("Vui lòng chọn Priority.");
    }
    if (!values.ticketType) {
      throw new Error("Vui lòng chọn loại phiếu.");
    }
    if (!values.summary?.trim()) {
      throw new Error("Vui lòng nhập tiêu đề yêu cầu.");
    }
    if (!values.description?.trim()) {
      throw new Error("Vui lòng nhập mô tả chi tiết.");
    }
    if (!values.requesterEmail?.trim() && !values.requesterName?.trim()) {
      throw new Error("Theo cấu hình SharePoint hiện tại, cần nhập email người yêu cầu.");
    }
    validateCreateAttachments(values.attachments);

    const payloadIdentity = JSON.stringify({
      subject: values.summary.trim(),
      description: values.description.trim(),
      source: values.source || "Portal",
      channelId: values.channelId,
      requesterEmail: values.requesterEmail.trim().toLowerCase(),
      requesterName: values.requesterName?.trim() || "",
      customerId: values.customerId,
      projectId,
      deviceId: values.deviceId,
      serialNumber: values.serial?.trim() || "",
      scopeStatus: values.scopeStatus,
      scopeResolutionState: explicitScopeResolutionState,
      creationContext: explicitScopeResolutionState ? "Manual" : undefined,
      severityId: values.severityId,
      priority: values.priority,
      ticketType: values.ticketType,
      assignedTeamId: values.assignedTeamId,
      primaryAssigneeId: values.primaryAssigneeId,
      assigneeRegion: values.assigneeRegion,
      attachments: (values.attachments || []).map((item) => ({ name: item.name, size: item.size })),
    });
    let identity = this.createIdentityByPayload.get(payloadIdentity);
    if (!identity) {
      if (this.runtime.idGenerator) {
        identity = this.runtime.idGenerator();
      } else {
        const seq = TicketCreateAdapter.sequence++;
        identity = { correlationId: `corr-${seq}`, idempotencyKey: `idemp-${seq}` };
      }
      this.createIdentityByPayload.set(payloadIdentity, identity);
    }

    const inFlight = this.inFlightCreates.get(payloadIdentity);
    if (inFlight) return inFlight;

    const createPromise = this.createTicketWithIdentity(values, payloadIdentity, identity);
    this.inFlightCreates.set(payloadIdentity, createPromise);
    try {
      return await createPromise;
    } finally {
      if (this.inFlightCreates.get(payloadIdentity) === createPromise) {
        this.inFlightCreates.delete(payloadIdentity);
      }
    }
  }

  private async createTicketWithIdentity(
    values: ITicketFormValues,
    payloadIdentity: string,
    identity: { correlationId: string; idempotencyKey: string },
  ): Promise<ITicket> {
    const projectId = values.supportProjectId ?? values.projectId;
    const scopeResolutionState = values.scopeResolutionState || (values.scopeStatus === "InScope" ? "Matched" : values.scopeStatus);
    const isOutOfScope = scopeResolutionState === "OutOfScope";

    const occurredAt = new Date();
    const command: ICreateTicketCommand = {
      actor: this.runtime.actor,
      occurredAt,
      correlationId: identity.correlationId,
      idempotencyKey: identity.idempotencyKey,
      subject: values.summary.trim(),
      description: values.description.trim(),
      source: values.source || "Portal",
      channelId: values.channelId,
      requesterEmail: values.requesterEmail?.trim() || "",
      requesterName: values.requesterName?.trim() || "",
      customerId: values.customerId,
      projectId: isOutOfScope ? undefined : projectId,
      deviceId: isOutOfScope ? undefined : values.deviceId,
      severityId: values.severityId,
      priority: values.priority,
      ticketType: values.ticketType,
      serialNumber: values.serial,
      scopeStatus: values.scopeStatus,
      scopeResolutionState,
      creationContext: "Manual",
    };

    const workflowStartedAt = Date.now();
    const result = await this.runtime.commandService.create(command);
    ticketDiagnosticInfo("[TKT_CREATE_WORKFLOW_PERFORMANCE]", JSON.stringify({
      stage: "create",
      durationMs: Date.now() - workflowStartedAt,
      correlationId: identity.correlationId,
    }));

    if (!result.ok || !result.value) {
      ticketDiagnosticWarn("[TKT_CREATE_COMMAND_FAILED]", {
        correlationId: identity.correlationId,
        code: result.code,
        context: result.context,
      });
      const errorMessage = result.message || `Lỗi tạo Ticket (${result.code || "ValidationFailed"})`;
      const error = new Error(errorMessage) as Error & {
        code?: TicketCommandErrorCode;
        ticketContext?: ITicketCommandErrorContext;
      };
      error.code = result.code;
      error.ticketContext = result.context;
      throw error;
    }

    let finalReadModel = result.value;
    const warnings = result.warning ? [result.warning] : [];
    if (scopeResolutionState !== "OutOfScope" || (values.assignedTeamId && values.primaryAssigneeId?.trim() && values.severityId)) {
      try {
        const triageStartedAt = Date.now();
        const triageResult = await this.runtime.commandService.triage({
          actor: this.runtime.actor,
          occurredAt,
          correlationId: `${identity.correlationId}:triage`,
          expectedVersion: result.value.version,
          ticketId: result.value.id,
          severityId: values.severityId as number,
          priority: values.priority as ITriageTicketCommand["priority"],
          ticketType: values.ticketType as string,
        });
        ticketDiagnosticInfo("[TKT_CREATE_WORKFLOW_PERFORMANCE]", JSON.stringify({
          stage: "triage",
          durationMs: Date.now() - triageStartedAt,
          correlationId: identity.correlationId,
        }));
        if (triageResult.ok && triageResult.value) {
          finalReadModel = triageResult.value;
          if (triageResult.warning) warnings.push(triageResult.warning);
        } else {
          ticketDiagnosticWarn("[TKT_TRIAGE_COMMAND_FAILED]", {
            correlationId: `${identity.correlationId}:triage`,
            code: triageResult.code,
            context: triageResult.context,
          });
          const triageError = new Error(triageResult.message || "Triage failed.") as Error & {
            code?: TicketCommandErrorCode;
            ticketContext?: ITicketCommandErrorContext;
          };
          triageError.code = triageResult.code;
          triageError.ticketContext = triageResult.context;
          warnings.push(`Ticket ${result.value.ticketCode} đã được tạo ở trạng thái New nhưng chưa thể tự động phân loại: ${toTicketUserMessage(triageError, "Không thể tự động phân loại phiếu yêu cầu.")}`);
        }
      } catch (error) {
        const commandError = error && typeof error === "object"
          ? error as { code?: TicketCommandErrorCode; ticketContext?: ITicketCommandErrorContext }
          : undefined;
        ticketDiagnosticWarn("[TKT_TRIAGE_COMMAND_THROWN]", {
          correlationId: `${identity.correlationId}:triage`,
          code: commandError?.code,
          context: commandError?.ticketContext,
        });
        warnings.push(`Ticket ${result.value.ticketCode} đã được tạo ở trạng thái New nhưng chưa thể tự động phân loại: ${toTicketUserMessage(error, "Không thể tự động phân loại phiếu yêu cầu.")}`);
      }
    }

    if (finalReadModel.status === "Triage" && values.assignedTeamId && values.primaryAssigneeId?.trim()) {
      try {
        const assignmentStartedAt = Date.now();
        const assignmentResult = await this.runtime.commandService.assign({
          actor: this.runtime.actor,
          occurredAt: new Date(),
          correlationId: `${identity.correlationId}:assign`,
          expectedVersion: finalReadModel.version,
          ticketId: finalReadModel.id,
          teamId: values.assignedTeamId,
          assigneeId: values.primaryAssigneeId.trim(),
          collaboratorIds: values.collaboratorIds || [],
          routingRegion: values.routingRegion,
          assigneeRegion: values.assigneeRegion,
          routingProjectKey: values.routingProjectKey,
          routingDomainKey: values.routingDomainKey,
          routingSpecializationKey: values.routingSpecializationKey,
          routingTechnologyKey: values.routingTechnologyKey,
        } as IAssignTicketCommand);
        ticketDiagnosticInfo("[TKT_CREATE_WORKFLOW_PERFORMANCE]", JSON.stringify({
          stage: "assignment",
          durationMs: Date.now() - assignmentStartedAt,
          correlationId: identity.correlationId,
        }));
        if (assignmentResult.ok && assignmentResult.value) {
          finalReadModel = assignmentResult.value;
          if (assignmentResult.warning) warnings.push(assignmentResult.warning);
        } else {
          warnings.push(`Ticket ${finalReadModel.ticketCode} đã được phân loại nhưng chưa thể tự động phân công: ${assignmentResult.message || "Không thể phân công nhân sự."}`);
        }
      } catch (error) {
        ticketDiagnosticWarn("[TKT_CREATE_ASSIGNMENT_FAILED]", { ticketId: finalReadModel.id, error });
        warnings.push(`Ticket ${finalReadModel.ticketCode} đã được phân loại nhưng chưa thể tự động phân công: ${toTicketUserMessage(error, "Không thể phân công nhân sự.")}`);
      }
    }

    const ticket = mapReadModelToTicket(finalReadModel);
    const ticketWithWarning = warnings.length
      ? { ...ticket, creationWarning: warnings.join(" ") }
      : ticket;
    const attachments = values.attachments || [];
    if (attachments.length === 0) {
      this.createIdentityByPayload.delete(payloadIdentity);
      return ticketWithWarning;
    }
    if (!this.runtime.attachmentGateway) {
      this.createIdentityByPayload.delete(payloadIdentity);
      return {
        ...ticketWithWarning,
        creationWarning: `${ticketWithWarning.creationWarning ? `${ticketWithWarning.creationWarning} ` : ""}Ticket đã tạo nhưng bộ lưu tệp đính kèm chưa được cấu hình.`,
      };
    }
    let uploaded: readonly ISharePointAttachment[] = [];
    try {
      uploaded = await Promise.all(attachments.map(async (attachment) => {
        if (!attachment.file) throw new Error(`Tệp "${attachment.name}" chưa có nội dung để tải lên.`);
        return this.runtime.attachmentGateway!.upload(ticket.id, attachment.name, attachment.file);
      }));
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      this.createIdentityByPayload.delete(payloadIdentity);
      return {
        ...ticketWithWarning,
        creationWarning: `${ticketWithWarning.creationWarning ? `${ticketWithWarning.creationWarning} ` : ""}Ticket đã tạo nhưng tải tệp đính kèm chưa hoàn tất: ${detail}`,
      };
    }
    this.createIdentityByPayload.delete(payloadIdentity);
    return { ...ticketWithWarning, attachments: uploaded };
  }
}

/** Catalog option mappers */
export function mapCatalogSeverities(options: readonly ITicketSeverityOption[]): readonly IFormSeverityOption[] {
  return options
    .filter((opt) => opt.isActive !== false)
    .map((opt) => ({
      id: opt.id,
      code: opt.code,
      label: opt.level || opt.code,
    }));
}

export function mapCatalogPriorities(options: readonly ITicketPriorityOption[]): readonly IFormPriorityOption[] {
  return options
    .filter((opt) => opt.isActive !== false)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((opt) => ({
      value: opt.code,
      label: opt.name,
    }));
}

export function mapCatalogTicketTypes(options: readonly ITicketTypeOption[]): readonly IFormTypeOption[] {
  return options
    .filter((opt) => opt.isActive !== false)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((opt) => ({
      value: opt.code,
      label: formatTicketTypeDisplay(opt.name) || opt.name,
    }));
}

/** Adapter for Ticket Catalog Data Loading */
export interface ITicketSerialResolution {
  readonly customerId: number;
  readonly projectId: number;
  readonly device: ITicketDeviceOption;
  readonly serialNumber: string;
  readonly projects: readonly ITicketSupportProjectOption[];
}

export class TicketCatalogAdapter {
  private readonly customerKeys = new Map<number, string>();

  public constructor(private readonly runtime: ITicketUiRuntime) {}

  public async loadTicketChannels(): Promise<readonly ITicketChannelOption[]> {
    if (!this.runtime.catalogGateway.getTicketChannels) {
      throw new Error("Danh mục kênh tiếp nhận chưa được cấu hình.");
    }
    return this.runtime.catalogGateway.getTicketChannels();
  }

  public async loadCustomers(): Promise<readonly ITicketCustomerOption[]> {
    return this.loadCustomersForAction(TICKET_PERMISSION_ACTION_CODES.create);
  }

  public async createCustomer(customer: {
    code: string;
    name: string;
    email?: string;
    phone?: string;
    region?: string;
  }): Promise<ITicketCustomerOption> {
    if (!this.runtime.catalogGateway.createCustomer) {
      throw new Error("Tạo mới khách hàng chưa được hỗ trợ trên nguồn dữ liệu hiện tại.");
    }
    const created = await this.runtime.catalogGateway.createCustomer(customer);
    const option: ITicketCustomerOption = {
      id: created.id,
      code: created.code,
      label: created.name || created.code,
      email: created.email,
      region: created.region,
    };
    this.customerKeys.set(option.id, option.code);
    return option;
  }

  public async loadRequesterEmailSuggestions(): Promise<readonly { email: string; displayName: string; customerCode?: string }[]> {
    if (!this.runtime.catalogGateway.getRequesterEmailSuggestions) return [];
    return this.runtime.catalogGateway.getRequesterEmailSuggestions();
  }

  public async saveRequesterEmailSuggestion(input: {
    email: string;
    displayName?: string;
    customerCode?: string;
  }): Promise<{ email: string; displayName: string; customerCode?: string }> {
    if (!this.runtime.catalogGateway.saveRequesterEmailSuggestion) {
      throw new Error("Lưu gợi ý Email chưa được hỗ trợ trên nguồn dữ liệu hiện tại.");
    }
    return this.runtime.catalogGateway.saveRequesterEmailSuggestion(input);
  }

  /**
   * Scope correction updates an existing Ticket and therefore uses the
   * ticket.status.update data scope instead of the create-ticket scope.
   */
  public async loadCustomersForScopeCorrection(): Promise<readonly ITicketCustomerOption[]> {
    return this.loadCustomersForAction(TICKET_PERMISSION_ACTION_CODES.statusUpdate);
  }

  private async loadCustomersForAction(actionCode: TicketPermissionActionCode): Promise<readonly ITicketCustomerOption[]> {
    const customers = await this.runtime.catalogGateway.getCustomers();
    const options = customers
      .filter((c) => c.isActive !== false)
      .map((c) => ({ id: c.id, code: c.code, label: c.name || c.code, email: c.email, region: c.region }));
    options.forEach((option) => this.customerKeys.set(option.id, option.code));
    return this.filterOptionsByAction(options, (option) => ({
      id: option.id,
      customerId: option.id,
      customerKey: option.code,
      createdByEmail: this.runtime.actor.email,
    }), actionCode);
  }

  public async loadProjects(customerId?: number): Promise<readonly ITicketSupportProjectOption[]> {
    return this.loadProjectsForAction(customerId, TICKET_PERMISSION_ACTION_CODES.create);
  }

  /** Scope correction must use the existing Ticket update permission scope. */
  public async loadProjectsForScopeCorrection(customerId?: number): Promise<readonly ITicketSupportProjectOption[]> {
    return this.loadProjectsForAction(customerId, TICKET_PERMISSION_ACTION_CODES.statusUpdate);
  }

  private async loadProjectsForAction(
    customerId: number | undefined,
    actionCode: TicketPermissionActionCode,
  ): Promise<readonly ITicketSupportProjectOption[]> {
    const projects = customerId === undefined && this.runtime.catalogGateway.getAllProjects
      ? await this.runtime.catalogGateway.getAllProjects()
      : await this.runtime.catalogGateway.getProjects(customerId || 0);
    const options = projects
      .map((p) => ({
        id: p.id,
        code: p.code,
        label: p.name && p.name !== p.code ? `${p.code} - ${p.name}` : p.code,
        customerId: p.customerId,
        region: p.region,
        serviceEndDate: p.serviceEndDate,
        isActive: p.isActive,
      }));
    return this.filterOptionsByAction(options, (option) => ({
      id: option.id,
      customerId: option.customerId,
      customerKey: option.customerId === undefined ? undefined : this.customerKeys.get(option.customerId),
      projectKey: option.code,
      createdByEmail: this.runtime.actor.email,
    }), actionCode);
  }

  private async filterOptionsByAction<T>(
    options: readonly T[],
    resourceFor: (option: T) => ITicketAuthorizationResource,
    actionCode: TicketPermissionActionCode,
  ): Promise<readonly T[]> {
    if (!this.runtime.access) return options;
    if (!this.runtime.access.canAction(actionCode)) return [];
    if (!this.runtime.accessGateway?.canPerform) return options;
    const allowed = await Promise.all(options.map((option) =>
      this.runtime.accessGateway!.canPerform!(this.runtime.actor, resourceFor(option), actionCode),
    ));
    return options.filter((_option, index) => allowed[index]);
  }

  public async loadDevices(projectId: number): Promise<readonly ITicketDeviceOption[]> {
    const devices = await this.runtime.catalogGateway.getDevices(projectId);
    return this.withSupportPeriods(projectId, this.mapDeviceOptions(devices));
  }

  public async loadDevicePage(
    projectId: number,
    keyword: string,
    nextLink?: string,
  ): Promise<{ options: readonly ITicketDeviceOption[]; nextLink?: string }> {
    if (this.runtime.catalogGateway.getDevicePage) {
      const page = await this.runtime.catalogGateway.getDevicePage(projectId, keyword, nextLink);
      return { options: await this.withSupportPeriods(projectId, this.mapDeviceOptions(page.items)), nextLink: page.nextLink };
    }

    const devices = await this.loadDevices(projectId);
    const normalizedKeyword = this.normalizeSearchText(keyword);
    const matching = normalizedKeyword
      ? devices.filter((device) => this.normalizeSearchText(`${device.label} ${device.serial || ""}`).includes(normalizedKeyword))
      : devices;
    const offset = Number(nextLink);
    const start = Number.isInteger(offset) && offset > 0 ? offset : 0;
    const options = matching.slice(start, start + 50);
    const nextOffset = start + options.length;
    return { options, nextLink: nextOffset < matching.length ? String(nextOffset) : undefined };
  }

  public async searchSerialOptions(serialPrefix: string): Promise<readonly ITicketDeviceOption[]> {
    const normalized = serialPrefix.trim();
    if (normalized.length < 3) return [];
    if (!this.runtime.catalogGateway.searchDevicesBySerial) {
      const exact = await this.runtime.catalogGateway.resolveDeviceBySerial(normalized);
      return exact ? [{
        id: exact.id,
        label: exact.name || exact.code,
        serial: exact.serialNumber,
        serialNumber: exact.serialNumber,
        supportEndAt: undefined,
      }] : [];
    }
    const devices = await this.runtime.catalogGateway.searchDevicesBySerial(normalized);
    return devices
      .filter((device) => device.isActive !== false)
      .map((device) => ({
        id: device.id,
        label: device.name || device.code,
        serial: device.serialNumber,
        serialNumber: device.serialNumber,
        supportEndAt: undefined,
      }));
  }

  public async resolveSerial(serialNumber: string): Promise<ITicketSerialResolution | undefined> {
    const resolved = await this.runtime.catalogGateway.resolveDeviceBySerial(serialNumber);
    if (!resolved) return undefined;
    const contextualDevices = await this.withSupportPeriods(resolved.projectId, [{ id: resolved.id, label: resolved.name || resolved.code, serial: resolved.serialNumber, serialNumber: resolved.serialNumber, supportProjectId: resolved.projectId, supportEndAt: resolved.supportEndAt }]);
    return {
      customerId: resolved.customerId,
      projectId: resolved.projectId,
      serialNumber: resolved.serialNumber,
      device: contextualDevices[0],
      projects: (resolved.projects || [{
        id: resolved.projectId,
        customerId: resolved.customerId,
        code: String(resolved.projectId),
      }]).map((project) => ({
        id: project.id,
        code: project.code,
        label: project.name && project.name !== project.code ? `${project.code} - ${project.name}` : project.code,
        customerId: project.customerId,
        serviceEndDate: project.serviceEndDate,
        isActive: project.isActive !== false,
      })),
    };
  }

  private async withSupportPeriods(projectId: number, devices: readonly ITicketDeviceOption[]): Promise<readonly ITicketDeviceOption[]> {
    if (!devices.length) return devices;
    if (!this.runtime.catalogGateway.getDeviceSupportPeriods) {
      throw new Error("Hệ thống chưa hỗ trợ đọc khoảng hỗ trợ theo Dự án / PO / Thiết bị.");
    }
    const periods = await this.runtime.catalogGateway.getDeviceSupportPeriods(projectId);
    return devices.map(device => ({
      ...device,
      supportEndAt: undefined,
      supportPeriods: periods.filter(period => period.deviceId === device.id),
      supportSource: "relation" as const,
    }));
  }

  private mapDeviceOptions(
    devices: readonly { id: number; projectId: number; code: string; name?: string; serialNumber: string; isActive: boolean; supportEndAt?: string }[],
  ): readonly ITicketDeviceOption[] {
    return devices
      .filter((device) => device.isActive !== false)
      .map((device) => ({
        id: device.id,
        label: device.name || device.code,
        serial: device.serialNumber,
        serialNumber: device.serialNumber,
        supportProjectId: device.projectId,
        supportEndAt: device.supportEndAt,
      }));
  }

  private normalizeSearchText(value: string): string {
    return value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toLowerCase()
      .trim();
  }

  public async loadSeverities(): Promise<readonly IFormSeverityOption[]> {
    const severities = await this.runtime.catalogGateway.getSeverities();
    return severities.map((severity) => ({
      id: severity.id,
      code: severity.code,
      label: severity.level || severity.code,
    }));
  }

  public async loadProjectSlaCoverage(projectId: number): Promise<ITicketProjectSlaCoverage> {
    if (!this.runtime.slaConfigurationGateway) {
      throw new Error("SLA configuration gateway is not configured for Ticket creation.");
    }
    return this.runtime.slaConfigurationGateway.getProjectCoverage({ projectId });
  }

  public async loadPriorities(): Promise<readonly IFormPriorityOption[]> {
    const priorities = await this.runtime.catalogGateway.getPriorities();
    return mapCatalogPriorities(priorities);
  }

  public async loadTicketTypes(): Promise<readonly IFormTypeOption[]> {
    const types = await this.runtime.catalogGateway.getTicketTypes();
    return mapCatalogTicketTypes(types);
  }

  public async loadSupportTeams(): Promise<readonly { value: string; label: string }[]> {
    if (this.runtime.catalogGateway.getSupportTeams) {
      return this.runtime.catalogGateway.getSupportTeams();
    }
    return [];
  }

  public async resolveSlaConfiguration(projectId: number, severityId: number): Promise<ITicketSlaConfigurationPreview> {
    if (!this.runtime.slaConfigurationGateway) {
      throw new Error("SLA configuration gateway is not configured for Ticket creation.");
    }
    return this.runtime.slaConfigurationGateway.preview({ projectId, severityId });
  }

  public async resolveOutOfScopeSla(): Promise<ITicketSlaConfigurationPreview> {
    if (!this.runtime.slaConfigurationGateway?.resolveOutOfScope) {
      throw new Error("SLA Ngoài phạm vi chưa được cấu hình cho Ticket.");
    }
    return this.runtime.slaConfigurationGateway.resolveOutOfScope({ occurredAt: new Date() });
  }

  public async loadTeamMembers(teamId?: number): Promise<readonly {
    userId: string;
    userName: string;
    userEmail: string;
    roleInTeam?: string;
    activeTicketCount: number;
    waitingTicketCount: number;
    slaRiskCount: number;
    totalOpenTickets: number;
    teamId: number;
    isActive: boolean;
  }[]> {
    const gateway = this.runtime.catalogGateway as ITicketCatalogGateway & {
      getTeamMembers?: (selectedTeamId?: number) => Promise<readonly {
        userId: string;
        userName: string;
        userEmail: string;
        roleInTeam?: string;
        activeTicketCount: number;
        waitingTicketCount: number;
        slaRiskCount: number;
        totalOpenTickets: number;
        teamId: number;
        isActive: boolean;
      }[]>;
    };
    return gateway.getTeamMembers ? gateway.getTeamMembers(teamId) : [];
  }
}

/** Adapter for Ticket Queue UI */
export class TicketQueueAdapter implements ITicketQueueDataSource {
  public constructor(private readonly runtime: ITicketUiRuntime) {}

  public async loadQueue(
    _access?: unknown,
    queueKind: TicketQueueKind = "in_progress",
    options?: {
      teamId?: number;
      search?: string;
      status?: TktStatus | readonly TktStatus[];
      priority?: string;
      ticketType?: string;
      region?: string;
      assigneeId?: string;
      requesterEmail?: string;
      createdFrom?: Date;
      createdTo?: Date;
      pageSize?: number;
      pageNumber?: number;
      continuationToken?: string;
      slaState?: string;
    },
  ): Promise<import("../viewmodels/useTicketListVM").ITicketQueuePage> {
    const startedAt = Date.now();
    let fallbackSlaCount = 0;
    const queueStatus = queueKind === "in_progress"
      ? ["New", "Triage", "Assigned", "InProgress"] as TktStatus[]
      : queueKind === "resolved"
        ? "Resolved" as TktStatus
        : queueKind === "waiting"
          ? ["Waiting", "PendingApproval"] as TktStatus[]
          : queueKind === "cancelled"
            ? "Cancelled" as TktStatus
            : queueKind === "closed"
              ? "Closed" as TktStatus
              : queueKind === "active"
                ? ["New", "Triage", "Assigned", "InProgress", "Waiting", "Resolved", "PendingApproval"] as TktStatus[]
                : queueKind === "pending_approval"
                  ? "PendingApproval" as TktStatus
                  : undefined;
    const queryInput: ITicketQueryInput = {
      search: options?.search,
      status: options?.status || queueStatus,
      pageSize: options?.pageSize,
      continuationToken: options?.continuationToken,
      assignedTeamId: options?.teamId,
      priority: options?.priority,
      ticketType: options?.ticketType,
      region: options?.region,
      assigneeId: options?.assigneeId,
      requesterEmail: options?.requesterEmail,
      createdFrom: options?.createdFrom,
      createdTo: options?.createdTo,
      slaState: queueKind === "sla_risk" ? (options?.slaState || "Risk") : options?.slaState,
    };

    const page =
      queueKind === "my_tickets"
        ? await this.runtime.queryService.getMyTickets(this.runtime.actor, queryInput)
        : await this.runtime.queryService.getTeamQueue(this.runtime.actor, options?.teamId, queryInput);

    const ticketIds = page.items.map((item) => item.id);
    fallbackSlaCount = ticketIds.length;
    let operationalSlas = new Map<number, NonNullable<ITicketReadModel["slaSnapshot"]>>();
    let slaIssues = new Map<number, ITicketSlaReadIssue>();
    if (ticketIds.length && this.runtime.slaReadGateway?.getMany) {
      try {
        const batchResult = await this.runtime.slaReadGateway.getMany(ticketIds);
        operationalSlas = new Map(batchResult.snapshots);
        slaIssues = new Map(batchResult.issues);
      } catch (error) {
        const message = getTicketAdapterErrorMessage(error);
        ticketIds.forEach((ticketId) => slaIssues.set(ticketId, { state: "Unavailable", message }));
        ticketDiagnosticWarn("[TKT_SLA_CONFIGURATION_BATCH]", { ticketCount: ticketIds.length, message });
      }
    }
    const preparedItems = await Promise.all(page.items.map(async (readModel) => {
      let operational = operationalSlas.get(readModel.id);
      let issue = slaIssues.get(readModel.id);
      if (!this.runtime.slaReadGateway) {
        issue = { state: "Unavailable", message: "SLA read gateway is not configured." };
      } else if (!this.runtime.slaReadGateway.getMany) {
        try {
          operational = await this.runtime.slaReadGateway.get(readModel.id) || undefined;
          if (!operational) issue = { state: "Missing", message: `Ticket #${readModel.id} has no TSS_TicketSLA row.` };
        }
        catch (error) {
          const relation = relationFromSlaError(error);
          issue = relation;
          ticketDiagnosticWarn("[TKT_SLA_CONFIGURATION]", { ticketId: readModel.id, message: relation.message });
        }
      }
      if (!operational && !issue) {
        issue = { state: "Missing", message: `Ticket #${readModel.id} has no TSS_TicketSLA row.` };
      }
      const current = operational ? mergeOperationalSla(readModel, operational) : readModel;
      const relationState: TicketSlaRelationState = operational ? "Linked" : issue?.state || "Missing";
      const queueItem = mapReadModelToQueueItem(current);
      return {
        readModel: current,
        ...queueItem,
        slaState: relationState === "Linked" ? queueItem.slaState : undefined,
        slaConfigurationError: relationState === "Invalid" ? issue?.message : undefined,
        slaRelationState: relationState,
        slaRelationMessage: issue?.message,
      };
    }));
    const batchCapabilities = this.runtime.capabilitiesGateway?.getMany
      ? await this.runtime.capabilitiesGateway.getMany(this.runtime.actor, preparedItems.map((item) => item.readModel))
      : undefined;
    let items = await Promise.all(preparedItems.map(async (item, index) => ({
      ...item,
      workflowCapabilities: batchCapabilities?.[index] || await getWorkflowCapabilities(this.runtime, item.readModel),
    })));

    if (queueKind === "sla_risk") {
      items = items.filter(
        (item) =>
          item.slaState === "AtRisk" ||
          item.slaState === "Breached",
      );
    } else if (queueKind === "pending_approval") {
      items = items.filter((item) => (item.status as string) === "PendingApproval");
    }

    ticketDiagnosticInfo("[TKT_QUEUE_PERFORMANCE]", JSON.stringify({
      queueKind,
      renderedItemCount: items.length,
      fallbackSlaCount,
      durationMs: Date.now() - startedAt,
    }));

    return {
      items,
      pageNumber: options?.pageNumber || page.page,
      pageSize: page.pageSize,
      hasNextPage: page.hasNextPage,
      continuationToken: page.continuationToken,
      dataQualityIssueCount: page.dataQualityIssueCount,
    };
  }

  public async loadCounts(
    _access?: unknown,
    filters?: import("../viewmodels/useTicketListVM").ITicketListServerFilters,
    forceRefresh = false,
  ): Promise<import("../viewmodels/useTicketListVM").ITicketQueueCounts> {
    return this.runtime.queryService.getQueueCounts(this.runtime.actor, filters, forceRefresh);
  }

  public async loadTicketForAction(ticketId: number): Promise<ITicketQueueItem | undefined> {
    const [readModel, routingContext] = await Promise.all([
      this.runtime.queryService.getDetail(ticketId, this.runtime.actor),
      loadLatestAssignmentRoutingContext(this.runtime, ticketId),
    ]);
    if (!readModel) return undefined;
    const enrichedReadModel = routingContext ? { ...readModel, ...routingContext } : readModel;
    const relation = await loadOperationalSla(this.runtime.slaReadGateway, enrichedReadModel);
    const current = relation.snapshot ? mergeOperationalSla(enrichedReadModel, relation.snapshot) : enrichedReadModel;
    const queueItem = mapReadModelToQueueItem(current);
    return {
      ...queueItem,
      slaState: relation.state === "Linked" ? queueItem.slaState : undefined,
      slaRelationState: relation.state,
      slaRelationMessage: relation.message,
      slaConfigurationError: relation.state === "Invalid" ? relation.message : undefined,
      workflowCapabilities: await getWorkflowCapabilities(this.runtime, current),
    };
  }

}

/** Adapter for Ticket Detail UI */
export class TicketDetailAdapter implements ITicketDetailDataSource {
  private readonly detailRequests = new Map<number, Promise<ITicketReadModel | undefined>>();

  public constructor(private readonly runtime: ITicketUiRuntime) {}

  public async loadTicket(ticketId: number): Promise<ITicket | undefined> {
    const [readModel, routingContext] = await Promise.all([
      this.loadReadModel(ticketId),
      loadLatestAssignmentRoutingContext(this.runtime, ticketId),
    ]);
    if (!readModel) return undefined;
    const enrichedReadModel = routingContext ? { ...readModel, ...routingContext } : readModel;
    const [slaRelation, attachments] = await Promise.all([
      loadOperationalSla(this.runtime.slaReadGateway, enrichedReadModel),
      this.runtime.attachmentGateway
        ? this.runtime.attachmentGateway.list(enrichedReadModel.id)
        : Promise.resolve(undefined),
    ]);
    const current = slaRelation.snapshot ? mergeOperationalSla(enrichedReadModel, slaRelation.snapshot) : enrichedReadModel;
    const ticket = {
      ...mapReadModelToTicket(current),
      slaRelationState: slaRelation.state,
      slaRelationMessage: slaRelation.message,
    };
    return attachments ? { ...ticket, attachments } : ticket;
  }

  public async loadEvents(ticketId: number): Promise<readonly ITicketEvent[]> {
    // Resource-level ticket.read is enforced before exposing activity data.
    if (typeof this.runtime.queryService.getDetail === "function" && !await this.loadReadModel(ticketId)) return [];
    if (!this.runtime.activityQuery) {
      return [];
    }
    const loadedRecords = this.runtime.activityQuery.listPage
      ? await this.loadAllActivityPages(ticketId)
      : await this.runtime.activityQuery.list(ticketId);
    const records = dedupeTicketActivityRecords(loadedRecords);
    const attachmentsByActivityId = new Map<number, readonly ISharePointAttachment[]>();
    if (this.runtime.activityAttachmentGateway) {
      const attachmentRecords = records.filter((record) =>
        (record.type === "Worklog" || record.type === "WorklogCorrection") && record.id,
      );
      for (let index = 0; index < attachmentRecords.length; index += 6) {
        const batch = attachmentRecords.slice(index, index + 6);
        const loaded = await Promise.all(batch.map(async (record) => {
          try {
            return {
              id: record.id as number,
              attachments: await this.runtime.activityAttachmentGateway!.list(record.id as number),
            };
          } catch (error) {
            ticketDiagnosticWarn("[TKT_WORKLOG_ATTACHMENT_LIST_FAILED]", { activityId: record.id, error });
            return { id: record.id as number, attachments: [] as readonly ISharePointAttachment[] };
          }
        }));
        loaded.forEach((item) => attachmentsByActivityId.set(item.id, item.attachments));
      }
    }
    return records.map((record) => ({
      id: record.id,
      ticketId,
      type: this.mapActivityType(record.type),
      activityType: record.type,
      actor: {
        email: record.actorId,
        displayName: record.actorId,
      },
      occurredAt: record.occurredAt instanceof Date ? record.occurredAt : new Date(record.occurredAt),
      links: record.links,
      attachments: record.id ? attachmentsByActivityId.get(record.id) : undefined,
      persistenceState: record.persistenceState,
      correctionOfActivityId: record.correctionOfActivityId,
      correctionReason: record.correctionReason,
      changes: {
        content: record.content,
        durationMinutes: record.durationMinutes,
        activityType: record.type,
        links: record.links,
        attachments: record.id ? attachmentsByActivityId.get(record.id) : undefined,
        persistenceState: record.persistenceState,
        correctionOfActivityId: record.correctionOfActivityId,
        correctionReason: record.correctionReason,
        previousValue: parseActivityJson(record.previousValueJson),
        newValue: parseActivityJson(record.newValueJson),
      },
    }));
  }

  public reconcilePendingSla(ticketId: number, mode: import("../contracts/ITicketContracts").TicketSlaReconcileMode): Promise<import("../contracts/ITicketContracts").ITicketCommandResult<ITicketReadModel>> {
    return this.runtime.commandService.reconcilePendingSla({
      ticketId,
      mode,
      actor: this.runtime.actor,
      occurredAt: new Date(),
      correlationId: `ticket-sla-reconcile:${ticketId}:${Date.now()}`,
    });
  }

  public correctScope(
    ticketId: number,
    input: ITicketScopeCorrectionInput,
    expectedVersion?: string,
  ): Promise<import("../contracts/ITicketContracts").ITicketCommandResult<ITicketReadModel>> {
    return this.runtime.commandService.correctScope({
      ticketId,
      ...input,
      actor: this.runtime.actor,
      occurredAt: new Date(),
      expectedVersion,
      correlationId: `ticket-scope-correction:${ticketId}:${Date.now()}`,
    });
  }

  private async loadAllActivityPages(ticketId: number): Promise<readonly ITicketActivityRecord[]> {
    if (!this.runtime.activityQuery?.listPage) return [];
    const records: ITicketActivityRecord[] = [];
    const visited = new Set<string>();
    let continuationToken: string | undefined;
    do {
      const page = await this.runtime.activityQuery.listPage(ticketId, 200, continuationToken);
      records.push(...page.items);
      if (page.continuationToken) {
        if (visited.has(page.continuationToken)) throw new Error("Ticket activity continuation repeated.");
        visited.add(page.continuationToken);
      }
      continuationToken = page.continuationToken;
    } while (continuationToken);
    return records;
  }

  public async loadFormResponse(
    ticketId: number,
    responseId: number,
  ): Promise<ITicketStoredFormResponse | undefined> {
    const readModel = await this.loadReadModel(ticketId);
    if (!readModel || readModel.closureFormResponseId !== responseId) return undefined;
    const gateway = this.runtime.closureFormGateway;
    if (!gateway?.getResponse) return undefined;
    return gateway.getResponse(ticketId, responseId);
  }

  private mapActivityType(activityType: string): TicketEventType {
    switch (activityType) {
      case "Created": return "Created";
      case "Triage":
      case "Triaged": return "Triaged";
      case "Assign":
      case "Assigned": return "Assigned";
      case "Escalate":
      case "Escalated": return "Escalated";
      case "Resolve":
      case "Resolved": return "Resolved";
      case "Close":
      case "Closed": return "Closed";
      case "Cancel":
      case "Cancelled": return "Cancelled";
      case "Status":
      case "StatusChanged":
      case "Start":
      case "Waiting":
      case "Resume":
      case "Reopen":
      case "Worklog":
      case "Approval":
      case "Approve":
      case "Reject": return "StatusChanged";
      case "Communication": return "CustomerUpdated";
      case "MetadataUpdated": return "CustomerUpdated";
      default: return "StatusChanged";
    }
  }

  public async loadWorkflowCapabilities(ticketId: number): Promise<Readonly<Record<string, boolean>> | undefined> {
    const readModel = await this.loadReadModel(ticketId);
    if (!readModel) return undefined;
    return (await getWorkflowCapabilities(this.runtime, readModel)) as unknown as Readonly<Record<string, boolean>>;
  }

  private async loadReadModel(ticketId: number): Promise<ITicketReadModel | undefined> {
    const inFlight = this.detailRequests.get(ticketId);
    if (inFlight) return inFlight;
    const request = this.runtime.queryService.getDetail(ticketId, this.runtime.actor);
    this.detailRequests.set(ticketId, request);
    try {
      return await request;
    } finally {
      this.detailRequests.delete(ticketId);
    }
  }
}

function parseActivityJson(value?: string): unknown {
  if (!value) return undefined;
  try {
    return JSON.parse(value);
  } catch (error) {
    throw new Error(`Invalid persisted Ticket activity JSON: ${error instanceof Error ? error.message : String(error)}`);
  }
}

type AssignmentRoutingContext = Pick<ITicketReadModel, "domainKey" | "specializationKey" | "technologyKey">;

async function loadLatestAssignmentRoutingContext(
  runtime: ITicketUiRuntime,
  ticketId: number,
): Promise<AssignmentRoutingContext | undefined> {
  if (!runtime.activityQuery) return undefined;
  try {
    const records = runtime.activityQuery.listPage
      ? (await runtime.activityQuery.listPage(ticketId, 200)).items
      : await runtime.activityQuery.list(ticketId, 1, 200);
    const assignment = records
      .filter((record) => record.type === "Assign")
      .sort((left, right) => right.occurredAt.getTime() - left.occurredAt.getTime())
      .map((record) => {
        try {
          return parseActivityJson(record.newValueJson);
        } catch (_error) {
          return undefined;
        }
      })
      .map((value) => {
        if (!value || typeof value !== "object") return undefined;
        const payload = value as Record<string, unknown>;
        const nested = payload.assignment && typeof payload.assignment === "object"
          ? payload.assignment as Record<string, unknown>
          : payload;
        const context = nested.routingContext;
        if (!context || typeof context !== "object") return undefined;
        const routing = context as Record<string, unknown>;
        const result = {
          domainKey: typeof routing.domainKey === "string" ? routing.domainKey : undefined,
          specializationKey: typeof routing.specializationKey === "string" ? routing.specializationKey : undefined,
          technologyKey: typeof routing.technologyKey === "string" ? routing.technologyKey : undefined,
        };
        return result.domainKey || result.specializationKey || result.technologyKey ? result : undefined;
      })
      .find(Boolean);
    return assignment;
  } catch (_error) {
    return undefined;
  }
}

/** Capability Gating Adapter per-Ticket (Fail-Closed Security) */
export async function getWorkflowCapabilities(
  runtime: ITicketUiRuntime,
  ticket?: ITicketReadModel,
): Promise<ITicketWorkflowCapabilities> {
  const FAIL_CLOSED_CAPABILITIES: ITicketWorkflowCapabilities = {
    canTriage: false,
    canAssign: false,
    canWork: false,
    canWait: false,
    canResolve: false,
    canApprove: false,
    canReject: false,
    canClose: false,
    canReopen: false,
    canCancel: false,
    canEscalate: false,
    canWorklog: false,
    canMilestone: false,
    canUpdateResolutionContent: false,
    canCorrectWorklog: false,
    canCorrectScope: false,
    canApprovePause: false,
    canRejectPause: false,
  };

  if (!runtime.capabilitiesGateway || !ticket) {
    return FAIL_CLOSED_CAPABILITIES;
  }

  const caps = await runtime.capabilitiesGateway.get(runtime.actor, ticket);
  return {
    canTriage: Boolean(caps.canTriage),
    canAssign: Boolean(caps.canAssign),
    canWork: Boolean(caps.canWork),
    canWait: Boolean(caps.canWait),
    canResolve: Boolean(caps.canResolve),
    canApprove: Boolean(caps.canApprove),
    canReject: Boolean(caps.canReject),
    canClose: Boolean(caps.canClose),
    canReopen: Boolean(caps.canReopen),
    canCancel: Boolean(caps.canCancel),
    canEscalate: Boolean(caps.canEscalate),
    canWorklog: Boolean(caps.canWorklog),
    canMilestone: Boolean(caps.canMilestone),
    canUpdateResolutionContent: Boolean(caps.canUpdateResolutionContent),
    canCorrectWorklog: Boolean(caps.canCorrectWorklog),
    canCorrectScope: Boolean(caps.canCorrectScope),
    canApprovePause: Boolean(caps.canApprovePause),
    canRejectPause: Boolean(caps.canRejectPause),
  } as ITicketWorkflowCapabilities;
}

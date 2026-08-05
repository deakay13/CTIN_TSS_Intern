import type {
  ITicketCommandService,
  ITicketQueryService,
  ITicketActor,
  ITicketReadModel,
  ITicketWorkflowCapabilities,
  ICreateTicketCommand,
  ITicketQueryInput,
  TktStatus,
} from "../contracts/ITicketContracts";
import type {
  ITicketCatalogGateway,
  ITicketActivityQuery,
  ITicketSlaReadGateway,
  ITicketSeverityOption,
  ITicketPriorityOption,
  ITicketTypeOption,
} from "../contracts/ITicketDependencyGateways";
import type { SlaState, TicketSource, TicketStatus } from "@features/supportCore";
import type { ISupportAccess } from "@features/supportAccess";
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
import type { ITicketCreationDataSource } from "../pages/createPage/TicketCreatePage";
import type { ITicketQueueDataSource, ITicketQueueItem, TicketQueueKind } from "../viewmodels/useTicketListVM";
import type { ITicketDetailDataSource } from "../viewmodels/useTicketDetailVM";

export interface ITicketWorkflowCapabilitiesGateway {
  get(actor: ITicketActor, ticket: ITicketReadModel): Promise<Readonly<Record<string, boolean>>>;
}

/** Canonical UI integration boundary seam */
export interface ITicketUiRuntime {
  readonly commandService: ITicketCommandService;
  readonly queryService: ITicketQueryService;
  readonly catalogGateway: ITicketCatalogGateway;
  readonly actor: ITicketActor;
  readonly activityQuery?: ITicketActivityQuery;
  readonly slaReadGateway?: ITicketSlaReadGateway;
  readonly capabilitiesGateway?: ITicketWorkflowCapabilitiesGateway;
  readonly idGenerator?: () => { correlationId: string; idempotencyKey: string };
}

/** Explicit & safe status mapping from Canonical TktStatus to UI TicketStatus */
export function mapCanonicalStatusToUiStatus(status: TktStatus): TicketStatus {
  switch (status) {
    case "New":
      return "New";
    case "Triage":
      return "Triaged";
    case "Assigned":
      return "Assigned";
    case "InProgress":
      return "InProgress";
    case "Waiting":
      return "PendingCustomer";
    case "Resolved":
    case "PendingApproval":
      return "Resolved";
    case "Closed":
      return "Closed";
    case "Cancelled":
      return "Cancelled";
    default:
      return "New";
  }
}

/** Map ITicketReadModel from canonical service to legacy ITicket presentation model */
export function mapReadModelToTicket(readModel: ITicketReadModel): ITicket {
  return {
    id: readModel.id,
    ticketNumber: readModel.ticketCode,
    source: (readModel.source as TicketSource) || "Portal",
    status: mapCanonicalStatusToUiStatus(readModel.status),
    region: undefined,
    summary: readModel.subject,
    description: readModel.description,
    requesterEmail: readModel.requesterEmail || "",
    requesterName: readModel.requesterName,
    severityId: readModel.severityId,
    supportProjectId: readModel.projectId,
    customerId: readModel.customerId,
    assetId: readModel.deviceId,
    priority: readModel.priority,
    ticketType: readModel.ticketType,
    serialNumber: readModel.serialNumber,
    resolutionSummary: readModel.resolutionSummary,
    assigneeEmail: readModel.primaryAssigneeId,
    assignedTeamId: readModel.assignedTeamId,
    waitingReason: readModel.waitingReason,
    customerSnapshot: readModel.customerSnapshot,
    projectSnapshot: readModel.projectSnapshot,
    deviceSnapshot: readModel.deviceSnapshot,
    slaSnapshot: readModel.slaSnapshot,
    version: readModel.version,
  };
}

/** Map ITicketReadModel to ITicketQueueItem without hardcoded mock fallbacks */
export function mapReadModelToQueueItem(readModel: ITicketReadModel): ITicketQueueItem {
  const ticket = mapReadModelToTicket(readModel);
  const slaState = readModel.slaSnapshot?.state
    ? (readModel.slaSnapshot.state as SlaState)
    : undefined;
  return {
    ...ticket,
    slaState,
    slaElapsedPercent: undefined,
  };
}

/** Adapter for Create Ticket UI */
export class TicketCreateAdapter implements ITicketCreationDataSource {
  private static sequence = 1;

  public constructor(private readonly runtime: ITicketUiRuntime) {}

  public async createTicket(values: ITicketFormValues): Promise<ITicket> {
    if (values.customerId === undefined || values.customerId === null) {
      throw new Error("Vui lòng chọn Customer.");
    }
    const projectId = values.supportProjectId ?? values.projectId;
    if (projectId === undefined || projectId === null) {
      throw new Error("Vui lòng chọn Project.");
    }
    if (values.severityId === undefined || values.severityId === null) {
      throw new Error("Vui lòng chọn Severity.");
    }
    if (!values.priority) {
      throw new Error("Vui lòng chọn Priority.");
    }
    if (!values.ticketType) {
      throw new Error("Vui lòng chọn loại phiếu.");
    }
    if (!values.summary?.trim()) {
      throw new Error("Vui lòng nhập tóm tắt yêu cầu.");
    }
    if (!values.description?.trim()) {
      throw new Error("Vui lòng nhập mô tả chi tiết.");
    }
    if (!values.requesterName?.trim() && !values.requesterEmail?.trim()) {
      throw new Error("Vui lòng nhập thông tin người yêu cầu (Tên hoặc Email).");
    }

    let correlationId: string;
    let idempotencyKey: string;

    if (this.runtime.idGenerator) {
      const ids = this.runtime.idGenerator();
      correlationId = ids.correlationId;
      idempotencyKey = ids.idempotencyKey;
    } else {
      const seq = TicketCreateAdapter.sequence++;
      correlationId = `corr-${seq}`;
      idempotencyKey = `idemp-${seq}`;
    }

    const command: ICreateTicketCommand = {
      actor: this.runtime.actor,
      occurredAt: new Date(),
      correlationId,
      idempotencyKey,
      subject: values.summary.trim(),
      description: values.description.trim(),
      source: values.source || "Portal",
      requesterEmail: values.requesterEmail?.trim() || "",
      requesterName: values.requesterName?.trim() || "",
      customerId: values.customerId,
      projectId: projectId,
      deviceId: values.deviceId,
      serialNumber: values.serial,
      severityId: values.severityId,
      priority: values.priority,
      ticketType: values.ticketType,
    };

    const result = await this.runtime.commandService.create(command);

    if (!result.ok || !result.value) {
      const errorMessage = result.message || `Lỗi tạo Ticket (${result.code || "ValidationFailed"})`;
      const error = new Error(errorMessage);
      (error as any).code = result.code;
      throw error;
    }

    return mapReadModelToTicket(result.value);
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
      label: opt.name,
    }));
}

/** Adapter for Ticket Catalog Data Loading */
export class TicketCatalogAdapter {
  public constructor(private readonly runtime: ITicketUiRuntime) {}

  public async loadCustomers(): Promise<readonly ITicketCustomerOption[]> {
    const customers = await this.runtime.catalogGateway.getCustomers();
    return customers
      .filter((c) => c.isActive !== false)
      .map((c) => ({ id: c.id, label: c.name || c.code }));
  }

  public async loadProjects(customerId: number): Promise<readonly ITicketSupportProjectOption[]> {
    const projects = await this.runtime.catalogGateway.getProjects(customerId);
    return projects
      .filter((p) => p.isActive !== false)
      .map((p) => ({ id: p.id, label: p.name || p.code, customerId: p.customerId }));
  }

  public async loadDevices(projectId: number): Promise<readonly ITicketDeviceOption[]> {
    const devices = await this.runtime.catalogGateway.getDevices(projectId);
    return devices
      .filter((d) => d.isActive !== false)
      .map((d) => ({
        id: d.id,
        label: d.code,
        serial: d.serialNumber,
        serialNumber: d.serialNumber,
        supportProjectId: d.projectId,
      }));
  }

  public async resolveSerial(serialNumber: string) {
    return this.runtime.catalogGateway.resolveDeviceBySerial(serialNumber);
  }

  public async loadSeverities(): Promise<readonly IFormSeverityOption[]> {
    const severities = await this.runtime.catalogGateway.getSeverities();
    return mapCatalogSeverities(severities);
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
}

/** Adapter for Ticket Queue UI */
export class TicketQueueAdapter implements ITicketQueueDataSource {
  public constructor(private readonly runtime: ITicketUiRuntime) {}

  public async loadQueue(
    _access?: ISupportAccess,
    queueKind: TicketQueueKind = "active",
    options?: {
      teamId?: number;
      search?: string;
      status?: TktStatus;
      page?: number;
      pageSize?: number;
    },
  ): Promise<readonly ITicketQueueItem[]> {
    const queryInput: ITicketQueryInput = {
      search: options?.search,
      status: options?.status,
      page: options?.page,
      pageSize: options?.pageSize,
      assignedTeamId: options?.teamId,
    };

    const page =
      (queueKind as string) === "my_tickets"
        ? await this.runtime.queryService.getMyTickets(this.runtime.actor, queryInput)
        : await this.runtime.queryService.getTeamQueue(this.runtime.actor, options?.teamId, queryInput);

    let items = page.items.map(mapReadModelToQueueItem);

    if ((queueKind as string) === "sla_risk") {
      items = items.filter(
        (item) =>
          item.slaState === "AtRisk" ||
          item.slaState === "Breached" ||
          item.slaState === "Warning",
      );
    } else if ((queueKind as string) === "pending_approval") {
      items = items.filter((item) => (item.status as string) === "PendingApproval" || item.status === "Resolved");
    }

    return items;
  }
}

/** Adapter for Ticket Detail UI */
export class TicketDetailAdapter implements ITicketDetailDataSource {
  public constructor(private readonly runtime: ITicketUiRuntime) {}

  public async loadTicket(ticketId: number): Promise<ITicket | undefined> {
    const readModel = await this.runtime.queryService.getDetail(ticketId);
    if (!readModel) return undefined;
    return mapReadModelToTicket(readModel);
  }

  public async loadEvents(ticketId: number): Promise<readonly ITicketEvent[]> {
    if (!this.runtime.activityQuery) {
      return [];
    }
    const records = await this.runtime.activityQuery.list(ticketId);
    return records.map((record) => ({
      ticketId,
      type: (record.type as any) || "StatusChanged",
      actor: {
        email: record.actorId,
        displayName: record.actorId,
      },
      occurredAt: record.occurredAt instanceof Date ? record.occurredAt : new Date(record.occurredAt),
      changes: { content: record.content },
    }));
  }
}

/** Capability Gating Adapter per-Ticket (Fail-Closed Security) */
export async function getWorkflowCapabilities(
  runtime: ITicketUiRuntime,
  ticket?: ITicketReadModel,
): Promise<ITicketWorkflowCapabilities> {
  const FAIL_CLOSED_CAPABILITIES: ITicketWorkflowCapabilities = {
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
  };

  if (!runtime.capabilitiesGateway || !ticket) {
    return FAIL_CLOSED_CAPABILITIES;
  }

  const caps = await runtime.capabilitiesGateway.get(runtime.actor, ticket);
  return {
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
  };
}

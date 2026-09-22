import type {
  IRmaAuthorizationPort,
  IRmaAuthorizationResource,
  IRmaDeviceSnapshot,
  IRmaEmployeeDirectoryPort,
  IRmaEmployeeOption,
  IRmaMdmPort,
  IRmaTicketPort,
  IRmaTicketSnapshot,
  IRmaVendorOption,
} from "../contracts/IRmaIntegrationPorts";
import type { IRmaCaseRepository, IRmaEventRepository } from "../contracts/IRmaRepositories";
import {
  buildActiveDeviceKey,
  buildEventOperationKey,
  buildRmaCode,
  type IRmaActor,
  type IRmaAssignCommand,
  type IRmaCreateCommand,
  type IRmaUpdateCommand,
} from "../domain/RmaCommands";
import { RmaDomainError, type RmaErrorCode } from "../domain/RmaErrors";
import { RMA_PERMISSION_ACTION_CODES, type RmaPermissionActionCode } from "../domain/RmaPermissions";
import type { IRmaCase, IRmaEvent, IRmaListQuery, IRmaPage } from "../domain/RmaTypes";
import { evaluateRmaEligibility } from "../policies/RmaEligibilityPolicy";
import { buildRmaOperationalSummary, type IRmaOperationalSummary } from "../policies/RmaOperationalSummaryPolicy";
import { rmaDiagnosticWarn } from "./rmaDiagnostics";
import { ticketTypeAllowsRma } from "@features/supportCore";

export interface IRmaPostCommitEffects {
  run(input: {
    readonly rmaCase: IRmaCase;
    readonly event: IRmaEvent;
    readonly actor: IRmaActor;
    readonly operationKey: string;
    readonly previousOwnerId?: number;
  }): Promise<void | { readonly warnings: readonly string[]; readonly notificationIds?: readonly number[] }>;
}

export interface IRmaPrepareCreateResult {
  readonly eligible: boolean;
  readonly disabledReason?: RmaErrorCode;
  readonly source?: {
    readonly ticketId: number;
    readonly ticketCode: string;
    readonly customerId: number;
    readonly customerCode?: string;
    readonly projectId: number;
    readonly projectCode?: string;
  };
  readonly devices: readonly IRmaDeviceSnapshot[];
  readonly ticketDeviceId?: number;
  readonly deviceOptions: readonly IRmaCreateDeviceOption[];
  readonly existingTicketRmas: readonly Pick<IRmaCase, "id" | "code" | "oldDeviceId" | "oldSerialSnapshot" | "status">[];
  readonly owners: readonly IRmaEmployeeOption[];
  readonly vendors: readonly IRmaVendorOption[];
  readonly defaults: {
    readonly oldDeviceId?: number;
    readonly ownerId?: number;
    readonly vendorId?: number;
  };
}

export type RmaCreateDeviceBlockReason =
  | "DEVICE_NOT_OPERATING"
  | "DEVICE_SERIAL_MISSING"
  | "DEVICE_VENDOR_MISSING"
  | "ACTIVE_RMA_EXISTS"
  | "DEVICE_PROJECT_MISMATCH";

export interface IRmaCreateDeviceOption {
  readonly device: IRmaDeviceSnapshot;
  readonly isTicketDevice: boolean;
  readonly eligible: boolean;
  readonly disabledReason?: RmaCreateDeviceBlockReason;
  readonly existingRmaCaseId?: number;
}

const noPostCommitEffects: IRmaPostCommitEffects = { run: async () => undefined };

export class RmaCaseService {
  public constructor(
    private readonly cases: IRmaCaseRepository,
    private readonly events: IRmaEventRepository,
    private readonly tickets: IRmaTicketPort,
    private readonly mdm: IRmaMdmPort,
    private readonly authorization: IRmaAuthorizationPort,
    private readonly employees: IRmaEmployeeDirectoryPort,
    private readonly effects: IRmaPostCommitEffects = noPostCommitEffects,
    private readonly now: () => Date = () => new Date(),
  ) {}

  public async prepareCreate(ticketId: number, actor: IRmaActor): Promise<IRmaPrepareCreateResult> {
    const ticket = await this.tickets.getById(ticketId);
    if (!ticket) return this.disabled("RMA_TICKET_TERMINAL");
    if (!ticketTypeAllowsRma(ticket.ticketType)) return this.disabled("RMA_TICKET_TYPE_NOT_SUPPORTED");

    const basicEligibility = evaluateRmaEligibility({
      ticketStatus: ticket.status,
      ticketCustomerId: ticket.customerId,
      ticketProjectId: ticket.projectId,
      selectedDeviceId: ticket.deviceId || 1,
      selectedDeviceProjectIds: ticket.projectId ? [ticket.projectId] : [],
      selectedDeviceSerial: ticket.serialNumber || "pending-device-selection",
    });
    if (basicEligibility.eligible === false) return this.disabled(basicEligibility.disabledReason);

    const resource = this.resourceFromTicket(ticket);
    if (!await this.authorization.evaluate(actor.email, RMA_PERMISSION_ACTION_CODES.create, resource)) {
      return this.disabled("RMA_PERMISSION_DENIED");
    }

    const project = await this.mdm.getProjectById(ticket.projectId);
    if (!project || project.customerId !== ticket.customerId) {
      return this.disabled("RMA_TICKET_SCOPE_INCOMPLETE");
    }

    const candidates = await this.mdm.listEligibleDevices(ticket.projectId);
    const activeCandidates = candidates.filter((device) => this.isOperatingDevice(device));
    const activeCases = this.cases.getActiveByDeviceIds
      ? await this.cases.getActiveByDeviceIds(activeCandidates.map((device) => device.id))
      : (await Promise.all(activeCandidates.map((device) => this.cases.getActiveByDeviceId(device.id))))
          .filter((item): item is IRmaCase => Boolean(item));
    const activeCasesByDeviceId = new Map(activeCases.map((item) => [item.oldDeviceId, item]));
    const owners = (await this.employees.listActive()).filter((owner) => owner.active);
    const vendors = (await this.mdm.listVendors()).filter((vendor) => vendor.active);
    const activeVendorIds = new Set(vendors.map((vendor) => vendor.id));
    const deviceOptions = candidates.map((device): IRmaCreateDeviceOption => {
      const common = { device, isTicketDevice: device.id === ticket.deviceId };
      if (device.projectIds.indexOf(ticket.projectId) < 0) {
        return { ...common, eligible: false, disabledReason: "DEVICE_PROJECT_MISMATCH" };
      }
      if (!this.isOperatingDevice(device)) {
        return { ...common, eligible: false, disabledReason: "DEVICE_NOT_OPERATING" };
      }
      if (!device.serialNumber?.trim()) {
        return { ...common, eligible: false, disabledReason: "DEVICE_SERIAL_MISSING" };
      }
      if (!device.vendorId || !activeVendorIds.has(device.vendorId)) {
        return { ...common, eligible: false, disabledReason: "DEVICE_VENDOR_MISSING" };
      }
      const activeCase = activeCasesByDeviceId.get(device.id);
      if (activeCase) {
        return {
          ...common,
          eligible: false,
          disabledReason: "ACTIVE_RMA_EXISTS",
          existingRmaCaseId: activeCase.id,
        };
      }
      return { ...common, eligible: true };
    });
    const devices = deviceOptions.filter((item) => item.eligible).map((item) => item.device);
    const existingTicketRmas: Array<Pick<IRmaCase, "id" | "code" | "oldDeviceId" | "oldSerialSnapshot" | "status">> = [];
    let nextLink: string | undefined;
    do {
      const page = await this.cases.listPage({ ticketId: ticket.id, nextLink, pageSize: 200 });
      existingTicketRmas.push(...page.items.map((item) => ({
        id: item.id,
        code: item.code,
        oldDeviceId: item.oldDeviceId,
        oldSerialSnapshot: item.oldSerialSnapshot,
        status: item.status,
      })));
      nextLink = page.nextLink;
    } while (nextLink);
    console.log("[RMA_ELIGIBLE_DEVICE_SCOPE]", JSON.stringify({
      ticketId: ticket.id,
      ticketProjectId: ticket.projectId,
      projectCode: ticket.projectCode || project.code,
      projectLinkedDeviceCount: project.deviceIds.length,
      candidateDeviceCount: candidates.length,
      operatingDeviceCount: activeCandidates.length,
      activeRmaDeviceCount: activeCasesByDeviceId.size,
      eligibleDeviceCount: devices.length,
      blockedDeviceCount: deviceOptions.length - devices.length,
    }));

    const ticketDevice = deviceOptions.find((item) => item.isTicketDevice && item.eligible)?.device;
    if (devices.length === 0) {
      const allActiveCandidatesOccupied = activeCandidates.length > 0
        && activeCandidates.every((device) => activeCasesByDeviceId.has(device.id));
      return this.disabled(
        allActiveCandidatesOccupied ? "RMA_ACTIVE_CASE_EXISTS" : "RMA_DEVICE_PROJECT_MISMATCH",
        { devices, owners, vendors, ticketDeviceId: ticket.deviceId, deviceOptions, existingTicketRmas },
      );
    }

    const assignee = ticket.primaryAssigneeEmail
      ? await this.employees.findByEmail(ticket.primaryAssigneeEmail)
      : undefined;
    const actorEmployee = await this.employees.findByEmail(actor.email);
    const selectedOwner = assignee?.active ? assignee : actorEmployee?.active ? actorEmployee : owners[0];

    return {
      eligible: true,
      source: {
        ticketId: ticket.id,
        ticketCode: ticket.code,
        customerId: ticket.customerId,
        customerCode: ticket.customerCode,
        projectId: ticket.projectId,
        projectCode: ticket.projectCode,
      },
      devices,
      ticketDeviceId: ticket.deviceId,
      deviceOptions,
      existingTicketRmas,
      owners,
      vendors,
      defaults: {
        oldDeviceId: ticketDevice?.id,
        ownerId: selectedOwner?.id,
        vendorId: ticketDevice?.vendorId,
      },
    };
  }

  public async create(command: IRmaCreateCommand): Promise<IRmaCase> {
    return (await this.createWithResult(command)).rmaCase;
  }

  public async createWithResult(command: IRmaCreateCommand): Promise<{
    readonly rmaCase: IRmaCase;
    readonly alreadyCreated: boolean;
  }> {
    const ticket = await this.requiredTicket(command.ticketId);
    this.assertTicketTypeAllowsRma(ticket);

    const existing = await this.cases.getByOpenOperationKey(command.openOperationKey);
    if (existing) {
      await this.assertAllowed(command.actor.email, RMA_PERMISSION_ACTION_CODES.read, await this.resourceFromCase(existing));
      return { rmaCase: await this.reconcileCreatedCase(existing, command.actor, true), alreadyCreated: true };
    }

    const device = await this.mdm.getDeviceById(command.oldDeviceId);
    const project = await this.mdm.getProjectById(ticket.projectId);
    if (!device || !project) {
      throw new RmaDomainError("RMA_DEVICE_PROJECT_MISMATCH", "Không tìm thấy thiết bị hoặc dự án để tạo RMA.");
    }
    const resource = this.resourceFromTicket(ticket);
    await this.assertAllowed(command.actor.email, RMA_PERMISSION_ACTION_CODES.create, resource);
    const active = await this.cases.getActiveByDeviceId(device.id);
    const eligibility = evaluateRmaEligibility({
      ticketStatus: ticket.status,
      ticketCustomerId: ticket.customerId,
      ticketProjectId: ticket.projectId,
      selectedDeviceId: device.id,
      selectedDeviceProjectIds: device.projectIds,
      selectedDeviceSerial: device.serialNumber,
      activeRmaCaseId: active?.id,
    });
    if (eligibility.eligible === false) {
      throw new RmaDomainError(
        eligibility.disabledReason,
        "Không đủ điều kiện tạo RMA.",
        eligibility.existingRmaCaseId ? { existingRmaCaseId: eligibility.existingRmaCaseId } : undefined,
      );
    }
    if (project.customerId !== ticket.customerId || project.id !== ticket.projectId) {
      throw new RmaDomainError("RMA_DEVICE_PROJECT_MISMATCH", "Thiết bị không thuộc đúng dự án của Ticket.");
    }
    const owner = await this.employees.getById(command.ownerId);
    if (!owner?.active) {
      throw new RmaDomainError("RMA_REQUIRED_FIELD_MISSING", "Người phụ trách RMA không hợp lệ.");
    }

    const created = await this.cases.create({
      code: buildRmaCode(command.rmaCreatedAt, command.openOperationKey),
      ticketId: ticket.id,
      ticketCode: ticket.code,
      customerId: ticket.customerId,
      customerCode: ticket.customerCode,
      projectId: ticket.projectId,
      projectCode: ticket.projectCode,
      oldDeviceId: device.id,
      oldDeviceCode: device.code,
      oldSerialSnapshot: this.mdm.normalizeSerial(device.serialNumber),
      ownerId: owner.id,
      ownerName: owner.displayName,
      ownerEmail: owner.email,
      vendorId: command.vendorId,
      vendorSrNumber: this.optionalText(command.vendorSrNumber),
      vendorRmaNumber: this.optionalText(command.vendorRmaNumber),
      rmaCreatedAt: command.rmaCreatedAt,
      outcomeType: command.outcomeType,
      status: "Draft",
      notes: this.optionalText(command.notes),
      activeDeviceKey: buildActiveDeviceKey(device.id),
      openOperationKey: command.openOperationKey,
      consistencyState: "Pending",
      pendingOperationKey: command.openOperationKey,
    });
    return { rmaCase: await this.reconcileCreatedCase(created, command.actor, true), alreadyCreated: false };
  }

  public async getById(id: number, actor: IRmaActor): Promise<IRmaCase> {
    const rmaCase = await this.requiredCase(id);
    await this.assertAllowed(actor.email, RMA_PERMISSION_ACTION_CODES.read, await this.resourceFromCase(rmaCase));
    return rmaCase;
  }

  public async listPage(query: IRmaListQuery, actor: IRmaActor): Promise<IRmaPage<IRmaCase>> {
    const page = await this.cases.listPage(query);
    const ticketsById = new Map<number, Promise<IRmaTicketSnapshot | undefined>>();
    const resources = await Promise.all(page.items.map((item) => this.resourceFromCase(item, ticketsById)));
    const allowedFlags = await this.authorization.evaluateResources(
      actor.email,
      RMA_PERMISSION_ACTION_CODES.read,
      resources,
    );
    const items = page.items.filter((_, index) => allowedFlags[index]);
    return { items, nextLink: page.nextLink, visibleCount: items.length };
  }

  public async getOperationalSummary(actor: IRmaActor): Promise<IRmaOperationalSummary> {
    const visibleItems: IRmaCase[] = [];
    const ticketsById = new Map<number, Promise<IRmaTicketSnapshot | undefined>>();
    let nextLink: string | undefined;
    do {
      const page = await this.cases.listPage({ nextLink, pageSize: 200 });
      const resources = await Promise.all(page.items.map((item) => this.resourceFromCase(item, ticketsById)));
      const allowedFlags = await this.authorization.evaluateResources(
        actor.email,
        RMA_PERMISSION_ACTION_CODES.read,
        resources,
      );
      visibleItems.push(...page.items.filter((_, index) => allowedFlags[index]));
      nextLink = page.nextLink;
    } while (nextLink);
    return buildRmaOperationalSummary(visibleItems);
  }

  public async update(command: IRmaUpdateCommand): Promise<IRmaCase> {
    const current = await this.requiredCase(command.rmaCaseId);
    const resource = await this.resourceFromCase(current);
    await this.assertAllowed(command.actor.email, RMA_PERMISSION_ACTION_CODES.update, resource);
    const operationKey = buildEventOperationKey(command.operationKey, "Updated");
    const existing = await this.events.getByOperationKey(operationKey);
    const patch = {
      vendorSrNumber: this.optionalText(command.vendorSrNumber),
      vendorRmaNumber: this.optionalText(command.vendorRmaNumber),
      notes: this.optionalText(command.notes),
    };
    if (existing?.persistenceState === "Completed") {
      await this.runEffects({ rmaCase: current, event: existing, actor: command.actor, operationKey });
      return current;
    }
    if (existing && this.patchMatches(current, patch)) {
      const completed = await this.events.markCompleted(existing.id, existing.version);
      await this.runEffects({ rmaCase: current, event: completed, actor: command.actor, operationKey });
      return current;
    }
    this.assertVersion(current, command.expectedVersion);
    const began = await this.events.begin({
      code: `${current.code}-Updated`,
      rmaCaseId: current.id,
      ticketId: current.ticketId,
      eventType: "Updated",
      statusBefore: current.status,
      statusAfter: current.status,
      actorId: command.actor.employeeId,
      actorEmailSnapshot: command.actor.email,
      actorDisplayNameSnapshot: command.actor.displayName,
      occurredAt: this.now().toISOString(),
      changesJson: JSON.stringify({
        before: {
          vendorSrNumber: current.vendorSrNumber,
          vendorRmaNumber: current.vendorRmaNumber,
          notes: current.notes,
        },
        after: {
          vendorSrNumber: patch.vendorSrNumber,
          vendorRmaNumber: patch.vendorRmaNumber,
          notes: patch.notes,
        },
      }),
      operationKey,
      persistenceState: "Pending",
      attemptCount: 1,
    });
    if (began.event.persistenceState === "Completed") return this.requiredCase(current.id);
    const updated = await this.cases.update(current.id, patch, command.expectedVersion);
    const event = await this.events.markCompleted(began.event.id, began.event.version);
    await this.runEffects({ rmaCase: updated, event, actor: command.actor, operationKey });
    return updated;
  }

  public async assign(command: IRmaAssignCommand): Promise<IRmaCase> {
    const current = await this.requiredCase(command.rmaCaseId);
    await this.assertAllowed(
      command.actor.email,
      RMA_PERMISSION_ACTION_CODES.assign,
      await this.resourceFromCase(current),
    );
    const operationKey = buildEventOperationKey(command.operationKey, "OwnerChanged");
    const existing = await this.events.getByOperationKey(operationKey);
    if (existing?.persistenceState === "Completed") {
      await this.runEffects({
        rmaCase: current,
        event: existing,
        actor: command.actor,
        operationKey,
        previousOwnerId: this.ownerBefore(existing),
      });
      return current;
    }
    if (existing && current.ownerId === command.ownerId) {
      const completed = await this.events.markCompleted(existing.id, existing.version);
      await this.runEffects({
        rmaCase: current,
        event: completed,
        actor: command.actor,
        operationKey,
        previousOwnerId: this.ownerBefore(completed),
      });
      return current;
    }
    this.assertVersion(current, command.expectedVersion);
    const owner = await this.employees.getById(command.ownerId);
    if (!owner?.active) throw new RmaDomainError("RMA_REQUIRED_FIELD_MISSING", "Người phụ trách RMA không hợp lệ.");
    const began = await this.events.begin({
      code: `${current.code}-OwnerChanged`,
      rmaCaseId: current.id,
      ticketId: current.ticketId,
      eventType: "OwnerChanged",
      statusBefore: current.status,
      statusAfter: current.status,
      actorId: command.actor.employeeId,
      actorEmailSnapshot: command.actor.email,
      actorDisplayNameSnapshot: command.actor.displayName,
      occurredAt: this.now().toISOString(),
      reason: command.reason,
      changesJson: JSON.stringify({ before: { ownerId: current.ownerId }, after: { ownerId: owner.id } }),
      operationKey,
      persistenceState: "Pending",
      attemptCount: 1,
    });
    if (began.event.persistenceState === "Completed") return this.requiredCase(current.id);
    const updated = await this.cases.update(current.id, {
      ownerId: owner.id,
      ownerName: owner.displayName,
      ownerEmail: owner.email,
    }, command.expectedVersion);
    const event = await this.events.markCompleted(began.event.id, began.event.version);
    await this.runEffects({
      rmaCase: updated,
      event,
      actor: command.actor,
      operationKey,
      previousOwnerId: current.ownerId,
    });
    return updated;
  }

  private async reconcileCreatedCase(
    current: IRmaCase,
    actor: IRmaActor,
    runPostCommit: boolean,
  ): Promise<IRmaCase> {
    const operationKey = `RMA:OPEN:${current.openOperationKey}`;
    const began = await this.events.begin({
      code: `${current.code}-Created`,
      rmaCaseId: current.id,
      ticketId: current.ticketId,
      eventType: "Created",
      statusAfter: "Draft",
      actorId: actor.employeeId,
      actorEmailSnapshot: actor.email,
      actorDisplayNameSnapshot: actor.displayName,
      occurredAt: this.now().toISOString(),
      operationKey,
      persistenceState: "Pending",
      attemptCount: 1,
    });
    const event = began.event.persistenceState === "Completed"
      ? began.event
      : await this.events.markCompleted(began.event.id, began.event.version);
    const consistent = current.consistencyState === "Consistent"
      ? current
      : await this.cases.update(current.id, {
          consistencyState: "Consistent",
          pendingOperationKey: undefined,
          lastErrorCode: undefined,
        }, current.version);
    if (runPostCommit) await this.runEffects({ rmaCase: consistent, event, actor, operationKey });
    return consistent;
  }

  private async resourceFromCase(
    rmaCase: IRmaCase,
    ticketsById?: Map<number, Promise<IRmaTicketSnapshot | undefined>>,
  ): Promise<IRmaAuthorizationResource> {
    let ticket: IRmaTicketSnapshot | undefined;
    if (ticketsById) {
      let ticketPromise = ticketsById.get(rmaCase.ticketId);
      if (!ticketPromise) {
        ticketPromise = this.tickets.getById(rmaCase.ticketId);
        ticketsById.set(rmaCase.ticketId, ticketPromise);
      }
      ticket = await ticketPromise;
    } else {
      ticket = await this.tickets.getById(rmaCase.ticketId);
    }
    return {
      ticketId: rmaCase.ticketId,
      customerId: rmaCase.customerId,
      projectId: rmaCase.projectId,
      customerKey: rmaCase.customerCode || ticket?.customerCode,
      projectKey: rmaCase.projectCode || ticket?.projectCode,
      assignedTeamKey: ticket?.assignedTeamKey,
      regionKey: ticket?.regionKey,
      ownerId: rmaCase.ownerId,
      createdByEmail: ticket?.createdByEmail,
      primaryAssigneeEmail: ticket?.primaryAssigneeEmail || rmaCase.ownerEmail,
      participantEmails: ticket?.participantEmails,
    };
  }

  private resourceFromTicket(ticket: IRmaTicketSnapshot): IRmaAuthorizationResource {
    return {
      ticketId: ticket.id,
      customerId: ticket.customerId,
      projectId: ticket.projectId,
      customerKey: ticket.customerCode,
      projectKey: ticket.projectCode,
      assignedTeamKey: ticket.assignedTeamKey,
      regionKey: ticket.regionKey,
      createdByEmail: ticket.createdByEmail,
      primaryAssigneeEmail: ticket.primaryAssigneeEmail,
      participantEmails: ticket.participantEmails,
    };
  }

  private async assertAllowed(
    actorEmail: string,
    action: RmaPermissionActionCode,
    resource: IRmaAuthorizationResource,
  ): Promise<void> {
    if (!await this.authorization.evaluate(actorEmail, action, resource)) {
      throw new RmaDomainError("RMA_PERMISSION_DENIED", "Không có quyền thực hiện thao tác RMA.");
    }
  }

  private async requiredTicket(ticketId: number): Promise<IRmaTicketSnapshot> {
    const ticket = await this.tickets.getById(ticketId);
    if (!ticket) throw new RmaDomainError("RMA_TICKET_TERMINAL", "Không tìm thấy Ticket để xử lý RMA.");
    return ticket;
  }

  private assertTicketTypeAllowsRma(ticket: IRmaTicketSnapshot): void {
    if (!ticketTypeAllowsRma(ticket.ticketType)) {
      throw new RmaDomainError(
        "RMA_TICKET_TYPE_NOT_SUPPORTED",
        "RMA không áp dụng cho Ticket Phần mềm/Dịch vụ.",
      );
    }
  }

  private async requiredCase(id: number): Promise<IRmaCase> {
    const rmaCase = await this.cases.getById(id);
    if (!rmaCase) throw new RmaDomainError("RMA_OPERATION_FAILED", "Không tìm thấy hồ sơ RMA.", { rmaCaseId: id });
    return rmaCase;
  }

  private assertVersion(rmaCase: IRmaCase, expectedVersion: string): void {
    if (!expectedVersion || rmaCase.version !== expectedVersion) {
      throw new RmaDomainError("RMA_CONCURRENT_UPDATE", "Hồ sơ RMA đã được cập nhật.", { rmaCaseId: rmaCase.id });
    }
  }

  private optionalText(value?: string): string | undefined {
    const normalized = value?.trim();
    return normalized || undefined;
  }

  private patchMatches(current: IRmaCase, patch: {
    readonly vendorSrNumber?: string;
    readonly vendorRmaNumber?: string;
    readonly notes?: string;
  }): boolean {
    return current.vendorSrNumber === patch.vendorSrNumber
      && current.vendorRmaNumber === patch.vendorRmaNumber
      && current.notes === patch.notes;
  }

  private ownerBefore(event: IRmaEvent): number | undefined {
    if (!event.changesJson) return undefined;
    try {
      const parsed = JSON.parse(event.changesJson) as { before?: { ownerId?: unknown } };
      const ownerId = Number(parsed.before?.ownerId);
      return Number.isInteger(ownerId) && ownerId > 0 ? ownerId : undefined;
    } catch (_caught) {
      return undefined;
    }
  }

  private async runEffects(input: Parameters<IRmaPostCommitEffects["run"]>[0]): Promise<void> {
    try {
      await this.effects.run(input);
    } catch (error) {
      rmaDiagnosticWarn("RMA_POST_COMMIT_FAILED", {
        rmaCaseId: input.rmaCase.id, eventId: input.event.id, operationKey: input.operationKey,
      }, error);
      // Business state is already committed. The effects implementation owns retry state.
    }
  }

  private disabled(
    reason: RmaErrorCode,
    options: Partial<Pick<IRmaPrepareCreateResult,
      "devices" | "owners" | "vendors" | "ticketDeviceId" | "deviceOptions" | "existingTicketRmas"
    >> = {},
  ): IRmaPrepareCreateResult {
    return {
      eligible: false,
      disabledReason: reason,
      devices: options.devices || [],
      ticketDeviceId: options.ticketDeviceId,
      deviceOptions: options.deviceOptions || [],
      existingTicketRmas: options.existingTicketRmas || [],
      owners: options.owners || [],
      vendors: options.vendors || [],
      defaults: {},
    };
  }

  private isOperatingDevice(device: IRmaDeviceSnapshot): boolean {
    return device.status === "Đang hoạt động" || device.status === "Operating";
  }
}

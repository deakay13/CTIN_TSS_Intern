import type {
  IIntakeTicketSourceGateway,
  ITicketWorkflowFormGateway,
  ITicketAccessGateway,
  ITicketMasterDataGateway,
  ITicketNotificationGateway,
  ITicketRoutingGateway,
  ITicketSlaGateway,
  IMasterDataSnapshot,
  ITicketCatalogGateway,
  ITicketParticipantGateway,
  ITicketActivityQuery,
  ITicketApprovalQuery,
  ITicketSlaReadGateway,
  ITicketNotificationReadModel,
  ITicketWorkflowCapabilities,
  ITicketRoutingTaxonomy,
} from "../../contracts/ITicketDependencyGateways";
import type { ITicketActor, ITicketReadModel } from "../../contracts/ITicketContracts";

export class MockTicketCatalogGateway implements ITicketCatalogGateway {
  public constructor(private readonly channelSource?: {
    listActive(): Promise<readonly { id: number; code: string; label: string }[]>;
  }) {}

  public async getTicketChannels() {
    if (this.channelSource) {
      return (await this.channelSource.listActive()).map((item) => ({
        id: item.id,
        code: item.code,
        label: item.label,
      }));
    }
    return [
      { id: 1, code: "Email", label: "Email" },
      { id: 2, code: "Hotline", label: "Hotline" },
    ];
  }
  private mockCustomers = [{ id: 1, code: "CUS-1", name: "Customer 1", email: "contact@customer1.vn", region: "Bắc", isActive: true }];

  public async getCustomers() { return [...this.mockCustomers]; }

  public async createCustomer(customer: {
    code: string;
    name: string;
    email?: string;
    phone?: string;
    region?: string;
  }) {
    const newCustomer = {
      id: this.mockCustomers.length + 1,
      code: customer.code.trim().toUpperCase(),
      name: customer.name.trim(),
      email: customer.email?.trim() || "",
      region: customer.region || "Bắc",
      isActive: true,
    };
    this.mockCustomers.push(newCustomer);
    return newCustomer;
  }
  private mockEmailSuggestions: { email: string; displayName: string; customerCode?: string; usedCount: number }[] = [];

  public async getRequesterEmailSuggestions() {
    return this.mockEmailSuggestions.map(({ email, displayName, customerCode }) => ({ email, displayName, customerCode }));
  }

  public async saveRequesterEmailSuggestion(input: { email: string; displayName?: string; customerCode?: string }) {
    const normalizedEmail = input.email.trim().toLowerCase();
    const displayName = input.displayName?.trim() || normalizedEmail;
    const customerCode = input.customerCode?.trim().toUpperCase() || undefined;
    const existing = this.mockEmailSuggestions.find((item) => item.email === normalizedEmail);
    if (existing) {
      existing.displayName = displayName;
      existing.customerCode = customerCode;
      existing.usedCount += 1;
    } else {
      this.mockEmailSuggestions.push({ email: normalizedEmail, displayName, customerCode, usedCount: 1 });
    }
    return { email: normalizedEmail, displayName, customerCode };
  }

  public async getProjects(customerId: number) { return [{ id: 2, customerId, code: "PRJ-2", name: "Project 2", region: "Bắc", isActive: true }]; }
  public async getDevices(projectId: number) { return [{ id: 3, projectId, code: "DEV-3", serialNumber: "SN-3", isActive: true }]; }
  public async searchDevicesBySerial(serialPrefix: string) {
    return "SN-3".startsWith(serialPrefix.trim().toUpperCase())
      ? [{ id: 3, code: "DEV-3", name: "Device 3", serialNumber: "SN-3", isActive: true }]
      : [];
  }
  public async resolveDeviceBySerial(serialNumber: string) {
    return serialNumber === "SN-3"
      ? {
        id: 3, projectId: 2, customerId: 1, code: "DEV-3", name: "Device 3", serialNumber,
        projects: [{ id: 2, customerId: 1, code: "PRJ-2", name: "Project 2" }],
      }
      : undefined;
  }
  public async getSeverities() { return [
    { id: 1, code: "LOW", level: "Low", isActive: true },
    { id: 2, code: "MEDIUM", level: "Medium", isActive: true },
    { id: 3, code: "HIGH", level: "High", isActive: true },
    { id: 4, code: "CRITICAL", level: "Critical", isActive: true },
  ]; }
  public async getPriorities() { return [
    { code: "P1", name: "P1", sortOrder: 1, isActive: true },
    { code: "P2", name: "P2", sortOrder: 2, isActive: true },
    { code: "P3", name: "P3", sortOrder: 3, isActive: true },
    { code: "P4", name: "P4", sortOrder: 4, isActive: true },
  ]; }
  public async getTicketTypes() { return [
    { code: "Incident", name: "Incident", sortOrder: 1, isActive: true },
    { code: "Software", name: "Software", sortOrder: 2, isActive: true },
    { code: "Service Request", name: "Service Request", sortOrder: 3, isActive: true },
  ]; }
  public async getSupportTeams() { return [{ value: "7", label: "Support Team 7" }]; }
  public async getTeamMembers(teamId = 7) { return [
    {
      userId: "agent@example.com", userName: "Agent", userEmail: "agent@example.com",
      activeTicketCount: 0, waitingTicketCount: 0, slaRiskCount: 0, totalOpenTickets: 0,
      teamId, isActive: true,
    },
  ]; }
}

export class MockTicketParticipantGateway implements ITicketParticipantGateway {
  public readonly items: Array<{ id: number; ticketId: number; login: string; role: "Assignee" | "Collaborator" | "Approver"; isActive: boolean }> = [];
  public async list(ticketId: number) { return this.items.filter((item) => item.ticketId === ticketId); }
  public async assign(ticketId: number, login: string, role: "Assignee" | "Collaborator" | "Approver") { this.items.push({ id: this.items.length + 1, ticketId, login, role, isActive: true }); }
  public async deactivate(participantId: number) { const item = this.items.find((candidate) => candidate.id === participantId); if (item) item.isActive = false; }
}

export class MockTicketActivityQuery implements ITicketActivityQuery {
  public readonly items: Array<{
    id?: number;
    ticketId: number;
    type: string;
    actorId: string;
    occurredAt: Date;
    content?: string;
    durationMinutes?: number;
    previousValueJson?: string;
    newValueJson?: string;
    links?: readonly import("../../contracts/ITicketContracts").IWorklogLink[];
    persistenceState?: import("../../contracts/ITicketContracts").TicketActivityPersistenceState;
    correctionOfActivityId?: number;
    correctionReason?: string;
  }> = [];
  public async list(ticketId: number) { return this.items.filter((item) => item.ticketId === ticketId); }
}

export class MockTicketApprovalQuery implements ITicketApprovalQuery {
  public async getPending(ticketId: number) { return { required: true, approverIds: [`approver-${ticketId}`] }; }
}

export class MockTicketSlaReadGateway implements ITicketSlaReadGateway {
  public async get(_ticketId: number) { return { state: "OnTrack" as const }; }
  public async getMany(ticketIds: readonly number[]) {
    return {
      snapshots: new Map(ticketIds.map((ticketId) => [ticketId, { state: "OnTrack" as const }])),
      issues: new Map(),
    };
  }
}

export class MockTicketNotificationReadModel implements ITicketNotificationReadModel {
  public readonly items: Array<{ ticketId: number; type: string; channel: "Email" | "Teams"; status: "Pending" | "Sent" | "Failed"; retryCount: number; error?: string }> = [];
  public async list(ticketId: number) { return this.items.filter((item) => item.ticketId === ticketId); }
}

export class MockTicketWorkflowCapabilities implements ITicketWorkflowCapabilities {
  public async get(actor: ITicketActor, ticket: ITicketReadModel) {
    return {
      canAssign: actor.roles.includes("Agent") || actor.roles.includes("TeamLead"),
      canWork: ticket.status === "InProgress",
      canWait: ticket.status === "InProgress",
      canResolve: ticket.status === "InProgress",
      canWorklog: ticket.status === "InProgress",
      canApprove: ticket.status === "PendingApproval",
      canReject: ticket.status === "PendingApproval",
      canClose: ticket.status === "InProgress" || ticket.status === "Resolved",
      canReopen: ticket.status === "Closed" || ticket.status === "Cancelled",
      canCancel: ticket.status !== "Closed" && ticket.status !== "Cancelled",
      canEscalate: ticket.status !== "Closed" && ticket.status !== "Cancelled",
      canCorrectWorklog: actor.roles.includes("TeamLead"),
    };
  }
}

export class MockTicketMasterDataGateway implements ITicketMasterDataGateway {
  public readonly inactiveProjects = new Set<number>();
  public readonly inactiveCustomers = new Set<number>();
  public readonly deviceProjects = new Map<number, number>();
  public async validateCustomerAndSnapshot(customerId: number): Promise<import("../../contracts/ITicketContracts").ITicketCustomerSnapshot> {
    if (!Number.isInteger(customerId) || customerId <= 0) throw new Error("Customer identifier must be positive.");
    if (this.inactiveCustomers.has(customerId)) throw new Error("Customer is inactive.");
    return {
      id: customerId,
      code: `CUS-${customerId}`,
      name: `Customer ${customerId}`,
    };
  }

  public async validateAndSnapshot(input: {
    customerId: number;
    projectId: number;
    deviceId?: number;
    severityId?: number;
    priority?: string;
    ticketType?: string;
  }): Promise<IMasterDataSnapshot> {
    if (input.customerId <= 0 || input.projectId <= 0 || (input.severityId !== undefined && input.severityId <= 0)) throw new Error("Master data identifiers must be positive.");
    if (this.inactiveCustomers.has(input.customerId) || this.inactiveProjects.has(input.projectId)) throw new Error("Master data is inactive.");
    if (input.deviceId !== undefined && this.deviceProjects.get(input.deviceId) !== input.projectId) throw new Error("Device does not belong to project.");
    return {
      ...input,
      customerCode: `CUS-${input.customerId}`,
      projectCode: `PRJ-${input.projectId}`,
      projectName: `Project ${input.projectId}`,
      customerName: `Customer ${input.customerId}`,
      deviceCode: input.deviceId ? `DEV-${input.deviceId}` : undefined,
      deviceName: input.deviceId ? `Device ${input.deviceId}` : undefined,
      serialNumber: input.deviceId ? `SN-${input.deviceId}` : undefined,
    };
  }
}

export class MockTicketAccessGateway implements ITicketAccessGateway {
  public readonly deniedUsers = new Set<string>();
  public readonly actionCalls: string[] = [];
  public async canCreate(actor: ITicketActor): Promise<boolean> {
    return actor.userId.trim().length > 0 && !this.deniedUsers.has(actor.userId);
  }

  public async canPerform(actor: ITicketActor, _ticket: ITicketReadModel | undefined, _actionCode: string): Promise<boolean> {
    this.actionCalls.push(_actionCode);
    return actor.userId.trim().length > 0 && !this.deniedUsers.has(actor.userId) && !actor.roles.includes("Viewer");
  }

  public async canUpdate(actor: ITicketActor, _ticket: ITicketReadModel): Promise<boolean> {
    return actor.userId.trim().length > 0 && !this.deniedUsers.has(actor.userId) && !actor.roles.includes("Viewer");
  }
}

export class MockTicketRoutingGateway implements ITicketRoutingGateway {
  public async listActiveRoutingScopes(): Promise<readonly import("../../contracts/ITicketDependencyGateways").ITicketRoutingScopeOption[]> {
    return [];
  }

  public async getRoutingTaxonomy(): Promise<ITicketRoutingTaxonomy> {
    return {
      regions: ["Miền Bắc", "Miền Trung", "Miền Nam", "Toàn quốc"].map((region) => ({ value: region, label: region })),
      domains: [{ id: 1, value: "INFRA", label: "Hạ tầng" }],
      specializations: [{
        id: 11,
        value: "SYS-SRV-OS",
        label: "Hệ điều hành máy chủ",
        domainValue: "INFRA",
        domainLabel: "Hạ tầng",
      }],
    };
  }

  public async suggestTeam(input: import("../../contracts/ITicketDependencyGateways").ITicketRoutingContext): Promise<import("../../contracts/ITicketDependencyGateways").ITicketRoutingRecommendation> {
    const hasContext = Boolean(input.projectKey || input.customerKey || input.severity || input.slaKey || input.region);
    const suggestedTeam = hasContext ? {
      teamId: 7,
      teamCode: "TEAM-7",
      teamName: "Support Team 7",
      totalScore: 100,
      highestPriority: 10,
      matchReasons: ["Khớp Dự án: PRJ-2"],
      ...(input.domainKey && input.specializationKey
        ? { eligibleMemberIds: ["agent@example.com"], eligibleMemberCount: 1, matchReasons: ["Khớp Lĩnh vực và Chuyên môn mẫu"] }
        : {}),
    } : undefined;
    return {
      suggestedTeam,
      rankedTeams: suggestedTeam ? [suggestedTeam] : [],
      isConflict: false,
      requiresManualDispatch: !suggestedTeam,
      conflictReason: suggestedTeam ? undefined : "Không có dữ liệu định tuyến phù hợp.",
    };
  }
}

export class MockTicketSlaGateway implements ITicketSlaGateway {
  public readonly calls: string[] = [];
  public readonly states = new Map<number, string>();

  public async resolveOutOfScope(input: { slaCode: string }): Promise<{ severityId: number; snapshot: NonNullable<ITicketReadModel["slaSnapshot"]> }> {
    this.calls.push(`resolveOutOfScope:${input.slaCode}`);
    return {
      severityId: 15,
      snapshot: {
        policyCode: input.slaCode,
        policyRevisionLabel: "1.0",
        policyVersion: 1,
        state: "OnTrack",
      },
    };
  }

  public async startOutOfScope(ticket: ITicketReadModel, slaCode = "Out of scope"): Promise<NonNullable<ITicketReadModel["slaSnapshot"]>> {
    this.calls.push(`startOutOfScope:${ticket.id}:${slaCode}`);
    this.states.set(ticket.id, "OnTrack");
    return {
      policyCode: slaCode,
      policyRevisionLabel: "1.0",
      policyVersion: 1,
      state: "OnTrack",
    };
  }

  public async startCorrected(ticket: ITicketReadModel, projectId: number, severityId: number): Promise<NonNullable<ITicketReadModel["slaSnapshot"]>> {
    this.calls.push(`startCorrected:${ticket.id}:${projectId}:${severityId}`);
    this.states.set(ticket.id, "OnTrack");
    return { policyCode: "TEST-SLA", policyRevisionLabel: "1.0", policyVersion: 1, state: "OnTrack" };
  }

  public async validateConfiguration(_ticket: ITicketReadModel): Promise<NonNullable<ITicketReadModel["slaSnapshot"]>> {
    return {
      policyCode: "TEST-SLA",
      policyRevisionLabel: "1.0",
      policyVersion: 1,
      state: "OnTrack",
    };
  }

  public async start(ticket: ITicketReadModel): Promise<NonNullable<ITicketReadModel["slaSnapshot"]>> {
    this.calls.push(`start:${ticket.id}`);
    this.states.set(ticket.id, "OnTrack");
    return this.validateConfiguration(ticket);
  }

  public async get(ticketId: number): Promise<ITicketReadModel["slaSnapshot"]> {
    return this.states.has(ticketId) ? { state: "OnTrack" } : undefined;
  }

  public async signalMilestone(ticketId: number, milestone: string): Promise<void> {
    this.calls.push(`milestone:${ticketId}:${milestone}`);
  }

  public async pause(ticketId: number, reason: string): Promise<void> {
    if (reason !== "Customer" && reason !== "ApprovedHold") return;
    this.calls.push(`pause:${ticketId}:${reason}`);
    // Pause is workflow metadata; the SLA status remains the calculated
    // underlying state until the clock resumes.
    this.states.set(ticketId, this.states.get(ticketId) || "OnTrack");
  }

  public async resume(ticketId: number): Promise<void> {
    this.calls.push(`resume:${ticketId}`);
    this.states.set(ticketId, "OnTrack");
  }
}

export class MockTicketNotificationGateway implements ITicketNotificationGateway {
  public readonly events: Array<{ ticketId: number; type: string; actorId: string; templateType?: "Acknowledgement" | "Progress" | "Resolution" | "Closure" | "Escalation" }> = [];
  public failNext = false;
  public readonly outbox: Array<{ ticketId: number; type: string; actorId: string; status: "Sent" | "Failed" }> = [];

  public async notify(event: { ticketId: number; type: string; actorId: string; templateType?: "Acknowledgement" | "Progress" | "Resolution" | "Closure" | "Escalation" }): Promise<void> {
    if (this.failNext) { this.failNext = false; this.outbox.push({ ...event, status: "Failed" }); throw new Error("Mock notification transport failed."); }
    this.events.push(event);
    this.outbox.push({ ...event, status: "Sent" });
  }
}

export class MockTicketClosureFormGateway implements ITicketWorkflowFormGateway {
  public readonly submitted = new Map<number, number>();
  public async resolveForAction(_context: import("../../contracts/ITicketDependencyGateways").ITicketDynamicFormContext): Promise<import("../../contracts/ITicketDependencyGateways").ITicketResolvedDynamicForm> {
    return {
      templateCode: "MOCK-CLOSURE",
      version: 1,
      name: "Mock closure form",
      action: "Resolve" as const,
      fields: [],
    };
  }

  public async validateAndStore(input: import("../../contracts/ITicketDependencyGateways").ITicketDynamicFormSubmission): Promise<{
    response?: import("../../contracts/ITicketDependencyGateways").ITicketStoredFormResponse;
    findings: readonly import("../../contracts/ITicketDependencyGateways").ITicketDynamicFormFinding[];
  }> {
    const responseId = input.ticketId > 0 ? input.ticketId : 0;
    if (responseId > 0) this.submitted.set(input.ticketId, responseId);
    return {
      response: responseId > 0 ? {
        responseId,
        ticketId: input.ticketId,
        templateCode: input.templateCode,
        version: input.version,
        templateCodeVersion: `${input.templateCode}-v${input.version}`,
        responseSummary: "",
      } : undefined,
      findings: [],
    };
  }

  public async validate(ticketId: number, responseId: number, _context: import("../../contracts/ITicketDependencyGateways").ITicketDynamicFormContext): Promise<{ valid: boolean; responseId?: number }> {
    if (ticketId > 0 && responseId > 0) this.submitted.set(ticketId, responseId);
    return { valid: ticketId > 0 && !!responseId && responseId > 0, responseId };
  }
}

export class MockIntakeTicketSourceGateway implements IIntakeTicketSourceGateway {
  public readonly statuses = new Map<string, string>();
  public async isConfirmed(sourceId: string): Promise<boolean> { return sourceId === "Manual" || sourceId === "Portal" || this.statuses.get(sourceId) === "Confirmed"; }
  public confirm(sourceId: string): void { this.statuses.set(sourceId, "Confirmed"); }
}


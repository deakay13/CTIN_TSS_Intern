import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { ICurrentUser } from "@core/models";
import { AuthorizationService } from "@features/supportAccess/services";
import {
  MockPermissionActionRepository,
  MockPermissionAssignmentRepository,
  MockPermissionSetRepository,
  SharePointPermissionActionRepository,
  SharePointPermissionAssignmentRepository,
  SharePointPermissionSetRepository,
} from "@features/supportAccess/repositories";
import {
  SharePointSupportTeamRepository,
  SharePointTssEmployeeRepository,
  SupportTeamRepositoryMock,
  TssEmployeeRepositoryMock,
} from "@features/supportOrganization/repositories";
import { SupportOrganizationTeamMembershipProvider } from "@features/supportOrganization/services/PermissionPreviewPrincipalProviders";
import type { IPermissionAssignmentRepository } from "@features/supportAccess/repositories/interfaces";
import type { ISupportTeamRepository, ITssEmployeeRepository } from "@features/supportOrganization/repositories";
import SharePointTicketStore from "@features/tickets/adapters/sharepointAdapter/SharePointTicketStore";

import { RmaAccessService } from "@features/rma/access/RmaAccessService";
import type {
  IRmaAuthorizationPort,
  IRmaDeviceSnapshot,
  IRmaEmployeeDirectoryPort,
  IRmaEmployeeOption,
  IRmaMdmPort,
  IRmaNotificationPort,
  IRmaProjectSnapshot,
  IRmaRecipientPort,
  IRmaReplacementLineage,
  IRmaTicketPort,
  IRmaTicketSnapshot,
  IRmaVendorCommunicationPort,
  IRmaVendorOption,
} from "@features/rma/contracts/IRmaIntegrationPorts";
import type {
  IRmaAttachmentRepository,
  IRmaCaseRepository,
  IRmaEventRepository,
} from "@features/rma/contracts/IRmaRepositories";
import type { IRmaRuntime } from "@features/rma/contracts/IRmaRuntime";
import type { RmaPermissionActionCode } from "@features/rma/domain/RmaPermissions";
import {
  InMemoryRmaAttachmentRepository,
  InMemoryRmaCaseRepository,
  InMemoryRmaEventRepository,
} from "@features/rma/repositories/mock/InMemoryRmaRepositories";
import { SharePointRmaAttachmentRepository } from "@features/rma/repositories/sharepoint/SharePointRmaAttachmentRepository";
import { SharePointRmaCaseRepository } from "@features/rma/repositories/sharepoint/SharePointRmaCaseRepository";
import { SharePointRmaEventRepository } from "@features/rma/repositories/sharepoint/SharePointRmaEventRepository";
import { RmaCaseService } from "@features/rma/services/RmaCaseService";
import { RmaBulkCreateService } from "@features/rma/services/RmaBulkCreateService";
import { RmaBulkSubmitService } from "@features/rma/services/RmaBulkSubmitService";
import { RmaPostCommitEffects } from "@features/rma/services/RmaPostCommitEffects";
import { RmaReplacementCoordinator } from "@features/rma/services/RmaReplacementCoordinator";
import { RmaWorkflowService } from "@features/rma/services/RmaWorkflowService";

import { RmaAuthorizationAdapter } from "./RmaAuthorizationAdapter";
import { RmaDirectoryAdapter, type IRmaTeamLeadCandidate, type IRmaTeamLeadDirectorySource } from "./RmaDirectoryAdapter";
import { RmaMdmAdapter } from "./RmaMdmAdapter";
import { RmaMdmChangeSource } from "./RmaMdmChangeSource";
import { RmaNotificationAdapter } from "./RmaNotificationAdapter";
import { RmaTicketAdapter } from "./RmaTicketAdapter";
import {
  RmaVendorCommunicationAdapter,
  type ITicketCommunicationReadApi,
} from "./RmaVendorCommunicationAdapter";

export type { IRmaRuntime } from "@features/rma/contracts/IRmaRuntime";

class RmaEmployeeDirectoryAdapter implements IRmaEmployeeDirectoryPort {
  public constructor(private readonly repository: ITssEmployeeRepository) {}

  public async findByEmail(email: string): Promise<IRmaEmployeeOption | undefined> {
    const employee = await this.repository.getByUpn(email.trim().toLowerCase());
    return employee ? this.map(employee) : undefined;
  }

  public async getById(id: number): Promise<IRmaEmployeeOption | undefined> {
    const all = await this.repository.getAll();
    const employee = all.find((item) => Number(item.id) === id);
    return employee ? this.map(employee) : undefined;
  }

  public async listActive(): Promise<readonly IRmaEmployeeOption[]> {
    return (await this.repository.getAll())
      .filter((employee) => employee.status === "Active" && employee.isTssAllocated)
      .map((employee) => this.map(employee));
  }

  private map(employee: Awaited<ReturnType<ITssEmployeeRepository["getAll"]>>[number]): IRmaEmployeeOption {
    return {
      id: Number(employee.id),
      email: (employee.email || employee.upn).trim().toLowerCase(),
      displayName: employee.displayName || employee.email || employee.upn,
      active: employee.status === "Active" && employee.isTssAllocated,
    };
  }
}

class SharePointRmaTeamLeadSource implements IRmaTeamLeadDirectorySource {
  public constructor(
    private readonly assignments: Pick<IPermissionAssignmentRepository, "getAllAssignments">,
    private readonly teams: Pick<ISupportTeamRepository, "getTeamByCode" | "getTeamMembers">,
    private readonly employees: Pick<ITssEmployeeRepository, "getByEmployeeId">,
  ) {}

  public async listTeamLeadCandidates(assignedTeamKey?: string): Promise<readonly IRmaTeamLeadCandidate[]> {
    const assignments = (await this.assignments.getAllAssignments()).filter((assignment) =>
      assignment.isActive && assignment.permissionSetCode === "TKT_TEAM_LEAD",
    );
    const candidates: IRmaTeamLeadCandidate[] = [];
    for (const assignment of assignments) {
      if (assignment.principalType === "User") {
        candidates.push({
          principalType: "User", email: assignment.principalKey,
          active: true, permissionSetCode: "TKT_TEAM_LEAD",
        });
        continue;
      }
      if (assignment.principalType === "M365Group") {
        candidates.push({
          principalType: "M365Group", email: assignment.principalKey.indexOf("@") >= 0 ? assignment.principalKey : undefined,
          active: true, permissionSetCode: "TKT_TEAM_LEAD", verifiedMail: false,
        });
        continue;
      }
      if (assignedTeamKey && assignment.principalKey.toLowerCase() !== assignedTeamKey.toLowerCase()) continue;
      const team = await this.teams.getTeamByCode(assignment.principalKey);
      if (!team || team.status !== "Active") continue;
      const members = await this.teams.getTeamMembers(team.id);
      for (const member of members) {
        if (member.status !== "Active" || ["Leader", "PrimaryLeader"].indexOf(member.roleInTeam) < 0) continue;
        const employee = await this.employees.getByEmployeeId(member.employeeId);
        if (!employee || employee.status !== "Active") continue;
        candidates.push({
          principalType: "SupportTeam",
          email: employee.email || employee.upn,
          active: true,
          permissionSetCode: "TKT_TEAM_LEAD",
          teamRole: member.roleInTeam,
        });
      }
    }
    return candidates;
  }
}

class MockRmaAuthorization implements IRmaAuthorizationPort {
  public async evaluate(): Promise<boolean> { return true; }
  public async evaluateMany(
    _email: string,
    actions: readonly RmaPermissionActionCode[],
  ): Promise<Readonly<Record<RmaPermissionActionCode, boolean>>> {
    return actions.reduce<Record<RmaPermissionActionCode, boolean>>((result, action) => {
      result[action] = true; return result;
    }, {} as Record<RmaPermissionActionCode, boolean>);
  }
  public async evaluateSnapshot(
    _email: string,
    actions: readonly RmaPermissionActionCode[],
  ): Promise<Readonly<Record<RmaPermissionActionCode, boolean>>> {
    return this.evaluateMany(_email, actions);
  }
  public async evaluateResources(
    _email: string,
    _action: RmaPermissionActionCode,
    resources: readonly unknown[],
  ): Promise<readonly boolean[]> {
    return resources.map(() => true);
  }
}

class MockRmaTicketPort implements IRmaTicketPort {
  public readonly activities: unknown[] = [];
  private readonly ticket: IRmaTicketSnapshot = {
    id: 1, code: "TKT-MOCK-001", status: "InProgress", customerId: 1, customerCode: "CUS-MOCK",
    projectId: 1, projectCode: "PRJ-MOCK", deviceId: 1, serialNumber: "MOCK-OLD-001",
    assignedTeamKey: "TEAM-MOCK", primaryAssigneeEmail: "mock.user@ctin.vn", participantEmails: [],
  };
  public async getById(id: number): Promise<IRmaTicketSnapshot | undefined> {
    return id === this.ticket.id ? { ...this.ticket } : undefined;
  }
  public async appendActivity(input: unknown): Promise<void> { this.activities.push(input); }
}

class MockRmaMdmPort implements IRmaMdmPort {
  private readonly devices: IRmaDeviceSnapshot[] = [{
    id: 1, code: "DEV-MOCK-001", name: "Thiết bị mẫu", serialNumber: "MOCK-OLD-001",
    normalizedSerial: "MOCK-OLD-001", status: "Operating", vendorId: 1, vendorName: "Vendor mẫu", projectIds: [1],
  }];
  private project: IRmaProjectSnapshot = { id: 1, code: "PRJ-MOCK", name: "Dự án mẫu", customerId: 1, deviceIds: [1] };
  private readonly lineages = new Map<string, IRmaReplacementLineage>();
  public async getDeviceById(id: number): Promise<IRmaDeviceSnapshot | undefined> { return this.devices.find((item) => item.id === id); }
  public async getProjectById(id: number): Promise<IRmaProjectSnapshot | undefined> { return id === 1 ? { ...this.project } : undefined; }
  public async listEligibleDevices(projectId: number): Promise<readonly IRmaDeviceSnapshot[]> { return this.devices.filter((d) => d.projectIds.indexOf(projectId) >= 0); }
  public async searchProjectDevices(projectId: number, keyword: string, limit: number): Promise<readonly IRmaDeviceSnapshot[]> {
    const normalized = keyword.trim().toLowerCase();
    return this.devices.filter((device) => device.projectIds.indexOf(projectId) >= 0
      && [device.code, device.name || "", device.serialNumber].some((value) => value.toLowerCase().startsWith(normalized)))
      .slice(0, limit);
  }
  public async listVendors(): Promise<readonly IRmaVendorOption[]> { return [{ id: 1, code: "VENDOR-MOCK", name: "Vendor mẫu", active: true }]; }
  public normalizeSerial(value: string): string { return value.trim().toUpperCase(); }
  public async findByNormalizedSerial(value: string): Promise<IRmaDeviceSnapshot | undefined> {
    const normalized = this.normalizeSerial(value); return this.devices.find((item) => item.normalizedSerial === normalized);
  }
  public async ensureReplacementDevice(input: Parameters<IRmaMdmPort["ensureReplacementDevice"]>[0]): Promise<{ value: IRmaDeviceSnapshot; created: boolean }> {
    const existing = this.devices.find((item) => item.code === input.deviceCode);
    if (existing) return { value: existing, created: false };
    const created: IRmaDeviceSnapshot = {
      id: this.devices.length + 1, code: input.deviceCode, name: input.deviceName,
      serialNumber: input.normalizedSerial, normalizedSerial: this.normalizeSerial(input.normalizedSerial),
      status: input.status, partNumber: input.partNumber, installationLocation: input.installationLocation,
      vendorId: input.vendorId, projectIds: [],
    };
    this.devices.push(created); return { value: created, created: true };
  }
  public async ensureProjectDeviceMembership(input: { projectId: number; deviceId: number }): Promise<{ value: IRmaProjectSnapshot; changed: boolean }> {
    const changed = this.project.deviceIds.indexOf(input.deviceId) < 0;
    if (changed) this.project = { ...this.project, deviceIds: this.project.deviceIds.concat(input.deviceId) };
    const device = this.devices.find((item) => item.id === input.deviceId);
    if (device && device.projectIds.indexOf(input.projectId) < 0) Object.assign(device, { projectIds: device.projectIds.concat(input.projectId) });
    return { value: { ...this.project }, changed };
  }
  public async ensureOldDeviceReplaced(id: number): Promise<{ value: IRmaDeviceSnapshot; changed: boolean }> {
    const device = this.devices.find((item) => item.id === id) as IRmaDeviceSnapshot;
    const changed = device.status !== "Replaced"; if (changed) Object.assign(device, { status: "Replaced" });
    return { value: device, changed };
  }
  public async ensureReplacementLineage(input: Parameters<IRmaMdmPort["ensureReplacementLineage"]>[0]): Promise<{ value: IRmaReplacementLineage; created: boolean }> {
    const existing = this.lineages.get(input.replacementKey); if (existing) return { value: existing, created: false };
    const value = { id: this.lineages.size + 1, replacementKey: input.replacementKey, rmaCaseId: input.rmaCaseId, oldDeviceId: input.oldDeviceId, newDeviceId: input.newDeviceId };
    this.lineages.set(input.replacementKey, value); return { value, created: true };
  }
  public async resolveSerial(value: string): Promise<{ normalizedSerial: string; device?: IRmaDeviceSnapshot; project?: IRmaProjectSnapshot; customerId?: number }> {
    const normalizedSerial = this.normalizeSerial(value); const device = await this.findByNormalizedSerial(normalizedSerial);
    return device ? { normalizedSerial, device, project: { ...this.project }, customerId: this.project.customerId } : { normalizedSerial };
  }
}

class MockRmaEmployees implements IRmaEmployeeDirectoryPort {
  public constructor(private readonly current: IRmaEmployeeOption) {}
  public async findByEmail(email: string): Promise<IRmaEmployeeOption | undefined> { return email.trim().toLowerCase() === this.current.email ? this.current : undefined; }
  public async getById(id: number): Promise<IRmaEmployeeOption | undefined> { return id === this.current.id ? this.current : undefined; }
  public async listActive(): Promise<readonly IRmaEmployeeOption[]> { return [this.current]; }
}

class MockRmaNotifications implements IRmaNotificationPort {
  private sequence = 0;
  public async enqueue(): Promise<{ id: number; created: boolean }> { return { id: ++this.sequence, created: true }; }
  public async dispatch(ids: readonly number[]): Promise<{ sent: number; failed: number }> { return { sent: ids.length, failed: 0 }; }
}

class MockRmaRecipients implements IRmaRecipientPort {
  public async resolve(input: Parameters<IRmaRecipientPort["resolve"]>[0]): Promise<{
    readonly ownerEmails: readonly string[];
    readonly oldOwnerEmails: readonly string[];
    readonly actorEmails: readonly string[];
    readonly teamLeadEmails: readonly string[];
  }> {
    const normalize = (value?: string): string[] => value ? [value.trim().toLowerCase()] : [];
    return { ownerEmails: normalize(input.ownerEmail), oldOwnerEmails: normalize(input.oldOwnerEmail), actorEmails: normalize(input.actorEmail), teamLeadEmails: [] };
  }
}

const appPageUrl = (context: WebPartContext): string => {
  if (typeof window !== "undefined" && /^https?:/i.test(window.location.href)) return window.location.href.split("#")[0];
  return `${context.pageContext.web.absoluteUrl.replace(/\/$/, "")}/SitePages/TSS.aspx`;
};

export const createRmaRuntime = (
  context: WebPartContext,
  currentUser: ICurrentUser,
  isSharePointLive: boolean,
  ticketCommunicationReadApi?: ITicketCommunicationReadApi,
): IRmaRuntime => {
  const email = (currentUser.email || context.pageContext.user.email || "mock.user@ctin.vn").trim().toLowerCase();
  const displayName = currentUser.displayName || email;
  const communication = new RmaVendorCommunicationAdapter(ticketCommunicationReadApi);
  const mdmChanges = new RmaMdmChangeSource();

  let cases: IRmaCaseRepository;
  let events: IRmaEventRepository;
  let attachments: IRmaAttachmentRepository;
  let tickets: IRmaTicketPort;
  let mdm: IRmaMdmPort;
  let authorization: IRmaAuthorizationPort & { evaluateSnapshot?: MockRmaAuthorization["evaluateSnapshot"] | RmaAuthorizationAdapter["evaluateSnapshot"] };
  let employees: IRmaEmployeeDirectoryPort;
  let notifications: IRmaNotificationPort;
  let recipients: IRmaRecipientPort;

  if (isSharePointLive) {
    cases = new SharePointRmaCaseRepository(context);
    events = new SharePointRmaEventRepository(context);
    attachments = new SharePointRmaAttachmentRepository(context);
    tickets = new RmaTicketAdapter(new SharePointTicketStore(context), appPageUrl(context));
    mdm = new RmaMdmAdapter(context, undefined, mdmChanges.notify);
    const actionRepo = new SharePointPermissionActionRepository(context);
    const setRepo = new SharePointPermissionSetRepository(context);
    const assignmentRepo = new SharePointPermissionAssignmentRepository(context);
    const teamRepo = new SharePointSupportTeamRepository(context);
    const employeeRepo = new SharePointTssEmployeeRepository(context);
    authorization = new RmaAuthorizationAdapter(
      new AuthorizationService(actionRepo, setRepo, assignmentRepo),
      new SupportOrganizationTeamMembershipProvider(teamRepo),
      false,
    );
    employees = new RmaEmployeeDirectoryAdapter(employeeRepo);
    notifications = new RmaNotificationAdapter(context);
    recipients = new RmaDirectoryAdapter(
      employees,
      new SharePointRmaTeamLeadSource(assignmentRepo, teamRepo, employeeRepo),
      authorization,
    );
  } else {
    cases = new InMemoryRmaCaseRepository();
    events = new InMemoryRmaEventRepository();
    attachments = new InMemoryRmaAttachmentRepository();
    tickets = new MockRmaTicketPort();
    mdm = new MockRmaMdmPort();
    authorization = new MockRmaAuthorization();
    employees = new MockRmaEmployees({ id: 1, email, displayName, active: true });
    notifications = new MockRmaNotifications();
    recipients = new MockRmaRecipients();
  }

  const effects = new RmaPostCommitEffects(tickets, notifications, recipients, employees);
  const caseService = new RmaCaseService(cases, events, tickets, mdm, authorization, employees, effects);
  const bulkCreateService = new RmaBulkCreateService(caseService);
  const replacementCoordinator = new RmaReplacementCoordinator(cases, events, mdm, authorization, tickets, effects);
  const workflowService = new RmaWorkflowService(
    cases,
    events,
    authorization,
    tickets,
    communication,
    effects,
    undefined,
    mdm,
    replacementCoordinator,
  );
  const bulkSubmitService = new RmaBulkSubmitService(workflowService);
  const accessService = new RmaAccessService({
    evaluateSnapshot: (actorEmail, actions) => {
      if (!authorization.evaluateSnapshot) throw new Error("RMA access snapshot resolver is unavailable.");
      return authorization.evaluateSnapshot(actorEmail, actions);
    },
  });

  return {
    actor: { email, displayName, employeeId: isSharePointLive ? undefined : 1 },
    cases, events, attachments, tickets, mdm, authorization, communication,
    accessService, caseService, bulkCreateService, bulkSubmitService, workflowService, replacementCoordinator,
    subscribeMdmChanges: mdmChanges.subscribe,
    getOperationWarnings: (rmaCaseId) => effects.getWarnings(rmaCaseId),
  };
};

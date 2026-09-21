import type { PermissionAssignment } from "@features/supportAccess";
import type { ITssEmployee } from "@features/supportOrganization";
import type {
  ISlaRecipientContext,
  ISlaRecipientIdentity,
  SlaWarningRecipientTarget,
} from "@features/supportSla";
import { TEAM_MEMBER_ROLES } from "../../supportOrganization/constants";

import { SharePointPermissionAssignmentRepository } from "../../supportAccess/repositories/SharePointPermissionAssignmentRepository";
import { SharePointSupportTeamRepository } from "../../supportOrganization/repositories/SharePointSupportTeamRepository";
import { SharePointTssEmployeeRepository } from "../../supportOrganization/repositories/SharePointTssEmployeeRepository";
import type { ISlaTicketRecord } from "./SharePointSlaTicketReader";

/** Resolves warning recipients from Ticket context and the existing ADM assignment model. */
export default class SharePointSlaRecipientResolver {
  private directoryCache?: {
    expiresAt: number;
    assignments: readonly PermissionAssignment[];
    employees: readonly ITssEmployee[];
  };
  private employeeCache?: {
    expiresAt: number;
    employees: readonly ITssEmployee[];
  };
  private employeeRequest?: Promise<readonly ITssEmployee[]>;
  private readonly teamCache = new Map<string, ReturnType<SharePointSupportTeamRepository["getTeamByCode"]>>();
  private readonly teamMemberCache = new Map<string, ReturnType<SharePointSupportTeamRepository["getTeamMembers"]>>();

  public constructor(
    private readonly assignments: SharePointPermissionAssignmentRepository,
    private readonly teams: SharePointSupportTeamRepository,
    private readonly employees: SharePointTssEmployeeRepository,
  ) {}

  public async resolve(
    ticket: ISlaTicketRecord,
    targets: readonly SlaWarningRecipientTarget[],
  ): Promise<ISlaRecipientContext> {
    const requestedTargets = new Set(targets);
    const result: Partial<Record<SlaWarningRecipientTarget, string[]>> = {};
    const identities: Partial<Record<SlaWarningRecipientTarget, ISlaRecipientIdentity[]>> = {};
    requestedTargets.forEach((target) => { result[target] = []; });
    if (!requestedTargets.size) return { targets: result };

    const { assignments, employees } = await this.getDirectory();
    const activeEmployees = employees.filter((employee) => employee.status === "Active");

    if (requestedTargets.has("Assignee") && ticket.primaryAssigneeEmail) {
      const assigneeEmail = this.normalizeEmail(ticket.primaryAssigneeEmail);
      result.Assignee!.push(assigneeEmail);
    }
    if (requestedTargets.has("TicketCreator") && ticket.createdByEmail) {
      result.TicketCreator!.push(this.normalizeEmail(ticket.createdByEmail));
    }
    if (requestedTargets.has("TeamLead") && ticket.assignedTeamId) {
      result.TeamLead!.push(...await this.resolveTeamLead(String(ticket.assignedTeamId), activeEmployees));
    }
    if (requestedTargets.has("Leadership")) {
      for (const assignment of assignments) {
        if (!assignment.isActive || assignment.permissionSetCode !== "REP_LEADERSHIP_VIEWER") continue;
        if (!await this.matchesScope(assignment, ticket)) continue;
        result.Leadership!.push(...await this.resolveAssignment(assignment, activeEmployees));
      }
    }

    Object.keys(result).forEach((key) => {
      const target = key as SlaWarningRecipientTarget;
      result[target] = Array.from(new Set((result[target] || []).map(this.normalizeEmail).filter(Boolean)));
      const resolvedIdentities = this.toIdentities(result[target] || [], activeEmployees);
      if (resolvedIdentities.length) identities[target] = resolvedIdentities;
    });
    return { targets: result, identities };
  }

  /** Resolves historical notification recipients for display only. */
  public async resolveIdentities(
    emails: readonly string[],
  ): Promise<readonly ISlaRecipientIdentity[]> {
    const employees = await this.getEmployees();
    return this.toIdentities(emails, employees);
  }

  private toIdentities(
    emails: readonly string[],
    employees: readonly ITssEmployee[],
  ): ISlaRecipientIdentity[] {
    const employeeByIdentity = new Map<string, ITssEmployee>();
    employees.forEach((employee) => {
      [employee.email, employee.upn, employee.employeeId, employee.id].forEach((identity) => {
        const normalized = this.normalizeEmail(identity);
        if (normalized && !employeeByIdentity.has(normalized)) {
          employeeByIdentity.set(normalized, employee);
        }
      });
    });

    return emails.map((email) => {
      const normalizedEmail = this.normalizeEmail(email);
      const displayName = employeeByIdentity.get(normalizedEmail)?.displayName?.trim();
      return displayName && this.normalizeEmail(displayName) !== normalizedEmail
        ? { email: normalizedEmail, displayName }
        : { email: normalizedEmail };
    });
  }

  private async resolveTeamLead(
    teamId: string,
    employees: readonly ITssEmployee[],
  ): Promise<string[]> {
    const members = (await this.getTeamMembers(teamId)).filter((member) => member.status === "Active");
    const primaryLeaders = members.filter((member) => member.roleInTeam === TEAM_MEMBER_ROLES.PRIMARY_LEADER);
    const selected = primaryLeaders.length
      ? primaryLeaders
      : members.filter((member) => member.roleInTeam === TEAM_MEMBER_ROLES.BACKUP);
    const identities = new Set(selected.map((member) => member.employeeId.trim().toLowerCase()));
    return employees
      .filter((employee) => [employee.id, employee.employeeId, employee.upn, employee.email]
        .some((identity) => identities.has(identity.trim().toLowerCase())))
      .map((employee) => employee.email);
  }

  private async resolveAssignment(
    assignment: PermissionAssignment,
    employees: readonly ITssEmployee[],
  ): Promise<string[]> {
    if (assignment.principalType === "User") {
      const principal = assignment.principalKey.trim().toLowerCase();
      const employee = employees.find((item) => [item.email, item.upn, item.employeeId, item.id]
        .some((identity) => identity?.trim().toLowerCase() === principal));
      const email = employee?.email || (principal.indexOf("@") > 0 ? principal : "");
      return email ? [email] : [];
    }
    if (assignment.principalType === "M365Group") {
      // ADM stores a group address/key. Notification delivery accepts the
      // address directly when it is mail-enabled.
      return assignment.principalKey.indexOf("@") > 0 ? [assignment.principalKey] : [];
    }

    const team = await this.getTeam(assignment.principalKey);
    if (!team || team.status !== "Active") return [];
    const members = await this.getTeamMembers(team.id);
    const activeMemberIds = new Set(members
      .filter((member) => member.status === "Active")
      .map((member) => member.employeeId.trim().toLowerCase()));
    return employees
      .filter((employee) => [employee.id, employee.employeeId, employee.upn, employee.email]
        .some((identity) => activeMemberIds.has(identity.trim().toLowerCase())))
      .map((employee) => employee.email);
  }

  private async matchesScope(
    assignment: PermissionAssignment,
    ticket: ISlaTicketRecord,
  ): Promise<boolean> {
    let scope: { scopeType?: string; keys?: string[] };
    try {
      scope = JSON.parse(assignment.dataScopeJson || "{}") as { scopeType?: string; keys?: string[] };
    } catch {
      console.warn("Skipping SLA recipient assignment with invalid DataScopeJson.", { assignmentId: assignment.id });
      return false;
    }
    const keys = (scope.keys || []).map((key) => String(key).trim().toLowerCase());
    switch (scope.scopeType) {
      case "All": return true;
      case "Assigned":
        return assignment.principalType === "User" &&
          this.normalizeEmail(assignment.principalKey) === this.normalizeEmail(ticket.primaryAssigneeEmail || "");
      case "Project":
        return keys.indexOf(String(ticket.projectId).toLowerCase()) >= 0 ||
          (!!ticket.projectCode && keys.indexOf(ticket.projectCode.toLowerCase()) >= 0);
      case "Team":
        return (!!ticket.assignedTeamId && keys.indexOf(String(ticket.assignedTeamId)) >= 0) ||
          (!!ticket.assignedTeamCode && keys.indexOf(ticket.assignedTeamCode.toLowerCase()) >= 0);
      case "Region": {
        if (!ticket.region) return false;
        const expected = this.normalizeRegion(ticket.region);
        return keys.some((key) => this.normalizeRegion(key) === expected);
      }
      default:
        // Own/Participating/Customer need fields not owned by SLA. Do not
        // broaden delivery when the Ticket projection cannot prove the scope.
        return false;
    }
  }

  private normalizeEmail(value: string): string {
    return value.trim().toLowerCase();
  }

  private normalizeRegion(value: string): string {
    const normalized = value.trim().toLocaleLowerCase("vi-VN")
      .replace(/^miền\s+/, "")
      .replace(/\s+/g, " ");
    if (normalized === "bắc") return "north";
    if (normalized === "trung") return "central";
    if (normalized === "nam") return "south";
    if (normalized === "toàn quốc") return "all";
    return normalized;
  }

  private async getDirectory(): Promise<{
    assignments: readonly PermissionAssignment[];
    employees: readonly ITssEmployee[];
  }> {
    if (this.directoryCache && this.directoryCache.expiresAt > Date.now()) {
      return this.directoryCache;
    }
    const [assignments, employees] = await Promise.all([
      this.assignments.getAllAssignments(),
      this.getEmployees(),
    ]);
    this.teamCache.clear();
    this.teamMemberCache.clear();
    this.directoryCache = {
      assignments,
      employees,
      expiresAt: Date.now() + 30 * 1000,
    };
    return this.directoryCache;
  }

  private async getEmployees(): Promise<readonly ITssEmployee[]> {
    if (this.employeeCache && this.employeeCache.expiresAt > Date.now()) {
      return this.employeeCache.employees;
    }
    if (!this.employeeRequest) {
      this.employeeRequest = this.employees.getAll().then((employees) => {
        this.employeeCache = {
          employees,
          expiresAt: Date.now() + 30 * 1000,
        };
        return employees;
      });
    }
    try {
      return await this.employeeRequest;
    } finally {
      this.employeeRequest = undefined;
    }
  }

  private getTeam(teamCode: string): ReturnType<SharePointSupportTeamRepository["getTeamByCode"]> {
    const key = teamCode.trim().toLowerCase();
    const cached = this.teamCache.get(key);
    if (cached) return cached;
    const request = this.teams.getTeamByCode(teamCode);
    this.teamCache.set(key, request);
    return request;
  }

  private getTeamMembers(teamId: string): ReturnType<SharePointSupportTeamRepository["getTeamMembers"]> {
    const cached = this.teamMemberCache.get(teamId);
    if (cached) return cached;
    const request = this.teams.getTeamMembers(teamId);
    this.teamMemberCache.set(teamId, request);
    return request;
  }
}

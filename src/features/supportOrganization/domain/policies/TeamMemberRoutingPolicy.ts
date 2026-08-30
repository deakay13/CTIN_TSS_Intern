import { isRegionMatch } from '@features/supportCore';
import type { IEmployeeCapability, IEmployeeCapabilitySnapshot } from '../models/EmployeeCapability';
import type { ITeamMember } from '../models/TeamMember';
import type { ITssEmployee } from '../models/TssEmployee';
import type { IResolvedTeamRoutingContext } from './TeamRoutingProfilePolicy';
import type { ISupportTeam } from '../models/SupportTeam';

export interface ITeamMemberRoutingDecision {
  readonly eligible: boolean;
  /** Identity aliases are included so TKT can match email/UPN or EmployeeKey. */
  readonly eligibleMemberIds: readonly string[];
  readonly eligibleMemberCount: number;
  readonly reason?: string;
}

export class TeamMemberRoutingPolicy {
  public static evaluate(
    team: ISupportTeam,
    members: readonly ITeamMember[],
    employees: readonly ITssEmployee[],
    snapshot: IEmployeeCapabilitySnapshot,
    context: IResolvedTeamRoutingContext,
  ): ITeamMemberRoutingDecision {
    const activeMembers = members.filter(
      (member) => member.teamId === team.id && member.status === 'Active',
    );
    if (activeMembers.length === 0) {
      return {
        eligible: false,
        eligibleMemberIds: [],
        eligibleMemberCount: 0,
        reason: 'Nhóm không có thành viên đang hoạt động.',
      };
    }

    const eligibleMemberIds = activeMembers.reduce<string[]>((result, member) => {
      const employee = this.resolveEmployee(member.employeeId, employees, snapshot);
      if (!employee || employee.status !== 'Active') return result;

      const hasMatchingCapability = this.getEmployeeCapabilities(employee, snapshot)
        .some((capability) => this.isEligibleCapability(capability, snapshot, context));
      if (!hasMatchingCapability) return result;

      this.getIdentityAliases(member.employeeId, employee).forEach((identity) => {
        if (!result.includes(identity)) result.push(identity);
      });
      return result;
    }, []);

    return eligibleMemberIds.length > 0
      ? { eligible: true, eligibleMemberIds, eligibleMemberCount: this.countEligibleMembers(activeMembers, employees, snapshot, context) }
      : {
        eligible: false,
        eligibleMemberIds: [],
        eligibleMemberCount: 0,
        reason: `Không có thành viên có Chuyên môn ${context.specializationCode} đang hiệu lực trong nhóm${context.projectKey ? ` cho Dự án ${context.projectKey}` : ''}.`,
      };
  }

  private static countEligibleMembers(
    members: readonly ITeamMember[],
    employees: readonly ITssEmployee[],
    snapshot: IEmployeeCapabilitySnapshot,
    context: IResolvedTeamRoutingContext,
  ): number {
    return members.reduce((count, member) => {
      const employee = this.resolveEmployee(member.employeeId, employees, snapshot);
      return employee
        && employee.status === 'Active'
        && this.getEmployeeCapabilities(employee, snapshot).some((capability) => this.isEligibleCapability(capability, snapshot, context))
        ? count + 1
        : count;
    }, 0);
  }

  private static isEligibleCapability(
    capability: IEmployeeCapability,
    snapshot: IEmployeeCapabilitySnapshot,
    context: IResolvedTeamRoutingContext,
  ): boolean {
    if (!capability.isActive) return false;
    const specialization = snapshot.specializations.find((item) => item.id === capability.specializationId);
    const domain = snapshot.domains.find((item) => item.id === capability.domainId);
    const projectIsActive = capability.projectId === undefined
      || snapshot.projects.some((item) => item.id === capability.projectId && item.isActive);
    if (!specialization?.isActive || !domain?.isActive || !projectIsActive) return false;
    if (capability.domainId !== context.domainId) return false;
    if (capability.specializationId !== context.specializationId) return false;
    if (!isRegionMatch(capability.region, context.region)) return false;
    if (!this.matchesProject(capability, context.projectKey)) return false;

    const now = Date.now();
    const from = Date.parse(capability.effectiveFrom);
    if (!Number.isNaN(from) && from > now) return false;
    if (capability.effectiveTo) {
      const to = Date.parse(capability.effectiveTo);
      if (!Number.isNaN(to) && to < now) return false;
    }
    return true;
  }

  /** A capability without ProjectId is the explicit "all projects" capability. */
  private static matchesProject(
    capability: IEmployeeCapability,
    projectKey?: string,
  ): boolean {
    if (capability.projectId === undefined) return true;

    const normalizedProjectKey = projectKey?.trim().toLocaleLowerCase();
    if (!normalizedProjectKey) return false;

    return [capability.projectCode, String(capability.projectId)]
      .filter(Boolean)
      .some((value) => value!.trim().toLocaleLowerCase() === normalizedProjectKey);
  }

  private static resolveEmployee(
    rawIdentity: string,
    employees: readonly ITssEmployee[],
    snapshot: IEmployeeCapabilitySnapshot,
  ): ITssEmployee | undefined {
    const normalized = rawIdentity.trim().toLocaleLowerCase();
    const direct = employees.find((employee) => this.getIdentityAliases('', employee)
      .some((identity) => identity === normalized));
    if (direct) return direct;

    const reference = snapshot.employees.find((employee) =>
      String(employee.id) === rawIdentity
      || Boolean(employee.employeeCode && employee.employeeCode.toLocaleLowerCase() === normalized)
      || employee.title.toLocaleLowerCase() === normalized,
    );
    if (!reference) return undefined;

    return employees.find((employee) =>
      String(employee.id) === String(reference.id)
      || employee.employeeId.toLocaleLowerCase() === String(reference.employeeCode || '').toLocaleLowerCase(),
    );
  }

  private static getEmployeeCapabilities(
    employee: ITssEmployee,
    snapshot: IEmployeeCapabilitySnapshot,
  ): readonly IEmployeeCapability[] {
    const directMatches = snapshot.capabilities.filter(
      (capability) => capability.employeeId === Number(employee.id),
    );
    if (directMatches.length > 0) return directMatches;

    const reference = snapshot.employees.find((item) =>
      item.id === Number(employee.id)
      || Boolean(item.employeeCode && item.employeeCode.toLocaleLowerCase() === employee.employeeId.toLocaleLowerCase()),
    );
    return reference
      ? snapshot.capabilities.filter((capability) => capability.employeeId === reference.id)
      : [];
  }

  private static getIdentityAliases(rawIdentity: string, employee: ITssEmployee): string[] {
    return Array.from(new Set([
      rawIdentity,
      employee.id,
      employee.employeeId,
      employee.email,
      employee.upn,
    ]
      .map((value) => value.trim().toLocaleLowerCase())
      .filter(Boolean)));
  }
}

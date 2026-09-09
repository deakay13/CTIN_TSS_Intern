import { isRegionMatch } from '@features/supportCore';
import { normalizeTeamRegionKey, TEAM_REGIONS } from '../../constants';
import { EmployeeCapabilityPolicy } from './EmployeeCapabilityPolicy';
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
  /** Search projection: no criteria means active membership, not invented capability. */
  public static listAssignmentCandidates(
    team: ISupportTeam,
    members: readonly ITeamMember[],
    employees: readonly ITssEmployee[],
    snapshot: IEmployeeCapabilitySnapshot,
    context: { region?: string; projectKey?: string },
  ): { teamId: string; employeeId: string; employeeName: string; email: string; domainIds: number[]; specializationIds: number[];
    supportCapabilities: { domainId: number; specializationId?: number; region: string }[] }[] {
    if (team.status !== 'Active') return [];
    const seen = new Set<string>();
    return members.filter((member) => member.teamId === team.id && member.status === 'Active').flatMap((member) => {
      const employee = this.resolveEmployee(member.employeeId, employees, snapshot);
      if (!employee || employee.status !== 'Active') return [];
      const reference = snapshot.employees.find((item) => String(item.id) === employee.id
        || Boolean(item.employeeCode && item.employeeCode.toLocaleLowerCase() === employee.employeeId.toLocaleLowerCase()));
      if (reference && !reference.isActive) return [];
      const email = (employee.email || employee.upn).trim().toLocaleLowerCase();
      if (!email || seen.has(email)) return [];
      seen.add(email);
      const effectiveCapabilities = this.getEmployeeCapabilities(employee, snapshot)
        .filter((capability) => this.isEligibleCapability(capability, snapshot, {
          region: normalizeTeamRegionKey(context.region) || '', projectKey: context.projectKey,
          domainId: capability.domainId, specializationId: capability.specializationId,
          domainCode: '', domainName: '',
        }));
      const specializationIds = effectiveCapabilities.map((capability) => capability.specializationId)
        .filter((id): id is number => id !== undefined);
      return [{ teamId: team.id, employeeId: employee.employeeId,
        employeeName: reference?.title || employee.displayName, email,
        domainIds: Array.from(new Set(effectiveCapabilities.map((capability) => capability.domainId))),
        specializationIds: Array.from(new Set(specializationIds)),
        supportCapabilities: effectiveCapabilities.map((capability) => ({
          domainId: capability.domainId, specializationId: capability.specializationId,
          region: normalizeTeamRegionKey(capability.region) || '',
        })) }];
    });
  }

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
        reason: `Không có thành viên có ${context.specializationCode ? `Chuyên môn ${context.specializationCode}` : `năng lực thuộc Lĩnh vực ${context.domainCode}`} đang hiệu lực trong nhóm${context.projectKey ? ` cho Dự án ${context.projectKey}` : ''}.`,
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
    if (!EmployeeCapabilityPolicy.isActiveTaxonomyCapability(capability, snapshot)) return false;
    if (capability.domainId !== context.domainId) return false;
    if (context.specializationId !== undefined && capability.specializationId !== context.specializationId) return false;
    // A nationwide source permits regional support; a specific source still constrains coverage.
    if (normalizeTeamRegionKey(context.region) !== TEAM_REGIONS.ALL
      && !isRegionMatch(capability.region, context.region)) return false;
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

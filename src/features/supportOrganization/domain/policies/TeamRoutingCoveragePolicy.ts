import { isRegionMatch } from '@features/supportCore';
import { TEAM_REGIONS, normalizeTeamRegionKey } from '../../constants';
import type { IEmployeeCapability, IEmployeeCapabilitySnapshot } from '../models/EmployeeCapability';
import type { ITeamRoutingCoverage, ITeamRoutingCoverageProject, ITeamRoutingCoverageSpecialization } from '../models/TeamRoutingProfile';
import type { ISupportTeam } from '../models/SupportTeam';
import type { ITeamMember } from '../models/TeamMember';
import type { ITssEmployee } from '../models/TssEmployee';

/** Pure projection of the effective capability matrix into team coverage. */
export class TeamRoutingCoveragePolicy {
  public static build(
    team: ISupportTeam,
    members: readonly ITeamMember[],
    employees: readonly ITssEmployee[],
    snapshot: IEmployeeCapabilitySnapshot | undefined,
  ): ITeamRoutingCoverage {
    const activeMembers = members.filter(
      (member) => member.teamId === team.id && member.status === 'Active',
    );
    const specializationMap = new Map<string, {
      readonly capability: IEmployeeCapability;
      readonly memberIds: Set<string>;
      readonly projects: Map<string, ITeamRoutingCoverageProject>;
      appliesToAllProjects: boolean;
    }>();
    const projectMap = new Map<string, ITeamRoutingCoverageProject>();
    const coveredMemberIds = new Set<string>();
    let activeCapabilityCount = 0;
    let appliesToAllProjects = false;

    if (snapshot) {
      activeMembers.forEach((member) => {
        const employee = this.resolveEmployee(member.employeeId, employees, snapshot);
        if (!employee || employee.status !== 'Active') return;

        this.getEmployeeCapabilities(employee, snapshot)
          .filter((capability) => this.isEffective(capability))
          .filter((capability) => this.isActiveTaxonomyCapability(capability, snapshot))
          .filter((capability) => this.matchesTeamRegion(capability.region, team.region))
          .forEach((capability) => {
            activeCapabilityCount += 1;
            coveredMemberIds.add(member.employeeId);

            const specializationKey = `${capability.domainId}:${capability.specializationId}`;
            const existingSpecialization = specializationMap.get(specializationKey);
            if (existingSpecialization) {
              existingSpecialization.memberIds.add(member.employeeId);
            } else {
              specializationMap.set(specializationKey, {
                capability,
                memberIds: new Set([member.employeeId]),
                projects: new Map(),
                appliesToAllProjects: false,
              });
            }

            const specializationCoverage = specializationMap.get(specializationKey)!;

            if (capability.projectId === undefined) {
              appliesToAllProjects = true;
              specializationCoverage.appliesToAllProjects = true;
              return;
            }

            const projectReference = snapshot.projects.find((project) => project.id === capability.projectId);
            const projectCode = capability.projectCode || projectReference?.code || String(capability.projectId);
            const projectKey = projectCode.toLocaleLowerCase();
            if (!projectMap.has(projectKey)) {
              const project = {
                id: capability.projectId,
                code: projectCode,
                name: capability.projectTitle || projectReference?.title,
              };
              projectMap.set(projectKey, project);
              specializationCoverage.projects.set(projectKey, project);
            } else {
              specializationCoverage.projects.set(projectKey, projectMap.get(projectKey)!);
            }
          });
      });
    }

    const specializations: ITeamRoutingCoverageSpecialization[] = Array.from(specializationMap.values())
      .map(({ capability, memberIds, projects: specializationProjects, appliesToAllProjects: specializationAppliesToAllProjects }) => ({
        id: capability.specializationId,
        code: capability.specializationCode,
        name: capability.specializationTitle,
        domainId: capability.domainId,
        memberCount: memberIds.size,
        projects: Array.from(specializationProjects.values()).sort((left, right) => left.code.localeCompare(right.code)),
        appliesToAllProjects: specializationAppliesToAllProjects,
      }))
      .sort((left, right) => left.code.localeCompare(right.code) || left.name.localeCompare(right.name));

    const projects = Array.from(projectMap.values())
      .sort((left, right) => left.code.localeCompare(right.code));

    return {
      teamId: team.id,
      teamCode: team.teamCode,
      region: team.region,
      activeMemberCount: coveredMemberIds.size,
      activeCapabilityCount,
      specializations,
      projects,
      appliesToAllProjects,
    };
  }

  private static resolveEmployee(
    rawIdentity: string,
    employees: readonly ITssEmployee[],
    snapshot: IEmployeeCapabilitySnapshot,
  ): ITssEmployee | undefined {
    const normalized = rawIdentity.trim().toLocaleLowerCase();
    const direct = employees.find((employee) => [
      String(employee.id),
      employee.employeeId,
      employee.email,
      employee.upn,
      employee.displayName,
    ].some((identity) => identity && identity.trim().toLocaleLowerCase() === normalized));
    if (direct) return direct;

    const reference = snapshot.employees.find((employee) =>
      String(employee.id) === rawIdentity
      || Boolean(employee.employeeCode && employee.employeeCode.toLocaleLowerCase() === normalized)
      || employee.title.toLocaleLowerCase() === normalized,
    );
    if (!reference) return undefined;

    return employees.find((employee) => String(employee.id) === String(reference.id)
      || employee.employeeId.toLocaleLowerCase() === String(reference.employeeCode || '').toLocaleLowerCase());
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

  private static isEffective(capability: IEmployeeCapability): boolean {
    if (!capability.isActive) return false;

    const now = Date.now();
    const from = Date.parse(capability.effectiveFrom);
    if (!Number.isNaN(from) && from > now) return false;

    if (capability.effectiveTo) {
      const to = Date.parse(capability.effectiveTo);
      if (!Number.isNaN(to) && to < now) return false;
    }
    return true;
  }

  private static isActiveTaxonomyCapability(
    capability: IEmployeeCapability,
    snapshot: IEmployeeCapabilitySnapshot,
  ): boolean {
    const specialization = snapshot.specializations.find((item) => item.id === capability.specializationId);
    const domain = snapshot.domains.find((item) => item.id === capability.domainId);
    const projectIsActive = capability.projectId === undefined
      || snapshot.projects.some((item) => item.id === capability.projectId && item.isActive);
    return Boolean(specialization?.isActive && domain?.isActive && projectIsActive);
  }

  private static matchesTeamRegion(capabilityRegion?: string, teamRegion?: string): boolean {
    if (normalizeTeamRegionKey(teamRegion) === TEAM_REGIONS.ALL) return true;
    return isRegionMatch(capabilityRegion, teamRegion);
  }
}

import type { ITssEmployee } from '../models/TssEmployee';
import type {
  IEmployeeCapability,
  IEmployeeCapabilitySnapshot,
} from '../models/EmployeeCapability';
import { isRegionMatch } from '@features/supportCore';
import { TEAM_REGIONS, normalizeTeamRegionKey } from '../../constants';

export interface ITeamMemberEligibilityFilter {
  readonly region?: string;
  readonly domainId?: number;
  readonly specializationId?: number;
  /** Fail closed while the capability matrix is required but unavailable. */
  readonly requireCapability?: boolean;
}

/**
 * Resolves the employees that can be suggested while a support team is being
 * configured. A team has no Domain field of its own; when the capability
 * matrix is available, any effective capability matching explicit filters makes
 * an employee eligible. This allows one team to contain members from several
 * Domains and Specializations.
 */
export class TeamMemberEligibilityPolicy {
  public static filterEmployees(
    employees: readonly ITssEmployee[],
    snapshot: IEmployeeCapabilitySnapshot | undefined,
    filter: ITeamMemberEligibilityFilter,
  ): ITssEmployee[] {
    return employees
      .filter((employee) => this.isEligible(employee, snapshot, filter))
      .sort((left, right) => left.displayName.localeCompare(right.displayName));
  }

  public static isEligible(
    employee: ITssEmployee,
    snapshot: IEmployeeCapabilitySnapshot | undefined,
    filter: ITeamMemberEligibilityFilter,
  ): boolean {
    if (employee.status !== 'Active') return false;

    const hasTaxonomyFilter = filter.domainId !== undefined || filter.specializationId !== undefined;

    if (!hasTaxonomyFilter) {
      if (filter.requireCapability && !snapshot) return false;
      if (snapshot) {
        return this.getMatchingCapabilities(employee, snapshot, filter).length > 0;
      }
      if (!filter.region || filter.region === 'ALL' || normalizeTeamRegionKey(filter.region) === TEAM_REGIONS.ALL) return true;
      if (isRegionMatch(employee.region, filter.region)) return true;
      return false;
    }

    if (!snapshot) return false;

    return this.getMatchingCapabilities(employee, snapshot, filter).length > 0;
  }

  public static getMatchingCapabilities(
    employee: ITssEmployee,
    snapshot: IEmployeeCapabilitySnapshot | undefined,
    filter: ITeamMemberEligibilityFilter,
  ): IEmployeeCapability[] {
    if (employee.status !== 'Active' || !snapshot) return [];

    return this.getEmployeeCapabilities(employee, snapshot)
      .filter((capability) => this.isActiveTaxonomyCapability(capability, snapshot))
      .filter((capability) => this.isCurrentlyEffective(capability))
      .filter((capability) => this.matchesTeamRegion(capability.region, filter.region))
      .filter((capability) =>
        filter.domainId === undefined || capability.domainId === filter.domainId)
      .filter((capability) =>
        filter.specializationId === undefined
        || capability.specializationId === filter.specializationId);
  }

  private static matchesTeamRegion(capabilityRegion?: string, teamRegion?: string): boolean {
    if (!teamRegion) return true;
    if (normalizeTeamRegionKey(teamRegion) === TEAM_REGIONS.ALL) return true;
    return isRegionMatch(capabilityRegion, teamRegion);
  }

  private static getEmployeeCapabilities(
    employee: ITssEmployee,
    snapshot: IEmployeeCapabilitySnapshot,
  ): IEmployeeCapability[] {
    const employeeId = Number(employee.id);
    const directMatches = snapshot.capabilities.filter((capability) => capability.employeeId === employeeId);
    if (directMatches.length > 0) return directMatches.slice();

    const reference = snapshot.employees.find((item) =>
      item.id === employeeId
      || Boolean(item.employeeCode && item.employeeCode.toLocaleLowerCase() === employee.employeeId.toLocaleLowerCase())
      || item.title.toLocaleLowerCase() === employee.displayName.toLocaleLowerCase()
    );
    if (!reference) return [];

    return snapshot.capabilities.filter((capability) => capability.employeeId === reference.id);
  }

  private static isCurrentlyEffective(capability: IEmployeeCapability): boolean {
    if (!capability.isActive) return false;

    const now = Date.now();
    const effectiveFrom = Date.parse(capability.effectiveFrom);
    if (!Number.isNaN(effectiveFrom) && effectiveFrom > now) return false;

    if (capability.effectiveTo) {
      const effectiveTo = Date.parse(capability.effectiveTo);
      if (!Number.isNaN(effectiveTo) && effectiveTo < now) return false;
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
}

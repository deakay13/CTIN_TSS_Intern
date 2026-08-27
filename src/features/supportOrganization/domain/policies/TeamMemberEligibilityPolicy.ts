import type { ITssEmployee } from '../models/TssEmployee';
import type {
  IEmployeeCapability,
  IEmployeeCapabilitySnapshot,
} from '../models/EmployeeCapability';
import { isRegionMatch } from '@features/supportCore';

export interface ITeamMemberEligibilityFilter {
  readonly region?: string;
  readonly domainId?: number;
  readonly specializationId?: number;
}

/**
 * Resolves the employees that can be suggested while a support team is being
 * configured. The policy deliberately uses the capability contract that is
 * available today: Domain/Specialization/Region. Technology is kept in the
 * taxonomy selector and is represented by its parent Specialization until the
 * employee capability contract has a technology relation.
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
    const employeeCapabilities = snapshot
      ? this.getEmployeeCapabilities(employee, snapshot).filter((capability) => this.isCurrentlyEffective(capability))
      : [];

    if (!hasTaxonomyFilter) {
      if (!filter.region || filter.region === 'ALL') return true;
      if (isRegionMatch(employee.region, filter.region)) return true;
      return employeeCapabilities.some((capability) => isRegionMatch(capability.region, filter.region));
    }

    if (!snapshot) return false;

    return employeeCapabilities.some((capability) => {
      if (!isRegionMatch(capability.region, filter.region)) return false;
      if (filter.domainId !== undefined && capability.domainId !== filter.domainId) return false;
      if (filter.specializationId !== undefined && capability.specializationId !== filter.specializationId) return false;
      return true;
    });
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
}


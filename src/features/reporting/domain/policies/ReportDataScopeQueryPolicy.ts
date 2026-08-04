import type { IReportAuthorizedRequest } from "../models/ReportAuthorizedRequest";
import type { IReportEffectiveDataScope } from "../models/ReportAuthorization";
import type { IReportFilterOptionSnapshot } from "../models/ReportFilterOptions";

export interface IReportDataScopeQuery {
  readonly all: boolean;
  readonly customerIds: readonly number[];
  readonly projectIds: readonly number[];
  readonly teamIds: readonly number[];
  readonly assignedEmail?: string;
}

const normalize = (value: string): string => value.trim().toLowerCase();

export class ReportDataScopeQueryPolicy {
  public resolve(
    request: IReportAuthorizedRequest,
    options: IReportFilterOptionSnapshot,
  ): IReportDataScopeQuery {
    return this.forScope(request.scope, options);
  }

  public forScope(
    scope: IReportEffectiveDataScope,
    options: IReportFilterOptionSnapshot,
  ): IReportDataScopeQuery {
    if (scope.all) {
      return { all: true, customerIds: [], projectIds: [], teamIds: [] };
    }
    // We refuse dynamic variants without an explicitly verified list schema.
    // Assigned is safe because PrimaryAssignee is verified by the report schema.
    if (scope.own || scope.participating) throw new Error("REPORT_DATA_SCOPE_SCHEMA_UNAVAILABLE");
    const customerIds = new Set<number>();
    const projectIds = new Set<number>();
    const teamIds = new Set<number>();
    const scopedRegions = new Set(scope.regions.map(normalize));
    const scopedCustomers = new Set(scope.customers.map(normalize));
    const scopedProjects = new Set(scope.projects.map(normalize));
    const scopedTeams = new Set(scope.teams.map(normalize));
    options.customers.forEach((customer) => {
      if (scopedRegions.has(normalize(customer.regionKey)) || scopedCustomers.has(normalize(customer.key))) {
        customerIds.add(customer.id);
      }
    });
    options.projects.forEach((project) => {
      if (scopedProjects.has(normalize(project.key))) projectIds.add(project.id);
    });
    options.teams.forEach((team) => {
      if (scopedTeams.has(normalize(team.key))) teamIds.add(team.id);
    });
    const assignedEmail = scope.assigned && scope.actorEmail
      ? scope.actorEmail.trim().toLowerCase()
      : undefined;
    if (customerIds.size + projectIds.size + teamIds.size === 0 && !assignedEmail) {
      throw new Error("REPORT_DATA_SCOPE_EMPTY");
    }
    return {
      all: false,
      customerIds: Array.from(customerIds).sort((left, right) => left - right),
      projectIds: Array.from(projectIds).sort((left, right) => left - right),
      teamIds: Array.from(teamIds).sort((left, right) => left - right),
      assignedEmail,
    };
  }
}

export default ReportDataScopeQueryPolicy;

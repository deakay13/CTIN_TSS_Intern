import { normalizeRegionCode } from "@features/supportCore";

import type { IReportAuthorizedRequest } from "../models/ReportAuthorizedRequest";
import type { IReportEffectiveDataScope } from "../models/ReportAuthorization";
import type { IReportFilterOptionSnapshot } from "../models/ReportFilterOptions";

export interface IReportDataScopeClause {
  readonly all: boolean;
  readonly customerIds: readonly number[];
  readonly projectIds: readonly number[];
  readonly teamIds: readonly number[];
  readonly createdByEmail?: string;
  readonly assignedEmail?: string;
  readonly participantTicketIds: readonly number[];
}

/**
 * A scope is an OR clause. Multiple clauses are joined with AND so callers
 * can safely apply the intersection of two independently granted actions.
 */
export interface IReportDataScopeQuery extends IReportDataScopeClause {
  readonly constraints?: readonly IReportDataScopeClause[];
}

export interface IReportParticipantScopeProvider {
  loadActiveTicketIds(participantEmail: string, signal?: AbortSignal): Promise<readonly number[]>;
}

const normalize = (value: string): string => value.trim().toLowerCase();

const cloneClause = (scope: IReportDataScopeClause): IReportDataScopeClause => ({
  all: scope.all,
  customerIds: [...scope.customerIds],
  projectIds: [...scope.projectIds],
  teamIds: [...scope.teamIds],
  createdByEmail: scope.createdByEmail,
  assignedEmail: scope.assignedEmail,
  participantTicketIds: [...scope.participantTicketIds],
});

export const intersectReportDataScopes = (
  ...scopes: readonly IReportDataScopeQuery[]
): IReportDataScopeQuery => {
  const constraints = scopes.flatMap((scope) => {
    if (scope.all) return [];
    return (scope.constraints && scope.constraints.length > 0
      ? scope.constraints
      : [scope]).map(cloneClause);
  });
  if (constraints.length === 0) {
    return { all: true, customerIds: [], projectIds: [], teamIds: [], participantTicketIds: [] };
  }
  if (constraints.length === 1) return constraints[0];
  return {
    all: false,
    customerIds: [],
    projectIds: [],
    teamIds: [],
    participantTicketIds: [],
    constraints,
  };
};

export class ReportDataScopeQueryPolicy {
  public constructor(
    private readonly participantScope?: IReportParticipantScopeProvider,
  ) {}

  public async resolve(
    request: IReportAuthorizedRequest,
    options: IReportFilterOptionSnapshot,
    signal?: AbortSignal,
  ): Promise<IReportDataScopeQuery> {
    return this.forScope(request.scope, options, signal);
  }

  public async forScope(
    scope: IReportEffectiveDataScope,
    options: IReportFilterOptionSnapshot,
    signal?: AbortSignal,
  ): Promise<IReportDataScopeQuery> {
    if (scope.all) {
      return { all: true, customerIds: [], projectIds: [], teamIds: [], participantTicketIds: [] };
    }
    if (!scope.actorEmail.trim()) throw new Error("REPORT_DATA_SCOPE_INVALID");
    const customerIds = new Set<number>();
    const projectIds = new Set<number>();
    const teamIds = new Set<number>();
    const scopedRegions = new Set(scope.regions.map(normalizeRegionCode));
    const hasAllRegions = scopedRegions.has("ALL");
    const scopedCustomers = new Set(scope.customers.map(normalize));
    const scopedProjects = new Set(scope.projects.map(normalize));
    const scopedTeams = new Set(scope.teams.map(normalize));
    options.customers.forEach((customer) => {
      const customerRegion = normalizeRegionCode(customer.regionKey);
      const regionMatches = hasAllRegions
        || customerRegion === "NATIONWIDE"
        || customerRegion === "ALL"
        || !customerRegion
        || scopedRegions.has(customerRegion);
      if (regionMatches || scopedCustomers.has(normalize(customer.key))) {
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
    const createdByEmail = scope.own ? scope.actorEmail.trim().toLowerCase() : undefined;
    const participantTicketIds = scope.participating
      ? await this.loadParticipantTicketIds(scope.actorEmail, signal)
      : [];
    if (customerIds.size + projectIds.size + teamIds.size === 0 && !assignedEmail && !createdByEmail && participantTicketIds.length === 0) {
      throw new Error("REPORT_DATA_SCOPE_EMPTY");
    }
    return {
      all: false,
      customerIds: Array.from(customerIds).sort((left, right) => left - right),
      projectIds: Array.from(projectIds).sort((left, right) => left - right),
      teamIds: Array.from(teamIds).sort((left, right) => left - right),
      createdByEmail,
      assignedEmail,
      participantTicketIds,
    };
  }

  private async loadParticipantTicketIds(
    email: string,
    signal?: AbortSignal,
  ): Promise<readonly number[]> {
    if (!this.participantScope) throw new Error("REPORT_DATA_SCOPE_SCHEMA_UNAVAILABLE");
    const ids = await this.participantScope.loadActiveTicketIds(email, signal);
    if (!Array.isArray(ids) || ids.some((id) => !Number.isInteger(id) || id <= 0)) {
      throw new Error("REPORT_DATA_SCOPE_SCHEMA_INVALID");
    }
    return Array.from(new Set(ids)).sort((left, right) => left - right);
  }
}

export default ReportDataScopeQueryPolicy;

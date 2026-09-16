import { normalizeRegionCode } from "@features/supportCore";

import type { IReportEffectiveDataScope } from "../models/ReportAuthorization";
import type { IReportFilterOptionSnapshot } from "../models/ReportFilterOptions";

type MutablePartial<T> = { -readonly [K in keyof T]?: T[K] };

const keyed = (values: readonly string[]): Set<string> => new Set(values.map((value) => value.trim().toLowerCase()));
const includes = (allowed: Set<string>, value: string): boolean => allowed.has(value.trim().toLowerCase());
const regionMatches = (regionKey: string, scopedRegions: Set<string>, hasAllRegions: boolean): boolean => {
  const normalized = normalizeRegionCode(regionKey);
  return hasAllRegions
    || normalized === "NATIONWIDE"
    || normalized === "ALL"
    || !normalized
    || scopedRegions.has(normalized);
};

export class ReportDataScopeOptionPolicy {
  public restrict(
    snapshot: IReportFilterOptionSnapshot,
    scope: IReportEffectiveDataScope,
  ): IReportFilterOptionSnapshot {
    if (scope.all) return snapshot;
    // Dynamic scopes are resolved against Tickets at query time. There is no
    // safe master-data projection for them, so do not disclose unrestricted
    // filter values while still allowing the scoped default query.
    if (scope.own || scope.assigned || scope.participating) return this.emptySnapshot();
    const regions = new Set(scope.regions.map(normalizeRegionCode));
    const hasAllRegions = regions.has("ALL");
    const customers = keyed(scope.customers);
    const projects = keyed(scope.projects);
    const teams = keyed(scope.teams);
    const restrictedRegions = scope.regions.length > 0
      ? hasAllRegions
        ? snapshot.regions
        : snapshot.regions.filter((option) => regionMatches(option.key, regions, hasAllRegions))
      : [];
    const allowedCustomerIds = new Set<number>([
      ...snapshot.customers.filter((option) =>
        includes(customers, option.key) || regionMatches(option.regionKey, regions, hasAllRegions),
      ).map((option) => option.id),
    ]);
    const restrictedCustomers = snapshot.customers.filter((option) => allowedCustomerIds.has(option.id));
    const restrictedProjects = snapshot.projects.filter((option) =>
      includes(projects, option.key) || allowedCustomerIds.has(option.customerId),
    );
    const restrictedTeams = scope.teams.length > 0
      ? snapshot.teams.filter((option) => includes(teams, option.key))
      : [];
    const allowedTeamIds = new Set(restrictedTeams.map((option) => option.id));
    return {
      ...snapshot,
      regions: restrictedRegions.map((region) => ({
        ...region,
        customerIds: region.customerIds.filter((id) => allowedCustomerIds.has(id)),
      })),
      customers: restrictedCustomers,
      projects: restrictedProjects,
      teams: restrictedTeams,
      assignees: snapshot.assignees.filter((option) => option.teamIds.some((id) => allowedTeamIds.has(id))),
    };
  }

  public restrictPartial(
    partial: Partial<IReportFilterOptionSnapshot>,
    scope: IReportEffectiveDataScope,
  ): Partial<IReportFilterOptionSnapshot> {
    if (scope.all) return partial;
    if (scope.own || scope.assigned || scope.participating) {
      const result: MutablePartial<IReportFilterOptionSnapshot> = {};
      Object.keys(partial).forEach((field) => {
        (result as Record<string, unknown>)[field] = [];
      });
      return result;
    }
    const blank: IReportFilterOptionSnapshot = {
      regions: partial.regions || [], customers: partial.customers || [], projects: partial.projects || [],
      teams: partial.teams || [], assignees: partial.assignees || [], ticketTypes: partial.ticketTypes || [],
      severities: partial.severities || [], statuses: partial.statuses || [], slaStatuses: partial.slaStatuses || [],
    };
    const restricted = this.restrict(blank, scope);
    const result: MutablePartial<IReportFilterOptionSnapshot> = { ...partial };
    (["regions", "customers", "projects", "teams", "assignees"] as const).forEach((field) => {
      if (field in partial) result[field] = restricted[field] as never;
    });
    return result;
  }

  private emptySnapshot(): IReportFilterOptionSnapshot {
    return {
      regions: [], customers: [], projects: [], teams: [], assignees: [],
      ticketTypes: [], severities: [], statuses: [], slaStatuses: [],
    };
  }
}

export default ReportDataScopeOptionPolicy;

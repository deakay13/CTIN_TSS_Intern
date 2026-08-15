import type {
  IReportFilterOptionSnapshot,
} from "../models/ReportFilterOptions";
import type {
  IReportFilter,
} from "../models/ReportQuery";
import type {
  IReportSavedView,
  IReportSavedViewAccess,
  IReportSavedViewDraft,
} from "../models/ReportSavedView";

export class ReportSavedViewPolicy {
  public assertCanSave(draft: IReportSavedViewDraft, access: IReportSavedViewAccess): void {
    if (!draft || typeof draft.viewName !== "string" || draft.viewName.trim().length === 0 ||
      draft.viewName.length > 120) {
      this.throwInvalid();
    }

    if (draft.sharedScope &&
      (!access || access.canShare !== true || access.visibleSharedScopes.indexOf(draft.sharedScope) < 0)) {
      this.throwForbidden();
    }
  }

  public assertCanUpdate(view: IReportSavedView, principalEmail: string): void {
    const ownerEmail = this.normalizeEmail(view && view.ownerEmail);
    const normalizedPrincipalEmail = this.normalizeEmail(principalEmail);
    if (ownerEmail.length === 0 || normalizedPrincipalEmail.length === 0 ||
      ownerEmail !== normalizedPrincipalEmail) {
      this.throwForbidden();
    }
  }

  public assertCanDelete(view: IReportSavedView, principalEmail: string): void {
    const ownerEmail = this.normalizeEmail(view && view.ownerEmail);
    const normalizedPrincipalEmail = this.normalizeEmail(principalEmail);
    if (ownerEmail.length === 0 || normalizedPrincipalEmail.length === 0 ||
      ownerEmail !== normalizedPrincipalEmail) {
      this.throwForbidden();
    }
  }

  public assertNameAvailable(viewName: string, existing: IReportSavedView | undefined): void {
    if (existing && existing.viewName.trim() === viewName) {
      throw new Error("SAVED_VIEW_NAME_EXISTS");
    }
  }

  public sanitizeFilter(
    filter: IReportFilter,
    snapshot: IReportFilterOptionSnapshot,
  ): IReportFilter {
    const selected = this.copyKnownFilterKeys(filter, snapshot);
    const customerCodes = this.retainCustomersInSelectedRegions(selected, snapshot);
    const projectCodes = this.retainProjectsForCustomers(
      selected.projectCodes,
      customerCodes,
      snapshot,
    );
    const assigneeEmails = this.retainAssigneesForTeams(selected.assigneeEmails, selected.teamKeys, snapshot);

    return {
      ...selected,
      customerCodes,
      projectCodes,
      assigneeEmails,
    };
  }

  private copyKnownFilterKeys(filter: IReportFilter, snapshot: IReportFilterOptionSnapshot): IReportFilter {
    const safeFilter = filter && typeof filter === "object" ? filter : {} as IReportFilter;
    return {
      regionKeys: this.retainKnown(safeFilter.regionKeys, snapshot && snapshot.regions),
      customerCodes: this.retainKnown(safeFilter.customerCodes, snapshot && snapshot.customers),
      projectCodes: this.retainKnown(safeFilter.projectCodes, snapshot && snapshot.projects),
      teamKeys: this.retainKnown(safeFilter.teamKeys, snapshot && snapshot.teams),
      assigneeEmails: this.retainKnown(safeFilter.assigneeEmails, snapshot && snapshot.assignees, true),
      ticketTypeKeys: this.retainKnown(safeFilter.ticketTypeKeys, snapshot && snapshot.ticketTypes),
      severityKeys: this.retainKnown(safeFilter.severityKeys, snapshot && snapshot.severities),
      statusKeys: this.retainKnown(safeFilter.statusKeys, snapshot && snapshot.statuses),
      slaStatusKeys: this.retainKnown(safeFilter.slaStatusKeys, snapshot && snapshot.slaStatuses),
    };
  }

  private retainKnown(
    values: unknown,
    options: unknown,
    normalizeEmail = false,
  ): readonly string[] {
    if (!Array.isArray(values) || !Array.isArray(options)) return [];

    const available = new Map<string, string>();
    options.forEach((option) => {
      if (option && typeof option === "object" && typeof (option as { key?: unknown }).key === "string") {
        const key = (option as { key: string }).key;
        available.set(normalizeEmail ? this.normalizeEmail(key) : key, key);
      }
    });
    return values.reduce<string[]>((retained, value) => {
      if (typeof value !== "string") return retained;
      const key = normalizeEmail ? this.normalizeEmail(value) : value;
      const currentKey = available.get(key);
      if (currentKey !== undefined) retained.push(currentKey);
      return retained;
    }, []);
  }

  private retainCustomersInSelectedRegions(
    filter: IReportFilter,
    snapshot: IReportFilterOptionSnapshot,
  ): readonly string[] {
    if (filter.regionKeys.length === 0 || !Array.isArray(snapshot && snapshot.regions)) {
      return filter.customerCodes;
    }
    const selectedRegions = new Set(filter.regionKeys);
    return filter.customerCodes.filter((customerCode) => {
      const customer = Array.isArray(snapshot && snapshot.customers)
        ? snapshot.customers.find((candidate) => candidate.key === customerCode)
        : undefined;
      return !!customer && selectedRegions.has(customer.regionKey);
    });
  }

  private retainProjectsForCustomers(
    projectCodes: readonly string[],
    customerCodes: readonly string[],
    snapshot: IReportFilterOptionSnapshot,
  ): readonly string[] {
    if (customerCodes.length === 0 || !Array.isArray(snapshot && snapshot.customers) ||
      !Array.isArray(snapshot && snapshot.projects)) {
      return projectCodes;
    }
    const customerIds = new Set(snapshot.customers
      .filter((customer) => customerCodes.indexOf(customer.key) >= 0)
      .map((customer) => customer.id));
    return projectCodes.filter((projectCode) => {
      const project = snapshot.projects.find((candidate) => candidate.key === projectCode);
      return !!project && customerIds.has(project.customerId);
    });
  }

  private retainAssigneesForTeams(
    assigneeEmails: readonly string[],
    teamKeys: readonly string[],
    snapshot: IReportFilterOptionSnapshot,
  ): readonly string[] {
    if (teamKeys.length === 0 || !Array.isArray(snapshot && snapshot.teams) ||
      !Array.isArray(snapshot && snapshot.assignees)) {
      return assigneeEmails;
    }
    const teamIds = new Set(snapshot.teams
      .filter((team) => teamKeys.indexOf(team.key) >= 0)
      .map((team) => team.id));
    return assigneeEmails.filter((email) => {
      const assignee = snapshot.assignees.find((candidate) =>
        this.normalizeEmail(candidate.key) === this.normalizeEmail(email));
      return !!assignee && assignee.teamIds.some((teamId) => teamIds.has(teamId));
    });
  }

  private normalizeEmail(value: unknown): string {
    return typeof value === "string" ? value.trim().toLowerCase() : "";
  }

  private throwInvalid(): never {
    throw new Error("INVALID_SAVED_VIEW");
  }

  private throwForbidden(): never {
    throw new Error("FORBIDDEN");
  }
}

export default ReportSavedViewPolicy;

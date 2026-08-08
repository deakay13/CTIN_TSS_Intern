import type {
  IReportDimensionOption,
  IReportFilterOptionSnapshot,
  IResolvedReportFilter,
} from "../models/ReportFilterOptions";
import type { IReportFilter } from "../models/ReportQuery";

type IIdentifiedOption = IReportDimensionOption & { readonly id: number };
type IRegionOption = IReportDimensionOption & { readonly customerIds: readonly number[] };

const FILTER_FIELDS: readonly (keyof IReportFilter)[] = [
  "regionKeys",
  "customerCodes",
  "projectCodes",
  "teamKeys",
  "assigneeEmails",
  "ticketTypeKeys",
  "severityKeys",
  "statusKeys",
  "slaStatusKeys",
];

export class ReportFilterOptionPolicy {
  public resolve(
    filter: IReportFilter,
    snapshot: IReportFilterOptionSnapshot,
  ): IResolvedReportFilter {
    const validSnapshot = this.validateSnapshot(snapshot);
    const selected = this.validateFilter(filter);
    const regionsByKey = this.indexByKey(validSnapshot.regions);
    const customersByKey = this.indexByKey(validSnapshot.customers);
    const projectsByKey = this.indexByKey(validSnapshot.projects);
    const teamsByKey = this.indexByKey(validSnapshot.teams);
    const assigneesByEmail = this.indexByKey(validSnapshot.assignees, this.normalizeEmail);
    const ticketTypesByKey = this.indexByKey(validSnapshot.ticketTypes);
    const severitiesByKey = this.indexByKey(validSnapshot.severities);
    const statusesByKey = this.indexByKey(validSnapshot.statuses);
    const slaStatusesByKey = this.indexByKey(validSnapshot.slaStatuses);

    this.assertSelectedKeys(selected.regionKeys, regionsByKey);
    this.assertSelectedKeys(selected.customerCodes, customersByKey);
    this.assertSelectedKeys(selected.projectCodes, projectsByKey);
    this.assertSelectedKeys(selected.teamKeys, teamsByKey);
    this.assertSelectedKeys(selected.assigneeEmails, assigneesByEmail);
    this.assertSelectedKeys(selected.ticketTypeKeys, ticketTypesByKey);
    this.assertSelectedKeys(selected.severityKeys, severitiesByKey);
    this.assertSelectedKeys(selected.statusKeys, statusesByKey);
    this.assertSelectedKeys(selected.slaStatusKeys, slaStatusesByKey);

    const selectedRegionCustomerIds = this.customerIdsForRegionKeys(selected.regionKeys, regionsByKey);
    const selectedCustomerIds = this.identifiedIdsForKeys(selected.customerCodes, customersByKey);
    const customerIds = selected.regionKeys.length > 0
      ? this.intersection(selectedRegionCustomerIds, selectedCustomerIds.length > 0
        ? selectedCustomerIds : selectedRegionCustomerIds)
      : selectedCustomerIds;
    if (
      selected.regionKeys.length > 0 &&
      selected.customerCodes.length > 0 &&
      customerIds.length === 0
    ) this.throwInvalid();
    const hasCustomerConstraint = selected.regionKeys.length > 0 || selected.customerCodes.length > 0;
    const customerIdSet = new Set(customerIds);
    const selectedProjects = selected.projectCodes.map((key) => projectsByKey.get(key)!);
    const projectIds = hasCustomerConstraint
      ? selectedProjects.filter((project) => customerIdSet.has(project.customerId)).map((project) => project.id)
      : selectedProjects.map((project) => project.id);
    if (
      hasCustomerConstraint &&
      selected.projectCodes.length > 0 &&
      projectIds.length === 0
    ) this.throwInvalid();

    const teamIds = this.identifiedIdsForKeys(selected.teamKeys, teamsByKey);
    const teamIdSet = new Set(teamIds);
    const assigneeIds = selected.teamKeys.length > 0
      ? selected.assigneeEmails
        .filter((email) => this.hasOverlap(assigneesByEmail.get(email)!.teamIds, teamIdSet))
        .map((email) => assigneesByEmail.get(email)!.id)
      : this.identifiedIdsForKeys(selected.assigneeEmails, assigneesByEmail);
    if (
      selected.teamKeys.length > 0 &&
      selected.assigneeEmails.length > 0 &&
      assigneeIds.length === 0
    ) this.throwInvalid();

    const resolvedResult = Object.freeze({
      customerIds: this.freezeNumbers(customerIds),
      projectIds: this.freezeNumbers(projectIds),
      teamIds: this.freezeNumbers(teamIds),
      assigneeIds: this.freezeNumbers(assigneeIds),
      ticketTypes: this.freezeStrings(selected.ticketTypeKeys),
      severityIds: this.freezeNumbers(this.identifiedIdsForKeys(selected.severityKeys, severitiesByKey)),
      statuses: this.freezeStrings(selected.statusKeys),
      slaStatuses: this.freezeStrings(selected.slaStatusKeys),
    });

    // eslint-disable-next-line no-console
    console.log("[TSS_REP_TRACE_2_RESOLVED_FILTER]", JSON.stringify({
      inputRegionKeys: selected.regionKeys,
      selectedRegionCustomerIds,
      selectedCustomerCodes: selected.customerCodes,
      finalResolvedCustomerIds: resolvedResult.customerIds,
      finalResolvedProjectIds: resolvedResult.projectIds,
      finalResolvedTeamIds: resolvedResult.teamIds,
      finalResolvedAssigneeIds: resolvedResult.assigneeIds,
      regionMappingDebug: selected.regionKeys.map(key => ({
        regionKey: key,
        foundInSnapshot: regionsByKey.has(key),
        mappedCustomerIds: regionsByKey.get(key)?.customerIds || []
      })),
      projectMappingDebug: selected.projectCodes.map(key => ({
        projectCode: key,
        foundInSnapshot: projectsByKey.has(key),
        mappedCustomerId: projectsByKey.get(key)?.customerId
      }))
    }, null, 2));

    return resolvedResult;
  }

  private validateSnapshot(value: IReportFilterOptionSnapshot): IReportFilterOptionSnapshot {
    if (!this.isRecord(value) || !this.hasDenseArrays(value, [
      "regions", "customers", "projects", "teams", "assignees", "ticketTypes", "severities", "statuses", "slaStatuses",
    ])) this.throwSourceInvalid();

    const snapshot = value as IReportFilterOptionSnapshot;
    this.assertDimension(snapshot.regions, "customerIds");
    this.assertDimension(snapshot.customers, "id", "regionKey");
    this.assertDimension(snapshot.projects, "id", "customerId");
    this.assertDimension(snapshot.teams, "id");
    this.assertDimension(snapshot.assignees, "id", "teamIds", this.normalizeEmail);
    this.assertDimension(snapshot.ticketTypes);
    this.assertDimension(snapshot.severities, "id");
    this.assertDimension(snapshot.statuses);
    this.assertDimension(snapshot.slaStatuses);

    const regionsByKey = this.indexByKey(snapshot.regions);
    const customersById = this.indexById(snapshot.customers);
    const teamsById = this.indexById(snapshot.teams);
    const customerIdsByRegion = new Map(snapshot.regions.map((region) => [
      region.key,
      new Set(region.customerIds),
    ]));
    snapshot.regions.forEach((region) => region.customerIds.forEach((customerId) => {
      const customer = customersById.get(customerId);
      if (!customer || customer.regionKey !== region.key) this.throwSourceInvalid();
    }));
    snapshot.customers.forEach((customer) => {
      if (!regionsByKey.has(customer.regionKey) || !customerIdsByRegion.get(customer.regionKey)!.has(customer.id)) {
        this.throwSourceInvalid();
      }
    });
    snapshot.projects.forEach((project) => {
      if (!customersById.has(project.customerId)) this.throwSourceInvalid();
    });
    snapshot.assignees.forEach((assignee) => assignee.teamIds.forEach((teamId) => {
      if (!teamsById.has(teamId)) this.throwSourceInvalid();
    }));
    return snapshot;
  }

  private validateFilter(value: IReportFilter): IReportFilter {
    if (!this.isRecord(value) || !this.hasDenseArrays(value, FILTER_FIELDS)) this.throwInvalid();
    FILTER_FIELDS.forEach((field) => {
      const values = value[field];
      if (!Array.isArray(values) || !this.isDenseArray(values) ||
        values.some((part) => typeof part !== "string")) this.throwInvalid();
    });
    return { ...value, assigneeEmails: value.assigneeEmails.map(this.normalizeEmail) };
  }

  private assertDimension(
    options: readonly IReportDimensionOption[],
    firstExtra?: "id" | "customerIds",
    secondExtra?: "regionKey" | "customerId" | "teamIds",
    keyNormalizer: (value: string) => string = (value) => value,
  ): void {
    if (!this.isDenseArray(options)) this.throwSourceInvalid();
    const keys = new Set<string>();
    const ids = new Set<number>();
    options.forEach((option) => {
      if (!this.isRecord(option) || typeof option.key !== "string" || option.key.length === 0 ||
        typeof option.label !== "string" || option.label.length === 0) this.throwSourceInvalid();
      const sourceOption = option as IReportDimensionOption & {
        readonly id?: unknown; readonly customerIds?: unknown; readonly regionKey?: unknown;
        readonly customerId?: unknown; readonly teamIds?: unknown;
      };
      const key = keyNormalizer(option.key);
      if (key.length === 0 || keys.has(key)) this.throwSourceInvalid();
      keys.add(key);
      if (firstExtra === "id") {
        if (!this.isPositiveInteger(sourceOption.id) || ids.has(sourceOption.id)) this.throwSourceInvalid();
        ids.add(sourceOption.id);
      }
      if (firstExtra === "customerIds" && !this.isUniquePositiveIntegerArray(sourceOption.customerIds)) {
        this.throwSourceInvalid();
      }
      if (secondExtra === "regionKey" &&
        (typeof sourceOption.regionKey !== "string" || sourceOption.regionKey.length === 0)) {
        this.throwSourceInvalid();
      }
      if (secondExtra === "customerId" && !this.isPositiveInteger(sourceOption.customerId)) {
        this.throwSourceInvalid();
      }
      if (secondExtra === "teamIds" && !this.isUniquePositiveIntegerArray(sourceOption.teamIds)) {
        this.throwSourceInvalid();
      }
    });
  }

  private indexByKey<T extends IReportDimensionOption>(
    options: readonly T[], keyNormalizer: (value: string) => string = (value) => value,
  ): Map<string, T> {
    return new Map(options.map((option) => [keyNormalizer(option.key), option]));
  }

  private indexById<T extends IIdentifiedOption>(options: readonly T[]): Map<number, T> {
    return new Map(options.map((option) => [option.id, option]));
  }

  private assertSelectedKeys<T extends IReportDimensionOption>(
    keys: readonly string[], optionsByKey: Map<string, T>,
  ): void {
    if (keys.some((key) => !optionsByKey.has(key))) this.throwInvalid();
  }

  private identifiedIdsForKeys<T extends IIdentifiedOption>(
    keys: readonly string[], optionsByKey: Map<string, T>,
  ): number[] {
    return this.sortedUniqueNumbers(keys.map((key) => optionsByKey.get(key)!.id));
  }

  private customerIdsForRegionKeys(keys: readonly string[], regionsByKey: Map<string, IRegionOption>): number[] {
    return this.sortedUniqueNumbers(keys.reduce<number[]>((all, key) =>
      all.concat(regionsByKey.get(key)!.customerIds), []));
  }

  private intersection(left: readonly number[], right: readonly number[]): number[] {
    const rightSet = new Set(right);
    return this.sortedUniqueNumbers(left.filter((value) => rightSet.has(value)));
  }

  private hasOverlap(left: readonly number[], rightSet: Set<number>): boolean {
    return left.some((value) => rightSet.has(value));
  }

  private freezeNumbers(values: readonly number[]): readonly number[] {
    return Object.freeze(this.sortedUniqueNumbers(values));
  }

  private freezeStrings(values: readonly string[]): readonly string[] {
    return Object.freeze(Array.from(new Set(values)).sort(this.compareStrings));
  }

  private sortedUniqueNumbers(values: readonly number[]): number[] {
    return Array.from(new Set(values)).sort((left, right) => left - right);
  }

  private normalizeEmail(value: string): string {
    return value.trim().toLowerCase();
  }

  private hasDenseArrays(value: Record<string, unknown>, fields: readonly string[]): boolean {
    return fields.every((field) => Array.isArray(value[field]) && this.isDenseArray(value[field] as unknown[]));
  }

  private isDenseArray(value: readonly unknown[]): boolean {
    for (let index = 0; index < value.length; index += 1) {
      if (!(index in value)) return false;
    }
    return true;
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  private isPositiveInteger(value: unknown): value is number {
    return typeof value === "number" && Number.isInteger(value) && value > 0;
  }

  private isUniquePositiveIntegerArray(value: unknown): value is readonly number[] {
    return Array.isArray(value) && this.isDenseArray(value) &&
      value.every((part) => this.isPositiveInteger(part)) && new Set(value).size === value.length;
  }

  private compareStrings(left: string, right: string): number {
    return left < right ? -1 : left > right ? 1 : 0;
  }

  private throwInvalid(): never {
    throw new Error("REPORT_FILTER_OPTION_INVALID");
  }

  private throwSourceInvalid(): never {
    throw new Error("REPORT_FILTER_OPTION_SOURCE_INVALID");
  }
}

export default ReportFilterOptionPolicy;

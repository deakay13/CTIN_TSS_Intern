import {
  REPORT_FILTER_CUSTOMER_FIELDS,
  REPORT_FILTER_EMPLOYEE_FIELDS,
  REPORT_FILTER_PROJECT_FIELDS,
  REPORT_FILTER_SEVERITY_FIELDS,
  REPORT_FILTER_TEAM_FIELDS,
  REPORT_FILTER_TEAM_MEMBER_FIELDS,
} from "../config/reportFilterSharePointSchema";
import type {
  IReportDimensionOption,
  IReportFilterOptionSnapshot,
} from "../domain/models/ReportFilterOptions";
import { mapSharePointTicketStatus } from "./ReportTicketStatusChoiceMapper";
import { formatTicketTypeDisplay } from "@features/supportCore";
import { getEmployeeDisplayName } from "@core/helper/employeeHelper";

export type ReportFilterSharePointRow = Record<string, unknown>;

export interface IReportFilterOptionSource {
  readonly customerRows: readonly ReportFilterSharePointRow[];
  readonly projectRows: readonly ReportFilterSharePointRow[];
  readonly teamRows: readonly ReportFilterSharePointRow[];
  readonly teamMemberRows: readonly ReportFilterSharePointRow[];
  readonly employeeRows?: readonly ReportFilterSharePointRow[];
  readonly severityRows: readonly ReportFilterSharePointRow[];
  readonly ticketTypeChoices: unknown;
  readonly statusChoices: unknown;
  readonly slaStatusChoices: unknown;
}

type CustomerOption = IReportFilterOptionSnapshot["customers"][number];
type ProjectOption = IReportFilterOptionSnapshot["projects"][number];
type TeamOption = IReportFilterOptionSnapshot["teams"][number];
type SeverityOption = IReportFilterOptionSnapshot["severities"][number];

interface IAssigneeAccumulator {
  readonly key: string;
  readonly id: number;
  label: string;
  hasListTitle: boolean;
  readonly teamIds: Set<number>;
}

const REQUIRED_TICKET_TYPES = ["Incident", "Service Request"] as const;
const VERIFIED_TICKET_TYPES = ["Incident", "Software", "Service Request"] as const;

export class ReportFilterOptionMapper {
  public map(
    source: IReportFilterOptionSource,
  ): IReportFilterOptionSnapshot {
    const customerHierarchy = this.mapCustomerHierarchy(
      source.customerRows,
      source.projectRows,
    );
    const teamHierarchy = this.mapTeamHierarchy(source.teamRows, source.teamMemberRows, source.employeeRows);
    return {
      ...customerHierarchy,
      ...teamHierarchy,
      ...this.mapTicketTypes(source.ticketTypeChoices),
      ...this.mapSeverities(source.severityRows),
      ...this.mapStatuses(source.statusChoices),
      ...this.mapSlaStatuses(source.slaStatusChoices),
    };
  }

  public mapCustomerHierarchy(
    customerRows: readonly ReportFilterSharePointRow[],
    projectRows: readonly ReportFilterSharePointRow[],
  ): Pick<IReportFilterOptionSnapshot, "regions" | "customers" | "projects"> {
    const customers = this.mapCustomers(customerRows);
    return {
      regions: this.mapRegions(customers),
      customers,
      projects: this.mapProjects(projectRows, customers),
    };
  }

  public mapTeamHierarchy(
    teamRows: readonly ReportFilterSharePointRow[],
    teamMemberRows: readonly ReportFilterSharePointRow[],
    employeeRows: readonly ReportFilterSharePointRow[] = [],
  ): Pick<IReportFilterOptionSnapshot, "teams" | "assignees"> {
    const teams = this.mapTeams(teamRows);
    return { teams, assignees: this.mapAssignees(teamMemberRows, teams, employeeRows) };
  }

  public mapTicketTypes(
    values: unknown,
  ): Pick<IReportFilterOptionSnapshot, "ticketTypes"> {
    return { ticketTypes: this.mapVerifiedTicketTypes(values) };
  }

  public mapSeverities(
    rows: readonly ReportFilterSharePointRow[],
  ): Pick<IReportFilterOptionSnapshot, "severities"> {
    return { severities: this.mapSeverityOptions(rows) };
  }

  public mapStatuses(values: unknown): Pick<IReportFilterOptionSnapshot, "statuses"> {
    const statuses = this.mapChoices(values).map(({ key }) => {
      const status = mapSharePointTicketStatus(key);
      if (!status) this.throwSourceInvalid();
      return { key: status, label: status };
    });
    return { statuses: statuses.sort(this.compareOptions) };
  }

  public mapSlaStatuses(values: unknown): Pick<IReportFilterOptionSnapshot, "slaStatuses"> {
    return { slaStatuses: this.mapChoices(values) };
  }

  private mapCustomers(rows: readonly ReportFilterSharePointRow[]): CustomerOption[] {
    const options: CustomerOption[] = [];
    rows.forEach((row) => {
      const option = {
        key: this.requiredString(row, REPORT_FILTER_CUSTOMER_FIELDS.code),
        label: this.requiredString(row, REPORT_FILTER_CUSTOMER_FIELDS.name),
        id: this.requiredId(row, REPORT_FILTER_CUSTOMER_FIELDS.id),
        regionKey: this.requiredString(row, REPORT_FILTER_CUSTOMER_FIELDS.region),
      };
      const isActive = this.requiredBoolean(row, REPORT_FILTER_CUSTOMER_FIELDS.isActive);
      if (isActive) this.addUniqueOption(options, option);
    });
    return options.sort(this.compareOptions);
  }

  private mapRegions(
    customers: readonly CustomerOption[],
  ): IReportFilterOptionSnapshot["regions"][number][] {
    const customerIdsByRegion = new Map<string, number[]>();
    customers.forEach((customer) => {
      const ids = customerIdsByRegion.get(customer.regionKey) ?? [];
      ids.push(customer.id);
      customerIdsByRegion.set(customer.regionKey, ids);
    });
    return Array.from(customerIdsByRegion, ([key, customerIds]) => ({
      key,
      label: key,
      customerIds: Array.from(new Set(customerIds)).sort((left, right) => left - right),
    })).sort(this.compareOptions);
  }

  private mapProjects(
    rows: readonly ReportFilterSharePointRow[],
    customers: readonly CustomerOption[],
  ): ProjectOption[] {
    const customerIds = new Set(customers.map((customer) => customer.id));
    const options: ProjectOption[] = [];
    rows.forEach((row) => {
      const option = {
        key: this.requiredString(row, REPORT_FILTER_PROJECT_FIELDS.code),
        label: this.requiredString(row, REPORT_FILTER_PROJECT_FIELDS.name),
        id: this.requiredId(row, REPORT_FILTER_PROJECT_FIELDS.id),
        customerId: this.requiredLookupId(row, REPORT_FILTER_PROJECT_FIELDS.customer),
      };
      if (customerIds.has(option.customerId)) {
        this.addUniqueOption(options, option);
      }
    });
    return options.sort(this.compareOptions);
  }

  private mapTeams(rows: readonly ReportFilterSharePointRow[]): TeamOption[] {
    const options: TeamOption[] = [];
    rows.forEach((row) => {
      const option = {
        key: this.requiredString(row, REPORT_FILTER_TEAM_FIELDS.code),
        label: this.requiredString(row, REPORT_FILTER_TEAM_FIELDS.name),
        id: this.requiredId(row, REPORT_FILTER_TEAM_FIELDS.id),
      };
      const isActive = this.requiredBoolean(row, REPORT_FILTER_TEAM_FIELDS.isActive);
      if (isActive) this.addUniqueOption(options, option);
    });
    return options.sort(this.compareOptions);
  }

  private mapAssignees(
    rows: readonly ReportFilterSharePointRow[],
    teams: readonly TeamOption[],
    employeeRows: readonly ReportFilterSharePointRow[],
  ): IReportFilterOptionSnapshot["assignees"][number][] {
    const activeTeamIds = new Set(teams.map((team) => team.id));
    const assigneesByEmail = new Map<string, IAssigneeAccumulator>();
    const emailsById = new Map<number, string>();
    const employeeNameByEmail = new Map(employeeRows.map((employee) => [
      this.requiredText(employee[REPORT_FILTER_EMPLOYEE_FIELDS.email]).toLowerCase(),
      getEmployeeDisplayName({
        Title: employee[REPORT_FILTER_EMPLOYEE_FIELDS.title],
        FullName: employee[REPORT_FILTER_EMPLOYEE_FIELDS.fullName],
      }),
    ]));

    rows.forEach((row) => {
      this.requiredId(row, REPORT_FILTER_TEAM_MEMBER_FIELDS.id);
      const teamId = this.requiredLookupId(row, REPORT_FILTER_TEAM_MEMBER_FIELDS.team);
      const employee = this.requiredRecord(row, REPORT_FILTER_TEAM_MEMBER_FIELDS.employee);
      const employeeId = this.requiredPositiveInteger(
        employee.Id ?? row[`${REPORT_FILTER_TEAM_MEMBER_FIELDS.employee}Id`],
      );
      const email = this.requiredText(employee.EMail).toLowerCase();
      const listTitle = this.optionalText(row[REPORT_FILTER_TEAM_MEMBER_FIELDS.title]);
      const personTitle = this.optionalText(employee.Title);
      const employeeName = employeeNameByEmail.get(email);
      const label = employeeName ?? listTitle ?? personTitle ?? email;
      const hasListTitle = employeeName !== undefined || listTitle !== undefined;

      if (!activeTeamIds.has(teamId)) return;
      const existingEmail = emailsById.get(employeeId);
      if (existingEmail !== undefined && existingEmail !== email) this.throwSourceInvalid();
      emailsById.set(employeeId, email);
      const existing = assigneesByEmail.get(email);
      if (!existing) {
        assigneesByEmail.set(email, {
          key: email,
          label,
          id: employeeId,
          hasListTitle,
          teamIds: new Set([teamId]),
        });
        return;
      }
      if (existing.id !== employeeId) this.throwSourceInvalid();
      if (existing.hasListTitle && hasListTitle && existing.label !== label) this.throwSourceInvalid();
      if (!existing.hasListTitle && hasListTitle) {
        existing.label = label;
        existing.hasListTitle = true;
      } else if (!existing.hasListTitle && !hasListTitle && existing.label !== label) {
        this.throwSourceInvalid();
      }
      existing.teamIds.add(teamId);
    });

    return Array.from(assigneesByEmail.values(), (assignee) => ({
      key: assignee.key,
      label: assignee.label,
      id: assignee.id,
      teamIds: Array.from(assignee.teamIds).sort((left, right) => left - right),
    })).sort(this.compareOptions);
  }

  private mapVerifiedTicketTypes(values: unknown): IReportDimensionOption[] {
    if (
      !Array.isArray(values) ||
      values.some((value) => typeof value !== "string" || value !== value.trim())
    ) {
      this.throwSourceInvalid();
    }
    const options = this.mapChoices(values).map((option) => ({
      ...option,
      label: formatTicketTypeDisplay(option.key) || option.label,
    }));
    const keys = new Set(options.map((option) => option.key));
    if (
      REQUIRED_TICKET_TYPES.some((value) => !keys.has(value)) ||
      options.some((option) => !VERIFIED_TICKET_TYPES.includes(option.key as (typeof VERIFIED_TICKET_TYPES)[number]))
    ) {
      this.throwSourceInvalid();
    }
    return options;
  }

  private mapSeverityOptions(rows: readonly ReportFilterSharePointRow[]): SeverityOption[] {
    const options: SeverityOption[] = [];
    rows.forEach((row) => this.addUniqueOption(options, {
      key: this.requiredString(row, REPORT_FILTER_SEVERITY_FIELDS.code),
      label: this.requiredString(row, REPORT_FILTER_SEVERITY_FIELDS.level),
      id: this.requiredId(row, REPORT_FILTER_SEVERITY_FIELDS.id),
    }));
    return options.sort(this.compareOptions);
  }

  private mapChoices(values: unknown): IReportDimensionOption[] {
    if (!Array.isArray(values) || !this.isDenseArray(values) || values.length === 0) {
      this.throwSourceInvalid();
    }
    const unique = new Set<string>();
    values.forEach((value) => unique.add(this.requiredText(value)));
    return Array.from(unique, (key) => ({ key, label: key })).sort(this.compareOptions);
  }

  private addUniqueOption<T extends IReportDimensionOption & { readonly id: number }>(
    options: T[],
    option: T,
  ): void {
    const duplicate = options.find((candidate) =>
      candidate.key === option.key || candidate.id === option.id);
    if (!duplicate) {
      options.push(option);
      return;
    }
    if (JSON.stringify(duplicate) !== JSON.stringify(option)) this.throwSourceInvalid();
  }

  private requiredId(row: ReportFilterSharePointRow, field: string): number {
    return this.requiredPositiveInteger(row[field]);
  }

  private requiredLookupId(row: ReportFilterSharePointRow, field: string): number {
    const value = row[field];
    const expandedId = this.isRecord(value) ? value.Id : undefined;
    const scalarId = row[`${field}Id`];
    if (expandedId !== undefined && scalarId !== undefined && expandedId !== scalarId) {
      this.throwSourceInvalid();
    }
    return this.requiredPositiveInteger(expandedId ?? scalarId ?? value);
  }

  private requiredPositiveInteger(value: unknown): number {
    if (typeof value !== "number" || !Number.isInteger(value) || value < 1) {
      this.throwSourceInvalid();
    }
    return value;
  }

  private requiredString(row: ReportFilterSharePointRow, field: string): string {
    return this.requiredText(row[field]);
  }

  private requiredText(value: unknown): string {
    const text = this.optionalText(value);
    if (!text) this.throwSourceInvalid();
    return text;
  }

  private optionalText(value: unknown): string | undefined {
    return typeof value === "string" && value.trim() ? value.trim() : undefined;
  }

  private requiredBoolean(row: ReportFilterSharePointRow, field: string): boolean {
    const value = row[field];
    if (value === true || value === 1) return true;
    if (value === false || value === 0) return false;
    this.throwSourceInvalid();
  }

  private requiredDateTime(row: ReportFilterSharePointRow, field: string): number {
    const value = row[field];
    if (typeof value !== "string" || !value.trim()) this.throwSourceInvalid();
    const time = Date.parse(value);
    if (!Number.isFinite(time)) this.throwSourceInvalid();
    return time;
  }

  private requiredRecord(
    row: ReportFilterSharePointRow,
    field: string,
  ): ReportFilterSharePointRow {
    const value = row[field];
    if (!this.isRecord(value)) this.throwSourceInvalid();
    return value;
  }

  private isRecord(value: unknown): value is ReportFilterSharePointRow {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  private isDenseArray(value: readonly unknown[]): boolean {
    for (let index = 0; index < value.length; index += 1) {
      if (!(index in value)) return false;
    }
    return true;
  }

  private compareOptions(left: IReportDimensionOption, right: IReportDimensionOption): number {
    const labelComparison = left.label.localeCompare(right.label);
    return labelComparison !== 0 ? labelComparison : left.key.localeCompare(right.key);
  }

  private throwSourceInvalid(): never {
    throw new Error("REPORT_FILTER_OPTION_SOURCE_INVALID");
  }
}

export default ReportFilterOptionMapper;

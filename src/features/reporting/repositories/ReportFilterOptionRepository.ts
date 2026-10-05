import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import type { IListQueryOptions, IListQueryResult } from "@core/models/IListQuery";
import ListRepository from "@core/repositories/ListRepository";

import {
  REPORT_FILTER_CUSTOMER_FIELDS,
  REPORT_FILTER_EMPLOYEE_FIELDS,
  REPORT_FILTER_LISTS,
  REPORT_FILTER_PAGE_SIZE,
  REPORT_FILTER_PROJECT_FIELDS,
  REPORT_FILTER_SEVERITY_FIELDS,
  REPORT_FILTER_TEAM_FIELDS,
  REPORT_FILTER_TEAM_MEMBER_FIELDS,
  REPORT_FILTER_TICKET_FIELDS,
  REPORT_FILTER_TICKET_SLA_FIELDS,
} from "../config/reportFilterSharePointSchema";
import type {
  IReportFilterOptionRepository,
  IReportFilterOptionLoadGroupMap,
  IReportFilterOptionSnapshot,
  ReportFilterOptionLoadGroup,
} from "../domain/models/ReportFilterOptions";
import ReportFilterOptionMapper, {
  type ReportFilterSharePointRow,
} from "./reportFilterOptionMapper";

export class ReportFilterOptionRepository
  extends ListRepository
  implements IReportFilterOptionRepository {
  private readonly mapper = new ReportFilterOptionMapper();

  public constructor(
    context: WebPartContext,
    private readonly now: () => Date = () => new Date(),
  ) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getAllItems<T = any>(
    listTitle: string,
    options: IListQueryOptions = {},
    signal?: AbortSignal,
  ): Promise<T[]> {
    if (
      listTitle === REPORT_FILTER_LISTS.tickets ||
      listTitle === REPORT_FILTER_LISTS.ticketSla
    ) {
      this.throwSourceInvalid();
    }
    return super.getAllItems<T>(listTitle, options, signal);
  }

  public async load(signal?: AbortSignal): Promise<IReportFilterOptionSnapshot> {
    const [customerHierarchy, teamHierarchy, ticketTypes, severities, statuses, slaStatuses] =
      await Promise.all([
        this.loadGroup("customerHierarchy", signal),
        this.loadGroup("teamHierarchy", signal),
        this.loadGroup("ticketTypes", signal),
        this.loadGroup("severities", signal),
        this.loadGroup("statuses", signal),
        this.loadGroup("slaStatuses", signal),
      ]);
    return {
      ...customerHierarchy,
      ...teamHierarchy,
      ...ticketTypes,
      ...severities,
      ...statuses,
      ...slaStatuses,
    };
  }

  public async loadGroup<TGroup extends ReportFilterOptionLoadGroup>(
    group: TGroup,
    signal?: AbortSignal,
  ): Promise<IReportFilterOptionLoadGroupMap[TGroup]> {
    let result: IReportFilterOptionLoadGroupMap[ReportFilterOptionLoadGroup];
    switch (group) {
      case "customerHierarchy": {
        const [customerRows, projectRows] = await Promise.all([
          this.readPages(REPORT_FILTER_LISTS.customers, {
            select: [
              REPORT_FILTER_CUSTOMER_FIELDS.id,
              REPORT_FILTER_CUSTOMER_FIELDS.code,
              REPORT_FILTER_CUSTOMER_FIELDS.name,
              REPORT_FILTER_CUSTOMER_FIELDS.region,
              REPORT_FILTER_CUSTOMER_FIELDS.isActive,
            ],
            filter: `${REPORT_FILTER_CUSTOMER_FIELDS.isActive} eq 1`,
            orderBy: [{ field: REPORT_FILTER_CUSTOMER_FIELDS.id, ascending: true }],
          }, signal),
          this.readPages(REPORT_FILTER_LISTS.projects, {
            select: [
              REPORT_FILTER_PROJECT_FIELDS.id,
              REPORT_FILTER_PROJECT_FIELDS.code,
              REPORT_FILTER_PROJECT_FIELDS.name,
              `${REPORT_FILTER_PROJECT_FIELDS.customer}/Id`,
            ],
            expand: [REPORT_FILTER_PROJECT_FIELDS.customer],
            orderBy: [{ field: REPORT_FILTER_PROJECT_FIELDS.id, ascending: true }],
          }, signal),
        ]);
        result = this.mapper.mapCustomerHierarchy(customerRows, projectRows);
        break;
      }
      case "teamHierarchy": {
        const [teamRows, teamMemberRows, employeeRows] = await Promise.all([
          this.readPages(REPORT_FILTER_LISTS.supportTeams, {
            select: [
              REPORT_FILTER_TEAM_FIELDS.id,
              REPORT_FILTER_TEAM_FIELDS.code,
              REPORT_FILTER_TEAM_FIELDS.name,
              REPORT_FILTER_TEAM_FIELDS.isActive,
            ],
            filter: `${REPORT_FILTER_TEAM_FIELDS.isActive} eq 1`,
            orderBy: [{ field: REPORT_FILTER_TEAM_FIELDS.id, ascending: true }],
          }, signal),
          this.readPages(REPORT_FILTER_LISTS.teamMembers, {
            select: [
              REPORT_FILTER_TEAM_MEMBER_FIELDS.id,
              REPORT_FILTER_TEAM_MEMBER_FIELDS.title,
              `${REPORT_FILTER_TEAM_MEMBER_FIELDS.team}/Id`,
              `${REPORT_FILTER_TEAM_MEMBER_FIELDS.employee}/Id`,
              `${REPORT_FILTER_TEAM_MEMBER_FIELDS.employee}/EMail`,
              `${REPORT_FILTER_TEAM_MEMBER_FIELDS.employee}/Title`,
            ],
            expand: [
              REPORT_FILTER_TEAM_MEMBER_FIELDS.team,
              REPORT_FILTER_TEAM_MEMBER_FIELDS.employee,
            ],
            orderBy: [{ field: REPORT_FILTER_TEAM_MEMBER_FIELDS.id, ascending: true }],
          }, signal),
          this.readPages(REPORT_FILTER_LISTS.employees, {
            select: [
              REPORT_FILTER_EMPLOYEE_FIELDS.id,
              REPORT_FILTER_EMPLOYEE_FIELDS.title,
              REPORT_FILTER_EMPLOYEE_FIELDS.fullName,
              REPORT_FILTER_EMPLOYEE_FIELDS.email,
              REPORT_FILTER_EMPLOYEE_FIELDS.isActive,
            ],
            filter: `${REPORT_FILTER_EMPLOYEE_FIELDS.isActive} eq 1`,
            orderBy: [{ field: REPORT_FILTER_EMPLOYEE_FIELDS.id, ascending: true }],
          }, signal),
        ]);
        result = this.mapper.mapTeamHierarchy(teamRows, teamMemberRows, employeeRows);
        break;
      }
      case "ticketTypes":
        this.invalidateChoiceMetadataCache(group);
        result = this.mapper.mapTicketTypes(await this.getFieldChoices(
          REPORT_FILTER_LISTS.tickets,
          REPORT_FILTER_TICKET_FIELDS.ticketType,
        ));
        break;
      case "severities":
        result = this.mapper.mapSeverities(await this.readPages(
          REPORT_FILTER_LISTS.severity,
          {
            select: [
              REPORT_FILTER_SEVERITY_FIELDS.id,
              REPORT_FILTER_SEVERITY_FIELDS.code,
              REPORT_FILTER_SEVERITY_FIELDS.level,
            ],
            orderBy: [{ field: REPORT_FILTER_SEVERITY_FIELDS.id, ascending: true }],
          },
          signal,
        ));
        break;
      case "statuses":
        this.invalidateChoiceMetadataCache(group);
        result = this.mapper.mapStatuses(await this.getFieldChoices(
          REPORT_FILTER_LISTS.tickets,
          REPORT_FILTER_TICKET_FIELDS.status,
        ));
        break;
      case "slaStatuses":
        this.invalidateChoiceMetadataCache(group);
        result = this.mapper.mapSlaStatuses(await this.getFieldChoices(
          REPORT_FILTER_LISTS.ticketSla,
          REPORT_FILTER_TICKET_SLA_FIELDS.slaStatus,
        ));
        break;
      default:
        this.throwSourceInvalid();
    }
    return result as IReportFilterOptionLoadGroupMap[TGroup];
  }

  private invalidateChoiceMetadataCache(group: ReportFilterOptionLoadGroup): void {
    const key = group === "ticketTypes"
      ? `choices::${REPORT_FILTER_LISTS.tickets}::${REPORT_FILTER_TICKET_FIELDS.ticketType}`
      : group === "statuses"
        ? `choices::${REPORT_FILTER_LISTS.tickets}::${REPORT_FILTER_TICKET_FIELDS.status}`
        : group === "slaStatuses"
          ? `choices::${REPORT_FILTER_LISTS.ticketSla}::${REPORT_FILTER_TICKET_SLA_FIELDS.slaStatus}`
          : undefined;
    if (key) this.cache.delete(key);
  }

  private async readPages(
    listTitle: string,
    options: IListQueryOptions,
    signal?: AbortSignal,
  ): Promise<ReportFilterSharePointRow[]> {
    let page = await this.getItems<ReportFilterSharePointRow>(
      listTitle,
      { ...options, top: REPORT_FILTER_PAGE_SIZE },
      signal,
    );
    const rows: ReportFilterSharePointRow[] = [];
    const visitedLinks = new Set<string>();

    while (true) {
      this.assertPage(page);
      rows.push(...page.items);
      if (!page.nextLink) return rows;
      if (visitedLinks.has(page.nextLink)) this.throwSourceInvalid();
      visitedLinks.add(page.nextLink);
      page = await this.getItemsByUrl<ReportFilterSharePointRow>(
        page.nextLink,
        signal,
      );
    }
  }

  private assertPage(
    value: unknown,
  ): asserts value is IListQueryResult<ReportFilterSharePointRow> {
    if (
      !this.isRecord(value) ||
      !Array.isArray(value.items) ||
      !this.isDenseArray(value.items)
    ) {
      this.throwSourceInvalid();
    }
    if (value.items.some((row) => !this.isRecord(row))) this.throwSourceInvalid();
    if (
      value.nextLink !== undefined &&
      (typeof value.nextLink !== "string" || !value.nextLink.trim())
    ) {
      this.throwSourceInvalid();
    }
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

  private throwSourceInvalid(): never {
    throw new Error("REPORT_FILTER_OPTION_SOURCE_INVALID");
  }
}

export default ReportFilterOptionRepository;

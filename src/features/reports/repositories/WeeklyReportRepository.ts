import type { WebPartContext } from "@microsoft/sp-webpart-base";
import ListRepository from "@core/repositories/ListRepository";
import { ENV_SRM_TARGET_SITE_URL } from "@config/EnvConfig";
import { createLogger } from "@core/helper";
import type { IWeeklyReport, IWeeklyReportSPItem } from "../models/IWorklog";

const logger = createLogger("WeeklyReportRepository");

const LIST_TITLE = "LST_Reports";

const SELECT_FIELDS = [
  "Id", "Title",
  "Employee/Id", "Employee/Title", "Employee/EMail",
  "Week", "Year",
  "ProjectCount", "LearnigCount", "SeminarCount", "OtherCount",
  "TotalWorklog", "TotalEffort", "Department",
  "Modified",
];

const EXPAND_FIELDS = ["Employee"];
const EMAIL_CHUNK_SIZE = 30;

function mapReport(item: IWeeklyReportSPItem): IWeeklyReport {
  return {
    id: item.Id,
    week: item.Week,
    year: item.Year,
    employeeEmail: item.Employee?.EMail || item.Employee?.Email || "",
    employeeName: item.Employee?.Title || "",
    department: item.Department || undefined,
    projectCount: item.ProjectCount || 0,
    learningCount: item.LearnigCount || 0,
    seminarCount: item.SeminarCount || 0,
    otherCount: item.OtherCount || 0,
    totalWorklog: item.TotalWorklog || 0,
    projectEffort: 0,
    learningEffort: 0,
    seminarEffort: 0,
    otherEffort: 0,
    totalEffort: item.TotalEffort || 0,
    updatedAt: item.Modified || "",
  };
}

export default class WeeklyReportRepository extends ListRepository {
  constructor(context: WebPartContext) {
    super(context, ENV_SRM_TARGET_SITE_URL);
  }

  public async getByWeek(week: number, year: number): Promise<IWeeklyReport[]> {
    try {
      const items = await this.getAllItems<IWeeklyReportSPItem>(LIST_TITLE, {
        select: SELECT_FIELDS,
        expand: EXPAND_FIELDS,
        filter: `Week eq ${week} and Year eq ${year}`,
        orderBy: [{ field: "Employee/Title", ascending: true }],
      });
      return items.map(mapReport);
    } catch (err) {
      logger.error("getByWeek failed:", err);
      throw err;
    }
  }

  public async getByWeekForEmployee(
    week: number,
    year: number,
    email: string,
  ): Promise<IWeeklyReport[]> {
    try {
      const items = await this.getAllItems<IWeeklyReportSPItem>(LIST_TITLE, {
        select: SELECT_FIELDS,
        expand: EXPAND_FIELDS,
        filter: `Week eq ${week} and Year eq ${year} and Employee/EMail eq '${email}'`,
        orderBy: [{ field: "Employee/Title", ascending: true }],
      });
      return items.map(mapReport);
    } catch (err) {
      logger.error("getByWeekForEmployee failed:", err);
      throw err;
    }
  }

  public async getByWeekForEmails(
    week: number,
    year: number,
    emails: string[],
  ): Promise<IWeeklyReport[]> {
    if (emails.length === 0) return [];

    try {
      const reports: IWeeklyReport[] = [];

      for (let i = 0; i < emails.length; i += EMAIL_CHUNK_SIZE) {
        const chunk = emails.slice(i, i + EMAIL_CHUNK_SIZE);
        const emailFilter = chunk.map((email) => `Employee/EMail eq '${email}'`).join(" or ");
        const items = await this.getAllItems<IWeeklyReportSPItem>(LIST_TITLE, {
          select: SELECT_FIELDS,
          expand: EXPAND_FIELDS,
          filter: `Week eq ${week} and Year eq ${year} and (${emailFilter})`,
          orderBy: [{ field: "Employee/Title", ascending: true }],
        });
        reports.push(...items.map(mapReport));
      }

      return reports;
    } catch (err) {
      logger.error("getByWeekForEmails failed:", err);
      throw err;
    }
  }

  public async getByWeekRange(startWeek: number, endWeek: number, year: number): Promise<IWeeklyReport[]> {
    try {
      const items = await this.getAllItems<IWeeklyReportSPItem>(LIST_TITLE, {
        select: SELECT_FIELDS,
        expand: EXPAND_FIELDS,
        filter: `Week ge ${startWeek} and Week le ${endWeek} and Year eq ${year}`,
        orderBy: [{ field: "Employee/Title", ascending: true }],
      });
      return items.map(mapReport);
    } catch (err) {
      logger.error("getByWeekRange failed:", err);
      throw err;
    }
  }

  public async getByWeekRangeForEmployee(
    startWeek: number,
    endWeek: number,
    year: number,
    email: string,
  ): Promise<IWeeklyReport[]> {
    try {
      const items = await this.getAllItems<IWeeklyReportSPItem>(LIST_TITLE, {
        select: SELECT_FIELDS,
        expand: EXPAND_FIELDS,
        filter: `Week ge ${startWeek} and Week le ${endWeek} and Year eq ${year} and Employee/EMail eq '${email}'`,
        orderBy: [{ field: "Employee/Title", ascending: true }],
      });
      return items.map(mapReport);
    } catch (err) {
      logger.error("getByWeekRangeForEmployee failed:", err);
      throw err;
    }
  }

  public async getByWeekRangeForEmails(
    startWeek: number,
    endWeek: number,
    year: number,
    emails: string[],
  ): Promise<IWeeklyReport[]> {
    if (emails.length === 0) return [];

    try {
      const reports: IWeeklyReport[] = [];

      for (let i = 0; i < emails.length; i += EMAIL_CHUNK_SIZE) {
        const chunk = emails.slice(i, i + EMAIL_CHUNK_SIZE);
        const emailFilter = chunk.map((email) => `Employee/EMail eq '${email}'`).join(" or ");
        const items = await this.getAllItems<IWeeklyReportSPItem>(LIST_TITLE, {
          select: SELECT_FIELDS,
          expand: EXPAND_FIELDS,
          filter: `Week ge ${startWeek} and Week le ${endWeek} and Year eq ${year} and (${emailFilter})`,
          orderBy: [{ field: "Employee/Title", ascending: true }],
        });
        reports.push(...items.map(mapReport));
      }

      return reports;
    } catch (err) {
      logger.error("getByWeekRangeForEmails failed:", err);
      throw err;
    }
  }

  public async upsert(
    week: number,
    year: number,
    employeeEmail: string,
    data: Partial<IWeeklyReport>,
  ): Promise<void> {
    try {
      const fullItems = await this.getAllItems<IWeeklyReportSPItem>(LIST_TITLE, {
        select: SELECT_FIELDS,
        expand: EXPAND_FIELDS,
        filter: `Week eq ${week} and Year eq ${year}`,
      });

      const match = fullItems.find(
        (i) => (i.Employee?.EMail || i.Employee?.Email)?.toLowerCase() === employeeEmail.toLowerCase(),
      );

      const body: Record<string, unknown> = {
        Week: week,
        Year: year,
        Title: `W${week}-${year}-${employeeEmail}`,
        Department: data.department || "",
        ProjectCount: data.projectCount ?? 0,
        LearnigCount: data.learningCount ?? 0,
        SeminarCount: data.seminarCount ?? 0,
        OtherCount: data.otherCount ?? 0,
        TotalWorklog: data.totalWorklog ?? 0,
        TotalEffort: data.totalEffort ?? 0,
      };

      if (match) {
        await this.updateItem(LIST_TITLE, match.Id, body);
      } else {
        const empId = await this.ensureUser(employeeEmail);
        if (empId) body.EmployeeId = empId;
        await this.addItem(LIST_TITLE, body);
      }
    } catch (err) {
      logger.error("upsert failed:", err);
      throw err;
    }
  }
}

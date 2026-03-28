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
  "Week", "Year", "DepartmentCode",
  "ProjectCount", "LearningCount", "SeminarCount", "OtherCount",
  "TotalWorklog", "TotalEffort",
  "Modified",
];

const EXPAND_FIELDS = ["Employee"];

function mapReport(item: IWeeklyReportSPItem): IWeeklyReport {
  return {
    id: item.Id,
    week: item.Week,
    year: item.Year,
    employeeEmail: item.Employee?.EMail || "",
    employeeName: item.Employee?.Title || "",
    departmentCode: item.DepartmentCode || undefined,
    projectCount: item.ProjectCount || 0,
    learningCount: item.LearningCount || 0,
    seminarCount: item.SeminarCount || 0,
    otherCount: item.OtherCount || 0,
    totalWorklog: item.TotalWorklog || 0,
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

  public async upsert(
    week: number,
    year: number,
    employeeEmail: string,
    data: Partial<IWeeklyReport>,
  ): Promise<void> {
    try {
      const existing = await this.getAllItems<IWeeklyReportSPItem>(LIST_TITLE, {
        select: ["Id"],
        filter: `Week eq ${week} and Year eq ${year}`,
        top: 500,
      });

      // Find by email match (need to get employee info)
      const fullItems = await this.getAllItems<IWeeklyReportSPItem>(LIST_TITLE, {
        select: SELECT_FIELDS,
        expand: EXPAND_FIELDS,
        filter: `Week eq ${week} and Year eq ${year}`,
      });

      const match = fullItems.find(
        (i) => i.Employee?.EMail?.toLowerCase() === employeeEmail.toLowerCase(),
      );

      const body: Record<string, any> = {
        Week: week,
        Year: year,
        Title: `W${week}-${year}-${employeeEmail}`,
        DepartmentCode: data.departmentCode || "",
        ProjectCount: data.projectCount ?? 0,
        LearningCount: data.learningCount ?? 0,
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

import type { IBusinessCalendar } from "../models/IBusinessCalendar";
import type { ISlaProjectSlaMapping } from "../models/ISlaMapping";
import type { ISlaProjectOption } from "../models/ISlaProjectCatalog";
import type {
  ISlaProjectLinkProjection,
  ISlaProjectMappingSynchronizationIssue,
  ISlaProjectMappingSynchronizationResult,
} from "../models/ISlaProjectMappingSynchronization";
import type { ISlaPolicyAdministrationRecord } from "../models/ISlaPolicyAdministration";
import {
  getProjectSlaEffectiveEndDate,
  getProjectSlaEffectivePeriodIssue,
  getProjectSlaEffectiveStartDate,
} from "../policies/ProjectSlaMappingEffectivePeriodPolicy";

export interface IProjectSlaMappingSynchronizationInput {
  mappings: readonly ISlaProjectSlaMapping[];
  projects: readonly ISlaProjectOption[];
  policies: readonly ISlaPolicyAdministrationRecord[];
  calendars: readonly IBusinessCalendar[];
  asOf?: Date;
}

/** Refreshes the contract-based projection without persisting status or EffectiveTo. */
export default class ProjectSlaMappingSynchronizationService {
  public projectAll(
    mappings: readonly ISlaProjectSlaMapping[],
    projects: readonly ISlaProjectOption[],
    policies: readonly ISlaPolicyAdministrationRecord[],
    calendars: readonly IBusinessCalendar[],
    asOf: Date = new Date(),
  ): readonly ISlaProjectLinkProjection[] {
    return mappings.map((mapping) => this.project(
      mapping,
      projects,
      policies,
      calendars,
      asOf,
    ));
  }

  public project(
    mapping: ISlaProjectSlaMapping,
    projects: readonly ISlaProjectOption[],
    policies: readonly ISlaPolicyAdministrationRecord[],
    calendars: readonly IBusinessCalendar[],
    asOf: Date = new Date(),
  ): ISlaProjectLinkProjection {
    try {
      const project = projects.find((item) => item.id === mapping.projectId);
      if (!project) throw new Error("Không tìm thấy dự án của liên kết.");
      const policy = policies.find((item) => item.id === mapping.slaDefinitionId);
      if (!policy) throw new Error("Không tìm thấy chính sách SLA của liên kết.");
      const timeZone = this.resolveTimeZone(policy, calendars);
      const currentDate = this.dateKeyInTimeZone(asOf, timeZone);
      const startDate = getProjectSlaEffectiveStartDate(mapping, project);
      const effectiveTo = getProjectSlaEffectiveEndDate(mapping, project);
      const periodIssue = getProjectSlaEffectivePeriodIssue(mapping, project);

      if (periodIssue) {
        return {
          mappingId: mapping.id,
          projectId: mapping.projectId,
          status: "OutsideProjectPeriod",
          timeZone,
          effectiveTo,
          issue: periodIssue,
        };
      }

      if (startDate && currentDate < startDate) {
        return {
          mappingId: mapping.id,
          projectId: mapping.projectId,
          status: "NotStarted",
          timeZone,
          effectiveTo,
        };
      }
      return {
        mappingId: mapping.id,
        projectId: mapping.projectId,
        status: effectiveTo && currentDate > effectiveTo ? "Expired" : "Active",
        timeZone,
        effectiveTo,
      };
    } catch (caught) {
      return {
        mappingId: mapping.id,
        projectId: mapping.projectId,
        status: "ConfigurationError",
        issue: caught instanceof Error ? caught.message : "Cấu hình liên kết không hợp lệ.",
      };
    }
  }

  public async synchronize(
    input: IProjectSlaMappingSynchronizationInput,
  ): Promise<ISlaProjectMappingSynchronizationResult> {
    const updatedMappings = input.mappings.map((mapping) => ({ ...mapping }));
    const projections = this.projectAll(
      updatedMappings,
      input.projects,
      input.policies,
      input.calendars,
      input.asOf || new Date(),
    );
    const issues: ISlaProjectMappingSynchronizationIssue[] = projections
      .filter((projection) => projection.status === "ConfigurationError")
      .map((projection) => ({
        mappingId: projection.mappingId,
        projectId: projection.projectId,
        message: projection.issue || "Liên kết dự án có lỗi cấu hình.",
      }));
    return {
      total: updatedMappings.length,
      updated: 0,
      unchanged: Math.max(0, updatedMappings.length - issues.length),
      active: projections.filter((item) => item.status === "Active").length,
      expired: projections.filter((item) => item.status === "Expired").length,
      notStarted: projections.filter((item) => item.status === "NotStarted").length,
      failed: issues.length,
      mappings: updatedMappings,
      projects: input.projects,
      projections,
      issues,
    };
  }

  private resolveTimeZone(
    policy: ISlaPolicyAdministrationRecord,
    calendars: readonly IBusinessCalendar[],
  ): string {
    if (!policy.businessCalendarId) {
      if (policy.calendarType === "AlwaysOn") return "UTC";
      throw new Error("Chính sách SLA chưa chọn lịch có múi giờ.");
    }
    const calendar = calendars.find((item) => item.id === policy.businessCalendarId);
    if (!calendar?.timeZone.trim()) {
      throw new Error("Không tìm thấy múi giờ của lịch chính sách SLA.");
    }
    this.assertValidTimeZone(calendar.timeZone);
    return calendar.timeZone;
  }

  private dateKeyInTimeZone(value: Date, timeZone: string): string {
    if (Number.isNaN(value.getTime())) throw new Error("Thời điểm kiểm tra không hợp lệ.");
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(value);
    const part = (type: "year" | "month" | "day"): string =>
      parts.find((item) => item.type === type)?.value || "";
    return `${part("year")}-${part("month")}-${part("day")}`;
  }

  private assertValidTimeZone(timeZone: string): void {
    try {
      new Intl.DateTimeFormat("en-US", { timeZone }).format(new Date(0));
    } catch {
      throw new Error(`Múi giờ '${timeZone}' của lịch chính sách không hợp lệ.`);
    }
  }

}

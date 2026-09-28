import {
  ProjectSlaMappingSynchronizationService,
  type IBusinessCalendar,
  type ISlaPolicyAdministrationRecord,
  type ISlaProjectOption,
  type ISlaProjectSlaMapping,
} from "@features/supportSla";

const calendar: IBusinessCalendar = {
  id: 4,
  code: "SG-BUSINESS",
  name: "Singapore business hours",
  timeZone: "Asia/Singapore",
  workingPeriods: [],
  holidays: [],
  status: "Published",
  isActive: true,
};

const policy: ISlaPolicyAdministrationRecord = {
  id: 10,
  code: "SLA-HIGH",
  name: "High",
  calendarType: "BusinessHours",
  businessCalendarId: calendar.id,
  responseMinutes: 30,
  resolutionMinutes: 240,
  effectiveFrom: "2026-01-01T00:00:00.000Z",
  revisionLabel: "1.0",
  version: 1,
  status: "Published",
};

const project: ISlaProjectOption = {
  id: 8,
  code: "PRJ-08",
  name: "Project 8",
  serviceStartDate: "2026-01-01",
  serviceEndDate: "2026-08-27",
};

const mapping = (
  id: number,
  effectiveFrom: string,
  effectiveTo?: string,
): ISlaProjectSlaMapping => ({
  id,
  projectId: project.id,
  projectCode: project.code,
  severityId: 3,
  severity: "High",
  slaDefinitionId: policy.id,
  priority: 10,
  effectiveFrom,
  effectiveTo,
});

describe("ProjectSlaMappingSynchronizationService", () => {
  const service = new ProjectSlaMappingSynchronizationService();

  it("uses the linked business-calendar timezone at the project end-date boundary", () => {
    const active = service.project(
      mapping(1, "2026-01-01", "2026-08-27"),
      [project],
      [policy],
      [calendar],
      new Date("2026-08-27T15:59:59.000Z"),
    );
    const expired = service.project(
      mapping(1, "2026-01-01", "2026-08-27"),
      [project],
      [policy],
      [calendar],
      new Date("2026-08-27T16:00:00.000Z"),
    );

    expect(active).toEqual(expect.objectContaining({
      status: "Active",
      timeZone: "Asia/Singapore",
    }));
    expect(expired.status).toBe("Expired");
  });

  it("refreshes status without changing EffectiveTo", async () => {
    const result = await service.synchronize({
      mappings: [
        mapping(1, "2026-01-01", "2026-03-31"),
        mapping(2, "2026-04-01", "2026-06-30"),
      ],
      projects: [{ ...project, serviceEndDate: "2026-12-31" }],
      policies: [policy],
      calendars: [calendar],
      asOf: new Date("2026-08-27T00:00:00.000Z"),
    });

    expect(result.updated).toBe(0);
    expect(result.unchanged).toBe(2);
    expect(result.mappings).toEqual([
      expect.objectContaining({ id: 1, effectiveTo: "2026-03-31" }),
      expect.objectContaining({ id: 2, effectiveTo: "2026-06-30" }),
    ]);
  });

  it("keeps an open-ended EffectiveTo while deriving project expiry", async () => {
    const result = await service.synchronize({
      mappings: [mapping(2, "2026-04-01", "9999-12-31")],
      projects: [project],
      policies: [policy],
      calendars: [calendar],
      asOf: new Date("2026-08-28T00:00:00.000Z"),
    });

    expect(result).toEqual(expect.objectContaining({
      updated: 0,
      unchanged: 1,
      expired: 1,
    }));
    expect(result.mappings[0].effectiveTo).toBe("9999-12-31");
  });

  it("reports an empty project-link period as outside the project period", () => {
    const result = service.project(
      mapping(3, "2026-08-25"),
      [{ ...project, serviceEndDate: "2026-08-23" }],
      [policy],
      [calendar],
      new Date("2026-09-04T00:00:00.000Z"),
    );

    expect(result.status).toBe("OutsideProjectPeriod");
    expect(result.issue).toBe("Liên kết nằm ngoài thời hạn phục vụ của dự án.");
  });

  it("reports a mapping error when a BusinessHours calendar is missing", async () => {
    const result = await service.synchronize({
      mappings: [mapping(2, "2026-04-01", "2026-06-30")],
      projects: [project],
      policies: [policy],
      calendars: [],
    });

    expect(result.failed).toBe(1);
    expect(result.issues[0].message).toContain("múi giờ");
    expect(result.projections[0].status).toBe("ConfigurationError");
  });
});

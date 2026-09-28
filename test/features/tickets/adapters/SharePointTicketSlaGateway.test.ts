import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { SharePointTicketSlaGateway } from "../../../../src/features/tickets/adapters/sharepointAdapter/SharePointTicketSlaGateway";

describe("SharePointTicketSlaGateway", () => {
  const createGateway = (): SharePointTicketSlaGateway => {
    const context = {
      pageContext: { web: { absoluteUrl: "https://ctin.sharepoint.com/sites/tss" } },
      spHttpClient: {},
    } as unknown as WebPartContext;
    return new SharePointTicketSlaGateway(context);
  };

  it("returns NotConfigured when the Project and Severity mapping is missing", async () => {
    const gateway = createGateway();
    jest.spyOn(gateway, "getAllItems")
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    jest.spyOn(gateway, "getItemById").mockResolvedValueOnce({ Id: 44 });

    await expect(gateway.preview({
      projectId: 44,
      severityId: 3,
      occurredAt: new Date("2026-08-06T00:00:00.000Z"),
    })).resolves.toEqual({ state: "NotConfigured" });
  });

  it("resolves the published OutOfScope SLA by SlaCode without a Project", async () => {
    const gateway = createGateway();
    (gateway as any).periodCalendarLookupFieldPromise = Promise.resolve("CalendarId");
    jest.spyOn(gateway, "getAllItems")
      .mockResolvedValueOnce([{
        Id: 14,
        SeverityId: { Id: 15, Level: "15" },
        SlaCode: "Out of scope",
        OData__UIVersionString: "3.0",
        Status: "Published",
        EffectiveFrom: "2026-01-01T00:00:00.000Z",
        EffectiveTo: "2027-01-01T00:00:00.000Z",
        ResponseMinutes: 500,
        ResolutionDays: 500,
        CalendarId: { Id: 1 },
      }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{
        Id: 1,
        Weekday: "Monday",
        StartMinuteOfDay: 0,
        EndMinuteOfDay: 1440,
        PeriodOrder: 1,
      }]);
    jest.spyOn(gateway, "getItemById").mockResolvedValueOnce({
      Id: 1,
      CalendarCode: "CLD-01",
      TimeZoneId: "Asia/Ho_Chi_Minh",
      Status: "Published",
    });

    const resolved = await gateway.resolveOutOfScope({
      slaCode: "Out of scope",
      occurredAt: new Date("2026-08-27T01:00:00.000Z"),
    });

    expect(resolved.severityId).toBe(15);
    expect(resolved.severityLevel).toBe("15");
    expect(resolved.snapshot).toEqual(expect.objectContaining({
      policyCode: "Out of scope",
      policyRevisionLabel: "3.0",
      state: "OnTrack",
    }));
    expect(resolved.snapshot.responseDueAt).toBeInstanceOf(Date);
    expect(resolved.snapshot.resolutionDueAt).toBeInstanceOf(Date);
    expect(gateway.getAllItems).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
      select: expect.arrayContaining(["SeverityId/Level"]),
      filter: "SlaCode eq 'Out of scope'",
      top: 20,
    }));
  });

  it("rejects ambiguous effective OutOfScope SLA definitions", async () => {
    const gateway = createGateway();
    jest.spyOn(gateway, "getAllItems").mockResolvedValueOnce([
      { Id: 14, SeverityId: { Id: 15 }, SlaCode: "Out of scope", OData__UIVersionString: "1.0", Status: "Published", EffectiveFrom: "2026-01-01T00:00:00.000Z", CalendarId: { Id: 1 }, ResponseMinutes: 500 },
      { Id: 15, SeverityId: { Id: 15 }, SlaCode: "Out of scope", OData__UIVersionString: "2.0", Status: "Published", EffectiveFrom: "2026-02-01T00:00:00.000Z", CalendarId: { Id: 1 }, ResponseMinutes: 500 },
    ]);

    await expect(gateway.resolveOutOfScope({
      slaCode: "Out of scope",
      occurredAt: new Date("2026-08-27T01:00:00.000Z"),
    })).rejects.toThrow("Có nhiều SLA 'Out of scope' đang đồng thời hiệu lực");
  });

  it("uses the Project default SLA when no Project and Severity mapping exists", async () => {
    const gateway = createGateway();
    jest.spyOn(gateway, "getAllItems")
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{
        Id: 1,
        Weekday: "Thursday",
        StartMinuteOfDay: 0,
        EndMinuteOfDay: 1440,
        PeriodOrder: 1,
      }]);
    jest.spyOn(gateway, "getItemById")
      .mockResolvedValueOnce({ Id: 44, SlaDefinitionId: { Id: 7 } })
      .mockResolvedValueOnce({
        Id: 7,
        SeverityId: { Id: 3 },
        SlaCode: "SLA-DEFAULT",
        OData__UIVersionString: "2.0",
        Status: "Published",
        ResponseMinutes: 30,
        CalendarId: { Id: 2 },
      })
      .mockResolvedValueOnce({ Id: 2, Title: "24x7", TimeZoneId: "UTC", Status: "Published" });

    await expect(gateway.preview({
      projectId: 44,
      severityId: 3,
      occurredAt: new Date("2026-08-06T01:00:00.000Z"),
    })).resolves.toEqual(expect.objectContaining({
      policyCode: "SLA-DEFAULT",
      policyRevisionLabel: "2.0",
      responseMinutes: 30,
    }));
  });

  it("uses Out of scope when the Project + Severity mapping has expired", async () => {
    const gateway = createGateway();
    (gateway as any).periodCalendarLookupFieldPromise = Promise.resolve("CalendarId");
    jest.spyOn(gateway, "getAllItems")
      .mockResolvedValueOnce([{
        Id: 10,
        ProjectId: { Id: 44 },
        SeverityId: { Id: 3 },
        SlaDefinitionId: { Id: 7 },
        EffectiveFrom: "2026-01-01T00:00:00.000Z",
        EffectiveTo: "2026-08-01T00:00:00.000Z",
      }])
      .mockResolvedValueOnce([{
        Id: 99,
        SeverityId: { Id: 18 },
        SlaCode: "Out of scope",
        OData__UIVersionString: "1.0",
        Status: "Published",
        EffectiveFrom: "2026-01-01T00:00:00.000Z",
        ResponseMinutes: 60,
        CalendarId: { Id: 1 },
      }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{
        Id: 1,
        Weekday: "Thursday",
        StartMinuteOfDay: 0,
        EndMinuteOfDay: 1440,
        PeriodOrder: 1,
      }]);
    jest.spyOn(gateway, "getItemById").mockResolvedValueOnce({
      Id: 1,
      CalendarCode: "24X7",
      CalendarName: "24x7",
      TimeZoneId: "UTC",
      Status: "Published",
    });

    await expect(gateway.preview({
      projectId: 44,
      severityId: 3,
      occurredAt: new Date("2026-08-06T01:00:00.000Z"),
    })).resolves.toEqual(expect.objectContaining({
      policyCode: "Out of scope",
      severityId: 18,
      responseMinutes: 60,
    }));
  });

  it("snapshots SharePoint VersionLabel when starting Ticket SLA", async () => {
    const gateway = createGateway();
    jest.spyOn(gateway, "getAllItems")
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{
        Id: 10,
        ProjectId: { Id: 44 },
        SeverityId: { Id: 3 },
        SlaDefinitionId: { Id: 7 },
        Created: "2026-01-01T00:00:00.000Z",
        EffectiveFrom: "2026-01-01T00:00:00.000Z",
        EffectiveTo: "2027-12-31T00:00:00.000Z",
      }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{
        Id: 1,
        Weekday: "Monday",
        StartMinuteOfDay: 480,
        EndMinuteOfDay: 1020,
        PeriodOrder: 1,
      }]);
    jest.spyOn(gateway, "getItemById")
      .mockResolvedValueOnce({
        Id: 7,
        SeverityId: { Id: 3 },
        SlaCode: "SLA-07",
        OData__UIVersionString: "4.0",
        Status: "Published",
        ResponseMinutes: 30,
        CalendarId: { Id: 2 },
      })
      .mockResolvedValueOnce({
        Id: 2,
        Title: "24x7",
        TimeZoneId: "UTC",
        Status: "Published",
      });
    const addItem = jest.spyOn(gateway, "addItem")
      .mockResolvedValueOnce({ Id: 901 })
      .mockResolvedValueOnce({ Id: 902 });

    const snapshot = await gateway.start({
      id: 783,
      projectId: 44,
      severityId: 3,
      createdAt: new Date("2026-08-06T01:00:00.000Z"),
    } as never);

    expect(addItem.mock.calls[0][1]).toEqual(expect.objectContaining({
      TicketIdId: 783,
      SLADefinitionIdId: 7,
      PolicyRevisionLabel: "4.0",
    }));
    expect(addItem.mock.calls[0][1]).not.toHaveProperty("VersionSLA");
    expect(addItem.mock.calls[0][1]).not.toHaveProperty("SlaCodeVersion");
    expect(snapshot).toEqual(expect.objectContaining({
      policyCode: "SLA-07",
      policyRevisionLabel: "4.0",
    }));
  });

  it("returns NotConfigured when an effective mapping does not reference a Published definition", async () => {
    const gateway = createGateway();
    jest.spyOn(gateway, "getAllItems").mockResolvedValueOnce([{
      Id: 1,
      ProjectId: { Id: 44 },
      SeverityId: { Id: 3 },
      SlaDefinitionId: { Id: 1 },
      EffectiveFrom: "2026-01-01T00:00:00.000Z",
      EffectiveTo: "2027-12-31T00:00:00.000Z",
    }]);
    jest.spyOn(gateway, "getItemById")
      .mockResolvedValueOnce({ Id: 1, Status: "Draft" });

    await expect(gateway.preview({
      projectId: 44,
      severityId: 3,
      occurredAt: new Date("2026-08-06T00:00:00.000Z"),
    })).resolves.toEqual({ state: "NotConfigured" });
  });

  it("returns only the active Published Severity coverage for a Project", async () => {
    const gateway = createGateway();
    const getAllItems = jest.spyOn(gateway, "getAllItems");
    getAllItems
      .mockResolvedValueOnce([{
        Id: 10,
        ProjectId: { Id: 44 },
        SeverityId: { Id: 3 },
        SlaDefinitionId: { Id: 7 },
        EffectiveFrom: "2026-01-01T00:00:00.000Z",
        EffectiveTo: "2027-12-31T00:00:00.000Z",
      }])
      .mockResolvedValueOnce([{ Id: 3, SeverityCode: "SVRT-03", Level: "High" }]);
    jest.spyOn(gateway, "getItemById").mockResolvedValueOnce({
      Id: 7,
      SeverityId: { Id: 3 },
      SlaCode: "SLA-07",
      OData__UIVersionString: "1.0",
      Status: "Published",
      ResponseMinutes: 30,
      CalendarId: { Id: 2 },
    });

    await expect(gateway.getProjectCoverage({
      projectId: 44,
      occurredAt: new Date("2026-08-06T00:00:00.000Z"),
    })).resolves.toEqual({
      projectId: 44,
      preferredSeverityId: 3,
      severities: [{ id: 3, code: "SVRT-03", level: "High" }],
      issues: [],
    });
  });

  it("falls back to the mapping SeverityId when the Published definition has no SeverityId", async () => {
    const gateway = createGateway();
    const getAllItems = jest.spyOn(gateway, "getAllItems");
    getAllItems
      .mockResolvedValueOnce([{
        Id: 10,
        ProjectId: { Id: 44 },
        SeverityId: { Id: 3 },
        SlaDefinitionId: { Id: 7 },
        EffectiveFrom: "2026-01-01T00:00:00.000Z",
        EffectiveTo: "2027-12-31T00:00:00.000Z",
      }])
      .mockResolvedValueOnce([{ Id: 3, SeverityCode: "SVRT-03", Level: "High" }]);
    jest.spyOn(gateway, "getItemById").mockResolvedValueOnce({
      Id: 7,
      SlaCode: "SLA-07",
      OData__UIVersionString: "1.0",
      Status: "Published",
      ResponseMinutes: 30,
      CalendarId: { Id: 2 },
    });

    const coverage = await gateway.getProjectCoverage({
      projectId: 44,
      occurredAt: new Date("2026-08-06T00:00:00.000Z"),
    });

    expect(coverage.severities).toEqual([{ id: 3, code: "SVRT-03", level: "High" }]);
    expect(coverage.issues).toEqual([]);
  });

  it("uses the mapping SeverityId even when the Published definition has another SeverityId", async () => {
    const gateway = createGateway();
    const getAllItems = jest.spyOn(gateway, "getAllItems");
    getAllItems
      .mockResolvedValueOnce([{
        Id: 10,
        ProjectId: { Id: 44 },
        SeverityId: { Id: 3 },
        SlaDefinitionId: { Id: 7 },
        EffectiveFrom: "2026-01-01T00:00:00.000Z",
        EffectiveTo: "2027-12-31T00:00:00.000Z",
      }])
      .mockResolvedValueOnce([{ Id: 3, SeverityCode: "SVRT-03", Level: "High" }]);
    jest.spyOn(gateway, "getItemById").mockResolvedValueOnce({
      Id: 7,
      SeverityId: { Id: 2 },
      SlaCode: "SLA-07",
      OData__UIVersionString: "1.0",
      Status: "Published",
      ResponseMinutes: 30,
      CalendarId: { Id: 2 },
    });

    const coverage = await gateway.getProjectCoverage({
      projectId: 44,
      occurredAt: new Date("2026-08-06T00:00:00.000Z"),
    });

    expect(coverage.severities).toEqual([{ id: 3, code: "SVRT-03", level: "High" }]);
    expect(coverage.issues).toEqual([]);
  });

  it("previews the SLA by converting OnsiteHours, WorkaroundHours, and ResolutionDays to minutes", async () => {
    const gateway = createGateway();
    const getAllItems = jest.spyOn(gateway, "getAllItems");
    getAllItems
      .mockResolvedValueOnce([{
        Id: 10,
        ProjectId: { Id: 44 },
        SeverityId: { Id: 3 },
        SlaDefinitionId: { Id: 7 },
        EffectiveFrom: "2026-01-01T00:00:00.000Z",
        EffectiveTo: "2027-12-31T00:00:00.000Z",
      }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{
        Id: 1,
        Weekday: "Monday",
        StartMinuteOfDay: 480,
        EndMinuteOfDay: 1020,
        PeriodOrder: 1,
      }]);
    const getItemById = jest.spyOn(gateway, "getItemById");
    getItemById
      .mockResolvedValueOnce({
        Id: 7,
        SeverityId: { Id: 2 },
        SlaCode: "SLA-07",
        OData__UIVersionString: "1.0",
        Status: "Published",
        ResponseMinutes: 30,
        OnsiteHours: 4,
        WorkaroundHours: 8,
        ResolutionDays: 2,
        CalendarId: { Id: 2 },
      })
      .mockResolvedValueOnce({ Id: 2, Title: "CLD-02", TimeZoneId: "Asia/Ho_Chi_Minh", Status: "Published" });

    const preview = await gateway.preview({
      projectId: 44,
      severityId: 3,
      occurredAt: new Date("2026-08-06T01:00:00.000Z"),
    });

    expect(preview).toEqual(expect.objectContaining({
      policyCode: "SLA-07",
      responseMinutes: 30,
      onsiteMinutes: 240,
      workaroundMinutes: 480,
      resolutionMinutes: 2880,
    }));

    expect(getAllItems.mock.calls[0][1]).toEqual(expect.objectContaining({ filter: "ProjectIdId eq 44" }));
  });

  it("reports no valid SLA mapping when project has no mapping", async () => {
    const gateway = createGateway();
    jest.spyOn(gateway, "getAllItems").mockResolvedValueOnce([]);
    jest.spyOn(gateway, "getItemById").mockResolvedValueOnce({ Id: 44 });

    const coverage = await gateway.getProjectCoverage({
      projectId: 44,
      occurredAt: new Date("2026-08-06T00:00:00.000Z"),
    });

    expect(coverage.severities).toEqual([]);
    expect(coverage.issues).toEqual([{
      code: "NoMapping",
      message: "Project #44 has no valid SLA mapping.",
    }]);
  });

  it("exposes the Project default SLA Severity when no explicit mapping exists", async () => {
    const gateway = createGateway();
    jest.spyOn(gateway, "getAllItems")
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ Id: 3, SeverityCode: "SVRT-03", Level: "High" }]);
    jest.spyOn(gateway, "getItemById")
      .mockResolvedValueOnce({ Id: 44, SlaDefinitionId: { Id: 7 } })
      .mockResolvedValueOnce({
        Id: 7,
        SeverityId: { Id: 3 },
        SlaCode: "SLA-DEFAULT",
        OData__UIVersionString: "2.0",
        Status: "Published",
        ResponseMinutes: 30,
        CalendarId: { Id: 2 },
      });

    const coverage = await gateway.getProjectCoverage({
      projectId: 44,
      occurredAt: new Date("2026-08-06T00:00:00.000Z"),
    });

    expect(coverage.severities).toEqual([{ id: 3, code: "SVRT-03", level: "High" }]);
    expect(coverage.preferredSeverityId).toBe(3);
    expect(coverage.defaultSeverityId).toBe(3);
    expect(coverage.issues).toEqual([]);
  });

  it("reports invalid mappings without hiding another valid Severity", async () => {
    const gateway = createGateway();
    const getAllItems = jest.spyOn(gateway, "getAllItems");
    getAllItems
      .mockResolvedValueOnce([
        {
          Id: 10,
          ProjectId: { Id: 44 },
          SeverityId: { Id: 2 },
          SlaDefinitionId: { Id: 8 },
          EffectiveFrom: "2026-01-01T00:00:00.000Z",
          EffectiveTo: "2027-12-31T00:00:00.000Z",
        },
        {
          Id: 11,
          ProjectId: { Id: 44 },
          SeverityId: { Id: 3 },
          SlaDefinitionId: { Id: 7 },
          EffectiveFrom: "2026-01-01T00:00:00.000Z",
          EffectiveTo: "2027-12-31T00:00:00.000Z",
        },
      ])
      .mockResolvedValueOnce([
        { Id: 2, SeverityCode: "SVRT-02", Level: "Medium" },
        { Id: 3, SeverityCode: "SVRT-03", Level: "High" },
      ]);
    jest.spyOn(gateway, "getItemById")
      .mockResolvedValueOnce({ Id: 8, SeverityId: { Id: 2 }, Status: "Draft", CalendarId: { Id: 2 } })
      .mockResolvedValueOnce({ Id: 7, SeverityId: { Id: 3 }, Status: "Published", CalendarId: { Id: 2 }, SlaCode: "SLA-07", OData__UIVersionString: "1.0", ResponseMinutes: 30 });

    const coverage = await gateway.getProjectCoverage({
      projectId: 44,
      occurredAt: new Date("2026-08-06T00:00:00.000Z"),
    });

    expect(coverage.severities).toEqual([{ id: 3, code: "SVRT-03", level: "High" }]);
    expect(coverage.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({ severityId: 2, code: "NotPublished" }),
    ]));
  });

  it("prefers the lowest Priority Project SLA mapping without user Severity input", async () => {
    const gateway = createGateway();
    jest.spyOn(gateway, "getAllItems")
      .mockResolvedValueOnce([
        {
          Id: 10,
          ProjectId: { Id: 44 },
          SeverityId: { Id: 2 },
          SlaDefinitionId: { Id: 7 },
          Priority: 20,
          EffectiveFrom: "2026-01-01T00:00:00.000Z",
          EffectiveTo: "2027-12-31T00:00:00.000Z",
        },
        {
          Id: 11,
          ProjectId: { Id: 44 },
          SeverityId: { Id: 3 },
          SlaDefinitionId: { Id: 8 },
          Priority: 10,
          EffectiveFrom: "2026-01-01T00:00:00.000Z",
          EffectiveTo: "2027-12-31T00:00:00.000Z",
        },
      ])
      .mockResolvedValueOnce([
        { Id: 2, SeverityCode: "SVRT-02", Level: "Medium" },
        { Id: 3, SeverityCode: "SVRT-03", Level: "High" },
      ]);
    jest.spyOn(gateway, "getItemById")
      .mockResolvedValueOnce({ Id: 7, SeverityId: { Id: 2 }, Status: "Published", CalendarId: { Id: 2 }, SlaCode: "SLA-07", OData__UIVersionString: "1.0", ResponseMinutes: 60 })
      .mockResolvedValueOnce({ Id: 8, SeverityId: { Id: 3 }, Status: "Published", CalendarId: { Id: 2 }, SlaCode: "SLA-08", OData__UIVersionString: "1.0", ResponseMinutes: 30 });

    const coverage = await gateway.getProjectCoverage({
      projectId: 44,
      occurredAt: new Date("2026-08-06T00:00:00.000Z"),
    });

    expect(coverage.preferredSeverityId).toBe(3);
    expect(coverage.defaultSeverityId).toBeUndefined();
    expect(coverage.severities).toEqual([
      { id: 2, code: "SVRT-02", level: "Medium" },
      { id: 3, code: "SVRT-03", level: "High" },
    ]);
  });

  it("reports conflict when multiple Published definitions have the same mapping Priority", async () => {
    const gateway = createGateway();
    const getAllItems = jest.spyOn(gateway, "getAllItems");
    getAllItems
      .mockResolvedValueOnce([
        {
          Id: 10,
          ProjectId: { Id: 44 },
          SeverityId: { Id: 3 },
          SlaDefinitionId: { Id: 7 },
          Priority: 10,
          EffectiveFrom: "2026-01-01T00:00:00.000Z",
          EffectiveTo: "2027-12-31T00:00:00.000Z",
        },
        {
          Id: 11,
          ProjectId: { Id: 44 },
          SeverityId: { Id: 3 },
          SlaDefinitionId: { Id: 8 },
          Priority: 10,
          EffectiveFrom: "2026-06-01T00:00:00.000Z",
          EffectiveTo: "2027-12-31T00:00:00.000Z",
        },
      ])
      .mockResolvedValueOnce([{ Id: 3, SeverityCode: "SVRT-03", Level: "High" }]);
    jest.spyOn(gateway, "getItemById")
      .mockResolvedValueOnce({ Id: 7, SeverityId: { Id: 3 }, Status: "Published", CalendarId: { Id: 2 }, SlaCode: "SLA-07", OData__UIVersionString: "1.0", ResponseMinutes: 30 })
      .mockResolvedValueOnce({ Id: 8, SeverityId: { Id: 3 }, Status: "Published", CalendarId: { Id: 2 }, SlaCode: "SLA-08", OData__UIVersionString: "1.0", ResponseMinutes: 30 });

    const coverage = await gateway.getProjectCoverage({
      projectId: 44,
      occurredAt: new Date("2026-08-06T00:00:00.000Z"),
    });

    expect(coverage.severities).toEqual([]);
    expect(coverage.issues).toEqual(expect.arrayContaining([
      expect.objectContaining({
        severityId: 3,
        code: "PriorityConflict",
        message: "Multiple Published SLA Definitions have the same highest Priority for Project #44 and Severity #3.",
      }),
    ]));
  });

  it("keeps Severity coverage when the lower mapping Priority resolves duplicate mappings", async () => {
    const gateway = createGateway();
    const getAllItems = jest.spyOn(gateway, "getAllItems");
    getAllItems
      .mockResolvedValueOnce([
        {
          Id: 10,
          ProjectId: { Id: 44 },
          SeverityId: { Id: 3 },
          SlaDefinitionId: { Id: 7 },
          Priority: 20,
          EffectiveFrom: "2026-01-01T00:00:00.000Z",
          EffectiveTo: "2027-12-31T00:00:00.000Z",
        },
        {
          Id: 11,
          ProjectId: { Id: 44 },
          SeverityId: { Id: 3 },
          SlaDefinitionId: { Id: 8 },
          Priority: 10,
          EffectiveFrom: "2026-01-01T00:00:00.000Z",
          EffectiveTo: "2027-12-31T00:00:00.000Z",
        },
      ])
      .mockResolvedValueOnce([{ Id: 3, SeverityCode: "SVRT-03", Level: "High" }]);
    jest.spyOn(gateway, "getItemById")
      .mockResolvedValueOnce({ Id: 7, Status: "Published", CalendarId: { Id: 2 }, SlaCode: "SLA-07", OData__UIVersionString: "1.0", ResponseMinutes: 30 })
      .mockResolvedValueOnce({ Id: 8, Status: "Published", CalendarId: { Id: 2 }, SlaCode: "SLA-08", OData__UIVersionString: "1.0", ResponseMinutes: 20 });

    const coverage = await gateway.getProjectCoverage({
      projectId: 44,
      occurredAt: new Date("2026-08-06T00:00:00.000Z"),
    });

    expect(coverage.severities).toEqual([{ id: 3, code: "SVRT-03", level: "High" }]);
    expect(coverage.issues).toEqual([]);
    expect(getAllItems.mock.calls[0][1]).toEqual(expect.objectContaining({
      select: expect.arrayContaining(["Priority"]),
    }));
  });

  it("uses the expanded CalendarId lookup when recording FirstResponse", async () => {
    const gateway = createGateway();
    const getAllItems = jest.spyOn(gateway, "getAllItems");
    getAllItems
      .mockResolvedValueOnce([{
        Id: 732,
        TicketId: { Id: 783 },
        SLADefinitionId: { Id: 7 },
        SlaStatus: "Breached",
        ResponseMinutesActual: null,
      }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{
        Id: 1,
        Weekday: "Monday",
        StartMinuteOfDay: 480,
        EndMinuteOfDay: 1020,
        PeriodOrder: 1,
      }]);
    const getItemById = jest.spyOn(gateway, "getItemById");
    getItemById
      .mockResolvedValueOnce({
        Id: 7,
        SlaCode: "SLA-06",
        OData__UIVersionString: "1.0",
        CalendarId: { Id: 2 },
      })
      .mockResolvedValueOnce({ Id: 2, Title: "CLD-02", TimeZoneId: "Asia/Ho_Chi_Minh", Status: "Published" })
      .mockResolvedValueOnce({ Id: 783, Created: "2026-08-06T01:00:00.000Z" });
    const updateItem = jest.spyOn(gateway, "updateItem").mockResolvedValue({});
    const addItem = jest.spyOn(gateway, "addItem").mockResolvedValue({ Id: 1 });

    await gateway.signalMilestone(783, "FirstResponse", new Date("2026-08-06T02:00:00.000Z"));

    expect(updateItem).toHaveBeenCalledWith(
      expect.any(String),
      732,
      expect.objectContaining({ ResponseMinutesActual: expect.any(Number) }),
    );
    expect(addItem).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        TicketIdId: 783,
        TicketSLAIdId: 732,
        EventType: "MET",
        IdempotencyKey: "783:FirstResponse:MET",
      }),
    );
  });

  it("reads milestone JSON stored by SharePoint as rich text HTML", async () => {
    const gateway = createGateway();
    const getAllItems = jest.spyOn(gateway, "getAllItems");
    getAllItems
      .mockResolvedValueOnce([{
        Id: 732,
        TicketId: { Id: 783 },
        SLADefinitionId: { Id: 7 },
        SlaStatus: "Met",
      }])
      .mockResolvedValueOnce([{
        Id: 900,
        EventType: "MET",
        NewValueJson: '<div class="ExternalClass">{&quot;milestone&quot;:&quot;Resolved&quot;}</div>',
      }]);
    jest.spyOn(gateway, "getItemById").mockResolvedValueOnce({
      Id: 7,
      SlaCode: "SLA-06",
      OData__UIVersionString: "1.0",
      CalendarId: { Id: 2 },
    });
    const updateItem = jest.spyOn(gateway, "updateItem");
    const addItem = jest.spyOn(gateway, "addItem");

    await gateway.signalMilestone(783, "Resolved", new Date("2026-08-06T02:00:00.000Z"));

    expect(updateItem).not.toHaveBeenCalled();
    expect(addItem).not.toHaveBeenCalled();
  });
});

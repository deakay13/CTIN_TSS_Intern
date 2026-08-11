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

  it("reports a missing Project and Severity mapping separately", async () => {
    const gateway = createGateway();
    jest.spyOn(gateway, "getAllItems").mockResolvedValueOnce([]);
    jest.spyOn(gateway, "getItemById").mockResolvedValueOnce(undefined);

    await expect(gateway.preview({
      projectId: 44,
      severityId: 3,
      occurredAt: new Date("2026-08-06T00:00:00.000Z"),
    })).rejects.toThrow("No Published SLA Definition maps Project #44 and Severity #3");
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
        EffectiveFrom: undefined,
        EffectiveTo: undefined,
        Priority: 1,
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

  it("reports when an effective mapping does not reference a Published definition", async () => {
    const gateway = createGateway();
    jest.spyOn(gateway, "getAllItems").mockResolvedValueOnce([{
      Id: 1,
      ProjectId: { Id: 44 },
      SeverityId: { Id: 3 },
      SlaDefinitionId: { Id: 1 },
      EffectiveFrom: "2026-01-01T00:00:00.000Z",
      EffectiveTo: "2027-12-31T00:00:00.000Z",
      Priority: 1,
    }]);
    jest.spyOn(gateway, "getItemById")
      .mockResolvedValueOnce({ Id: 1, Status: "Draft" })
      .mockResolvedValueOnce(undefined);

    await expect(gateway.preview({
      projectId: 44,
      severityId: 3,
      occurredAt: new Date("2026-08-06T00:00:00.000Z"),
    })).rejects.toThrow("does not reference a Published SLA Definition");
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
        Priority: 1,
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
        Priority: 1,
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
        Priority: 1,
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

  it("previews the SLA by the authoritative mapping SeverityId", async () => {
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
        Priority: 1,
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
        CalendarId: { Id: 2 },
      })
      .mockResolvedValueOnce({ Id: 2, Title: "CLD-02", TimeZoneId: "Asia/Ho_Chi_Minh", Status: "Published" });

    await expect(gateway.preview({
      projectId: 44,
      severityId: 3,
      occurredAt: new Date("2026-08-06T01:00:00.000Z"),
    })).resolves.toEqual(expect.objectContaining({ policyCode: "SLA-07", responseMinutes: 30 }));

    expect(getAllItems.mock.calls[0][1]).toEqual(expect.objectContaining({ filter: "ProjectIdId eq 44" }));
    expect(getAllItems).toHaveBeenCalledWith(
      "TSS_BusinessCalendarPeriods",
      expect.objectContaining({
        select: expect.arrayContaining(["CalendarId/Id"]),
        expand: ["CalendarId"],
        filter: "CalendarIdId eq 2",
      }),
    );
  });

  it("uses the Project default SLA SeverityId when no Project SLA mapping is available", async () => {
    const gateway = createGateway();
    const getAllItems = jest.spyOn(gateway, "getAllItems");
    getAllItems
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ Id: 2, SeverityCode: "SVRT-02", Level: "Medium" }]);
    const getItemById = jest.spyOn(gateway, "getItemById");
    getItemById
      .mockResolvedValueOnce({ Id: 44, SlaDefinitionId: { Id: 7 } })
      .mockResolvedValueOnce({
        Id: 7,
        SeverityId: { Id: 2 },
        SlaCode: "SLA-DEFAULT",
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
      severities: [{ id: 2, code: "SVRT-02", level: "Medium" }],
      issues: [],
    });
  });

  it("previews the Project default SLA when no matching mapping exists", async () => {
    const gateway = createGateway();
    const getAllItems = jest.spyOn(gateway, "getAllItems");
    getAllItems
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
      .mockResolvedValueOnce({ Id: 44, SlaDefinitionId: { Id: 7 } })
      .mockResolvedValueOnce({
        Id: 7,
        SeverityId: { Id: 2 },
        SlaCode: "SLA-DEFAULT",
        OData__UIVersionString: "1.0",
        Status: "Published",
        ResponseMinutes: 30,
        CalendarId: { Id: 2 },
      })
      .mockResolvedValueOnce({ Id: 2, Title: "CLD-02", TimeZoneId: "Asia/Ho_Chi_Minh", Status: "Published" });

    await expect(gateway.preview({
      projectId: 44,
      severityId: 2,
      occurredAt: new Date("2026-08-06T01:00:00.000Z"),
    })).resolves.toEqual(expect.objectContaining({ policyCode: "SLA-DEFAULT", responseMinutes: 30 }));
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
          Priority: 1,
        },
        {
          Id: 11,
          ProjectId: { Id: 44 },
          SeverityId: { Id: 3 },
          SlaDefinitionId: { Id: 7 },
          EffectiveFrom: "2026-01-01T00:00:00.000Z",
          EffectiveTo: "2027-12-31T00:00:00.000Z",
          Priority: 1,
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

  it("does not select an arbitrary mapping when the highest priority is tied", async () => {
    const gateway = createGateway();
    const getAllItems = jest.spyOn(gateway, "getAllItems");
    getAllItems
      .mockResolvedValueOnce([
        {
          Id: 10,
          ProjectId: { Id: 44 },
          SeverityId: { Id: 3 },
          SlaDefinitionId: { Id: 7 },
          EffectiveFrom: "2026-01-01T00:00:00.000Z",
          EffectiveTo: "2027-12-31T00:00:00.000Z",
          Priority: 1,
        },
        {
          Id: 11,
          ProjectId: { Id: 44 },
          SeverityId: { Id: 3 },
          SlaDefinitionId: { Id: 8 },
          EffectiveFrom: "2026-01-01T00:00:00.000Z",
          EffectiveTo: "2027-12-31T00:00:00.000Z",
          Priority: 1,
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
      expect.objectContaining({ severityId: 3, code: "PriorityConflict" }),
    ]));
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

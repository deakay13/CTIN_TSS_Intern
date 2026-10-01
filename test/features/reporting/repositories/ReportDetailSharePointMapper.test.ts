import ReportDetailSharePointMapper from "../../../../src/features/reporting/repositories/ReportDetailSharePointMapper";
import ReportSourceRowValidationError from "../../../../src/features/reporting/repositories/ReportSourceRowValidationError";

const sourceRow = () => ({
  Id: 1,
  TicketCode: "TKT-1",
  Status: "InProgress",
  Created: "2026-07-01T00:00:00.000Z",
  CustomerId: { Id: 11, CustomerCode: "CUS-A" },
  ProjectId: { Id: 21, ProjectCode: "PRJ-A" },
  SeverityId: { Id: 51, SeverityCode: "Critical", Level: "Critical" },
  PrimaryAssignee: { Id: 41, EMail: "engineer@ctin.vn" },
  TicketType: "Incident",
  TicketId: { Id: 1 },
  SlaStatus: "At Risk",
  ResolutionDueAt: "2026-08-01T01:30:00.000Z",
});

describe("ReportDetailSharePointMapper", () => {
  it("maps each SharePoint source projection to its typed repository record", () => {
    const mapper = new ReportDetailSharePointMapper();
    const drilldown = mapper.mapDrilldown(sourceRow());

    expect(drilldown).toEqual(expect.objectContaining({
      ticketId: 1,
      ticketCode: "TKT-1",
      status: "In Progress",
      ticketType: "Incident",
      severityLevelName: "Critical",
    }));
    expect(drilldown).not.toHaveProperty("rootCause");
    expect(mapper.mapDrilldown({ ...sourceRow(), Status: "PendingApproval" }))
      .toEqual(expect.objectContaining({ status: "Pending Approval" }));
    expect(mapper.mapSlaRiskTicket({
      ...sourceRow(),
      SeverityId: { Id: 51, SeverityCode: "Critical", Level: " 1 " },
    })).toEqual(expect.objectContaining({ severityLevel: 1 }));
    expect(mapper.mapSlaDetail(sourceRow())).toEqual(expect.objectContaining({ ticketId: 1, resolutionDueAt: "2026-08-01T01:30:00.000Z" }));
    expect(mapper.mapWorklog({ TicketId: { Id: 1 }, DurationMinutes: 30 })).toEqual({ ticketId: 1, durationMinutes: 30 });
    expect(() => mapper.mapWorklog({ TicketId: { Id: 1 }, DurationMinutes: "invalid" }))
      .toThrow(ReportSourceRowValidationError);
    expect(mapper.mapTicketSlaReference({
      Id: 1001,
      TicketId: { Id: 1 },
      SLADefinitionId: { Id: 201 },
      PolicyRevisionLabel: "2.0",
      Created: "2026-07-01T00:00:00.000Z",
    })).toEqual({ ticketSlaId: 1001, ticketId: 1, slaDefinitionId: 201, policyRevisionLabel: "2.0", startedAt: "2026-07-01T00:00:00.000Z" });
    expect(mapper.mapSlaDefinitionVersion({ Id: 201, SlaCode: "SLA-01", OData__UIVersionString: "3.0", SeverityId: { Id: 51, Level: "Critical" } }))
      .toEqual({ slaDefinitionId: 201, slaCode: "SLA-01", currentRevisionLabel: "3.0", severityKey: "Critical" });
    expect(mapper.mapSlaTimelineEvent({
      Id: 5,
      TicketId: { Id: 1 },
      TicketSLAId: { Id: 1001 },
      EventType: "WARN",
      OccurredAt: "2026-07-20T00:00:00.000Z",
    })).toEqual({
      id: 5,
      ticketId: 1,
      ticketSlaId: 1001,
      eventType: "WARN",
      occurredAt: "2026-07-20T00:00:00.000Z",
    });
    expect(mapper.mapEscalation({
      Id: 6,
      TicketId: { Id: 1 },
      TicketSLAId: { Id: 1001 },
      SourceModule: "SLA",
      Status: "Sent",
      ActionType: "L1",
      SentAt: "2026-07-21T00:00:00.000Z",
    })).toEqual({ id: 6, ticketId: 1, ticketSlaId: 1001, occurredAt: "2026-07-21T00:00:00.000Z" });
  });

  it("rejects malformed source values with a public error", () => {
    expect(() => new ReportDetailSharePointMapper().mapDrilldown({ Id: 0 }))
      .toThrow(ReportSourceRowValidationError);
  });

  it("maps an OutOfScope drilldown row with Customer-only scope and serial", () => {
    const row = {
      ...sourceRow(),
      CustomerId: { Id: 11, CustomerCode: "CUS-A" },
      ProjectId: null,
      SerialNumber: "UNKNOWN-SN-CUSTOMER",
      ScopeResolutionState: "OutOfScope",
    };

    expect(new ReportDetailSharePointMapper().mapDrilldown(row)).toEqual(expect.objectContaining({
      customerCode: "CUS-A",
      projectCode: undefined,
      serialNumber: "UNKNOWN-SN-CUSTOMER",
      scopeResolutionState: "OutOfScope",
    }));
  });

  it("adds safe item and parent identity to a related-row validation error", () => {
    try {
      new ReportDetailSharePointMapper().mapSlaDetail({
        ...sourceRow(),
        Id: 1001,
        TicketId: { Id: 953 },
        SlaStatus: "Unsupported",
      });
      throw new Error("EXPECTED_VALIDATION_ERROR");
    } catch (error) {
      expect(error).toBeInstanceOf(ReportSourceRowValidationError);
      expect(error).toMatchObject({
        listCode: "TSS_TicketSLA",
        itemId: 1001,
        ticketId: 953,
        fieldCode: "SlaStatus",
        reason: "UNSUPPORTED_CHOICE",
      });
    }
  });

  it.each([0, -1, 1.5, Number.POSITIVE_INFINITY, Number.NaN])(
    "rejects projected lookup and person IDs with malformed value %p",
    (invalidId) => {
      const mapper = new ReportDetailSharePointMapper();
      const rows = [
        { ...sourceRow(), CustomerId: { Id: invalidId, CustomerCode: "CUS-A" } },
        { ...sourceRow(), ProjectId: { Id: invalidId, ProjectCode: "PRJ-A" } },
        { ...sourceRow(), SeverityId: { Id: invalidId, SeverityCode: "Critical" } },
        { ...sourceRow(), PrimaryAssignee: { Id: invalidId, EMail: "engineer@ctin.vn" } },
      ];

      rows.forEach((row) => {
        expect(() => mapper.mapDrilldown(row))
          .toThrow(ReportSourceRowValidationError);
      });
    },
  );

  it.each([0, -1, 1.5, Number.POSITIVE_INFINITY, Number.NaN])(
    "rejects SLA and Worklog Ticket lookup IDs with malformed value %p",
    (invalidId) => {
      const mapper = new ReportDetailSharePointMapper();

      expect(() => mapper.mapSlaDetail({ ...sourceRow(), Id: invalidId }))
        .toThrow(ReportSourceRowValidationError);
      expect(() => mapper.mapSlaDetail({ ...sourceRow(), TicketId: { Id: invalidId } }))
        .toThrow(ReportSourceRowValidationError);
      expect(() => mapper.mapWorklog({ TicketId: { Id: invalidId }, DurationMinutes: 1 }))
        .toThrow(ReportSourceRowValidationError);
    },
  );

  it.each([undefined, "", "0", "-1", "1.5", "not-a-number", "999999999999999999999999999999"])
    ("falls back to 99 for an invalid numeric Severity Level %p for SLA Risk priority", (level) => {
      const result = new ReportDetailSharePointMapper().mapSlaRiskTicket({
        ...sourceRow(),
        SeverityId: { Id: 51, SeverityCode: "Critical", Level: level },
      });
      expect(result.severityLevel).toBe(99);
    });
});

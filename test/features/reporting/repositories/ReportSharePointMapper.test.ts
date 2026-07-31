import ReportSharePointMapper from "../../../../src/features/reporting/repositories/ReportSharePointMapper";

describe("ReportSharePointMapper", () => {
  const mapper = new ReportSharePointMapper();

  it("maps verified Ticket lookup, Person, DateTime and Choice fields", () => {
    expect(mapper.mapTicket({
      Id: 7,
      TicketCode: "TKT-007",
      Status: "In Progress",
      Created: "2026-07-01T01:02:03.000Z",
      ClosedAt: "2026-07-30T01:02:03.000Z",
      SeverityId: { Id: 4, SeverityCode: "Critical" },
      PrimaryAssignee: { EMail: "engineer@example.com" },
    })).toEqual({
      id: 7,
      ticketCode: "TKT-007",
      createdAt: "2026-07-01T01:02:03.000Z",
      closedAt: "2026-07-30T01:02:03.000Z",
      currentStatus: "In Progress",
      severityCode: "Critical",
      primaryAssigneeEmail: "engineer@example.com",
    });
  });

  it("maps expanded lookup objects and numeric lookup-id fallbacks", () => {
    expect(mapper.mapTicketSla({
      Id: 9,
      TicketId: { Id: 7, TicketCode: "TKT-007" },
      SlaStatus: "At Risk",
    })).toEqual({ id: 9, ticketId: 7, currentStatus: "At Risk" });

    expect(mapper.mapTicketSla({
      Id: 10,
      TicketIdId: 8,
      SlaStatus: "Breached",
    })).toEqual({ id: 10, ticketId: 8, currentStatus: "Breached" });
  });

  it("maps exact SLA event Choice values and requires the TicketSLA relation", () => {
    expect(mapper.mapSlaEvent({
      Id: 21,
      TicketIdId: 7,
      TicketSLAId: { Id: 9 },
      EventType: "WARN",
      OccurredAt: "2026-07-02T01:02:03.000Z",
    })).toEqual({
      id: 21,
      ticketId: 7,
      eventType: "WARN",
      occurredAt: "2026-07-02T01:02:03.000Z",
    });

    expect(() => mapper.mapSlaEvent({
      Id: 21,
      TicketIdId: 7,
      EventType: "WARN",
      OccurredAt: "2026-07-02T01:02:03.000Z",
    })).toThrow("TSS_TicketSLAEvents.TicketSLAId");
  });

  it("maps status JSON payloads and numeric Ticket lookup fallback", () => {
    expect(mapper.mapStatusActivity({
      Id: 31,
      TicketIdId: 7,
      ActivityType: "Status",
      OccurredAt: "2026-07-03T01:02:03.000Z",
      PreviousValueJson: JSON.stringify({ status: "Assigned" }),
      NewValueJson: JSON.stringify({ status: "In Progress" }),
    })).toEqual({
      id: 31,
      ticketId: 7,
      occurredAt: "2026-07-03T01:02:03.000Z",
      previousStatus: "Assigned",
      newStatus: "In Progress",
    });
  });

  it("rejects a status activity whose required ActivityType is missing", () => {
    expect(() => mapper.mapStatusActivity({
      Id: 31,
      TicketIdId: 7,
      OccurredAt: "2026-07-03T01:02:03.000Z",
      PreviousValueJson: "{\"status\":\"Assigned\"}",
      NewValueJson: "{\"status\":\"In Progress\"}",
    })).toThrow("TSS_TicketActivities.ActivityType");
  });

  it("rejects a status activity whose ActivityType is not Status", () => {
    expect(() => mapper.mapStatusActivity({
      Id: 31,
      TicketIdId: 7,
      ActivityType: "Worklog",
      OccurredAt: "2026-07-03T01:02:03.000Z",
      PreviousValueJson: "{\"status\":\"Assigned\"}",
      NewValueJson: "{\"status\":\"In Progress\"}",
    })).toThrow("TSS_TicketActivities.ActivityType");
  });

  it.each([
    [{ Id: 31, ActivityType: "Status", OccurredAt: "2026-07-03T01:02:03.000Z", PreviousValueJson: "{\"status\":\"Assigned\"}", NewValueJson: "{\"status\":\"Closed\"}" }, "TSS_TicketActivities.TicketId"],
    [{ Id: 31, TicketIdId: 7, ActivityType: "Status", PreviousValueJson: "{\"status\":\"Assigned\"}", NewValueJson: "{\"status\":\"Closed\"}" }, "TSS_TicketActivities.OccurredAt"],
    [{ Id: 31, TicketIdId: 7, ActivityType: "Status", OccurredAt: "2026-07-03T01:02:03.000Z", PreviousValueJson: "{}", NewValueJson: "{\"status\":\"Closed\"}" }, "TSS_TicketActivities.PreviousValueJson"],
  ])("rejects malformed required activity source data with field context", (row, field) => {
    expect(() => mapper.mapStatusActivity(row)).toThrow(field);
  });

  it("rejects invalid DateTime and exact Ticket/SLA Choice values", () => {
    expect(() => mapper.mapTicket({
      Id: 7,
      TicketCode: "TKT-007",
      Status: "InProgress",
      Created: "2026-07-01",
      SeverityId: { Id: 4, SeverityCode: "Critical" },
    })).toThrow("TSS_Tickets.Created");

    expect(() => mapper.mapTicket({
      Id: 7,
      TicketCode: "TKT-007",
      Status: "InProgress",
      Created: "2026-07-01T01:02:03.000Z",
      SeverityId: { Id: 4, SeverityCode: "Critical" },
    })).toThrow("TSS_Tickets.Status");

    expect(() => mapper.mapTicketSla({
      Id: 9,
      TicketIdId: 7,
      SlaStatus: "Warning",
    })).toThrow("TSS_TicketSLA.SlaStatus");
  });

  it.each([
    [{ "@odata.etag": "\"4\"", Id: 3 }, "\"4\""],
    [{ __metadata: { etag: "\"5\"" }, Id: 3 }, "\"5\""],
  ])("maps SharePoint ETag from supported response shapes", (etagRow, expected) => {
    const row = {
      ...etagRow,
      CacheKey: "REP:v1:key",
      PeriodKey: "2026-07",
      BuildStatus: "Calculating",
      BuildLeaseUntil: "2026-07-31T10:02:00.000Z",
      BuildOwnerEmail: "owner@example.com",
      MetricJson: JSON.stringify({
        schemaVersion: 1,
        query: {
          dateRange: {
            fromInclusive: "2026-06-30T17:00:00.000Z",
            toExclusive: "2026-07-31T17:00:00.000Z",
            timeZone: "Asia/Ho_Chi_Minh",
          },
          scope: { all: true },
          filter: {
            regionKeys: [],
            customerCodes: [],
            projectCodes: [],
            teamKeys: [],
            assigneeEmails: [],
            ticketTypeKeys: [],
            severityKeys: [],
            statusKeys: [],
            slaStatusKeys: [],
          },
        },
        result: null,
      }),
    };

    expect(mapper.mapSummary(row).etag).toBe(expected);
  });

  it("rejects malformed summary envelopes instead of accepting a cache-shaped object", () => {
    expect(() => mapper.mapSummary({
      Id: 3,
      "@odata.etag": "\"4\"",
      CacheKey: "REP:v1:key",
      PeriodKey: "2026-07",
      BuildStatus: "Calculating",
      MetricJson: JSON.stringify({
        schemaVersion: 1,
        query: {},
        result: { metrics: {} },
      }),
    })).toThrow("TSS_ReportSummary.MetricJson");
  });
});

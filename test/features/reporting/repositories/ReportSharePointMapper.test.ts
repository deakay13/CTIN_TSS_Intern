import ReportSharePointMapper from "../../../../src/features/reporting/repositories/ReportSharePointMapper";
import ReportSourceRowValidationError from "../../../../src/features/reporting/repositories/ReportSourceRowValidationError";

describe("ReportSharePointMapper", () => {
  const mapper = new ReportSharePointMapper();

  it("maps verified Ticket lookup, Person, DateTime and Choice fields", () => {
    expect(mapper.mapTicket({
      Id: 7,
      TicketCode: "TKT-007",
      Status: "InProgress",
      CustomerId: { Id: 11, CustomerCode: "CUS-A" },
      ProjectId: { Id: 21, ProjectCode: "PRJ-A" },
      AssignedTeamId: { Id: 31 },
      TicketType: "Incident",
      Created: "2026-07-01T01:02:03.000Z",
      ClosedAt: "2026-07-30T01:02:03.000Z",
      SeverityId: { Id: 4, SeverityCode: "Critical" },
      PrimaryAssignee: { Id: 41, EMail: "engineer@example.com" },
    })).toEqual({
      id: 7,
      ticketCode: "TKT-007",
      createdAt: "2026-07-01T01:02:03.000Z",
      closedAt: "2026-07-30T01:02:03.000Z",
      currentStatus: "In Progress",
      customerId: 11,
      customerCode: "CUS-A",
      projectId: 21,
      projectCode: "PRJ-A",
      assignedTeamId: 31,
      ticketType: "Incident",
      severityCode: "Critical",
      primaryAssigneeId: 41,
      primaryAssigneeEmail: "engineer@example.com",
    });
  });

  it("maps optional Dashboard detail fields without changing legacy rows", () => {
    expect(mapper.mapTicket({
      Id: 70,
      TicketCode: "TKT-070",
      Subject: "Không truy cập được hệ thống",
      Priority: "High",
      RequesterName: "Nguyễn Văn B",
      RequesterEmail: "requester@example.com",
      Status: "InProgress",
      CustomerId: { Id: 11, CustomerCode: "CUS-A", Title: "Khách A" },
      ProjectId: { Id: 21, ProjectCode: "PRJ-A", Title: "Dự án A" },
      TicketType: "Incident",
      Created: "2026-07-01T01:02:03.000Z",
      FirstResponseAt: "2026-07-01T02:02:03.000Z",
      ResolvedAt: "2026-07-02T01:02:03.000Z",
      Resolution: '<div class="ExternalClass">Đã khắc phục<br>Bổ sung cấu hình &amp; kiểm tra</div>',
      SeverityId: { Id: 4, SeverityCode: "Critical" },
    })).toEqual(expect.objectContaining({
      subject: "Không truy cập được hệ thống",
      priority: "High",
      requesterName: "Nguyễn Văn B",
      requesterEmail: "requester@example.com",
      firstResponseAt: "2026-07-01T02:02:03.000Z",
      customerName: "Khách A",
      projectName: "Dự án A",
      resolution: "Đã khắc phục\nBổ sung cấu hình & kiểm tra",
      resolvedAt: "2026-07-02T01:02:03.000Z",
    }));
  });

  it("maps numeric Ticket lookup and Person ID fallbacks without expanded objects", () => {
    expect(mapper.mapTicket({
      Id: 8,
      TicketCode: "TKT-008",
      Status: "Assigned",
      CustomerIdId: 12,
      ProjectIdId: 22,
      AssignedTeamIdId: 32,
      PrimaryAssigneeId: 42,
      TicketType: "Service Request",
      Created: "2026-07-01T01:02:03.000Z",
      SeverityId: { Id: 5, SeverityCode: "Major" },
    })).toEqual(expect.objectContaining({
      customerId: 12,
      projectId: 22,
      assignedTeamId: 32,
      ticketType: "Service Request",
      primaryAssigneeId: 42,
      primaryAssigneeEmail: undefined,
    }));
  });

  it("maps Software as a supported TicketType", () => {
    expect(mapper.mapTicket({
      Id: 18,
      TicketCode: "TKT-018",
      Status: "Assigned",
      CustomerIdId: 12,
      ProjectIdId: 22,
      TicketType: "Software",
      Created: "2026-07-01T01:02:03.000Z",
      SeverityId: { Id: 5, SeverityCode: "Major" },
    })).toEqual(expect.objectContaining({ ticketType: "Software" }));
  });

  it("rejects an unsupported TicketType on an otherwise valid Ticket row", () => {
    expect(() => mapper.mapTicket({
      Id: 8,
      TicketCode: "TKT-008",
      Status: "Assigned",
      CustomerIdId: 12,
      ProjectIdId: 22,
      TicketType: "Problem",
      Created: "2026-07-01T01:02:03.000Z",
      SeverityId: { Id: 5, SeverityCode: "Major" },
    })).toThrow("TSS_Tickets.TicketType");
  });

  it("maps an OutOfScope Ticket with an optional Customer and no Project", () => {
    expect(mapper.mapTicket({
      Id: 9,
      TicketCode: "TKT-009",
      Status: "New",
      CustomerId: { Id: 12, CustomerCode: "CUS-OOS" },
      TicketType: "Incident",
      Created: "2026-07-01T01:02:03.000Z",
      SerialNumber: "UNKNOWN-SN-CUSTOMER",
      ScopeResolutionState: "OutOfScope",
      SeverityId: { Id: 5, SeverityCode: "Out of scope" },
    })).toEqual(expect.objectContaining({
      customerId: 12,
      customerCode: "CUS-OOS",
      projectId: undefined,
      serialNumber: "UNKNOWN-SN-CUSTOMER",
      scopeResolutionState: "OutOfScope",
    }));
  });

  it("returns safe typed metadata for an identifiable invalid Ticket", () => {
    try {
      mapper.mapTicket({
        Id: 953,
        TicketCode: null,
        Status: "Resolved",
        CustomerId: { Id: 11 },
        ProjectId: { Id: 21 },
        TicketType: null,
        Created: "2026-07-01T01:02:03.000Z",
        SeverityId: { Id: 4, SeverityCode: "Critical" },
      });
      throw new Error("EXPECTED_VALIDATION_ERROR");
    } catch (error) {
      expect(error).toBeInstanceOf(ReportSourceRowValidationError);
      expect(error).toMatchObject({
        code: "REPORT_SOURCE_ROW_INVALID",
        listCode: "TSS_Tickets",
        itemId: 953,
        ticketId: 953,
        fieldCode: "TicketCode",
        reason: "REQUIRED_FIELD_MISSING",
      });
      expect(JSON.stringify(error)).not.toContain("payload");
    }
  });

  it("does not reclassify an unknown mapper exception", () => {
    const row = { Id: 953 } as Record<string, unknown>;
    Object.defineProperty(row, "SeverityId", {
      get: () => { throw new Error("PROGRAMMER_FAILURE"); },
    });

    try {
      mapper.mapTicket(row);
      throw new Error("EXPECTED_PROGRAMMER_FAILURE");
    } catch (error) {
      expect(error).not.toBeInstanceOf(ReportSourceRowValidationError);
      expect(error).toEqual(new Error("PROGRAMMER_FAILURE"));
    }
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
      NewValueJson: JSON.stringify({ status: "InProgress" }),
    })).toEqual({
      id: 31,
      ticketId: 7,
      occurredAt: "2026-07-03T01:02:03.000Z",
      previousStatus: "Assigned",
      newStatus: "In Progress",
    });
  });

  it.each([
    ["Assign", "New", "InProgress", "In Progress"],
    ["Approval", "Resolved", "Closed", "Closed"],
  ])("maps %s journals that change ticket status", (activityType, previous, target, expected) => {
    expect(mapper.mapStatusActivity({
      Id: 32, TicketIdId: 5, ActivityType: activityType,
      OccurredAt: "2026-07-03T01:02:03.000Z",
      PreviousValueJson: JSON.stringify({ status: previous }),
      NewValueJson: JSON.stringify({ targetStatus: target, changes: { status: target } }),
    })).toMatchObject({ previousStatus: previous, newStatus: expected });
  });

  it.each(["Assign", "Approval"])("ignores %s audits without a status transition", (activityType) => {
    expect(mapper.mapStatusActivity({
      Id: 33, TicketIdId: 5, ActivityType: activityType,
      NewValueJson: JSON.stringify({ changes: { assignedTeamId: 2 } }),
    })).toBeUndefined();
  });

  it("maps completed TKT transition journals from changes.status", () => {
    expect(mapper.mapStatusActivity({
      Id: 32,
      TicketIdId: 5,
      ActivityType: "Status",
      OccurredAt: "2026-07-03T01:02:03.000Z",
      PreviousValueJson: JSON.stringify({ status: "Assigned" }),
      NewValueJson: JSON.stringify({
        schemaVersion: 1,
        targetStatus: "InProgress",
        changes: { status: "InProgress" },
      }),
    })).toMatchObject({
      id: 32,
      ticketId: 5,
      previousStatus: "Assigned",
      newStatus: "In Progress",
    });
  });

  it("ignores TKT retry and superseded status audit activities", () => {
    expect(mapper.mapStatusActivity({
      Id: 33,
      TicketIdId: 6,
      ActivityType: "Status",
      OccurredAt: "2026-07-03T01:02:03.000Z",
      NewValueJson: JSON.stringify({
        operationKey: "ticket-sla:6:StatusInProgress:corr-1",
        outcome: "RetryRequired",
      }),
    })).toBeUndefined();
  });

  it.each([
    [{
      schemaVersion: 1,
      operationType: "CreateOutOfScopeSla",
      actionCode: "ticket.create",
      changes: {},
      slaStep: { kind: "startOutOfScope", slaCode: "Out of scope" },
    }],
    [{
      schemaVersion: 1,
      operationType: "ScopeCorrection",
      actionCode: "ticket.status.update",
      changes: {
        customerId: 2136,
        projectId: 124,
        scopeResolutionState: "OutOfScope",
      },
    }],
  ])("ignores non-status technical activity journals", (newValueJson) => {
    expect(mapper.mapStatusActivity({
      Id: 37,
      TicketIdId: 3017,
      ActivityType: "Status",
      OccurredAt: "2026-09-04T03:08:57.000Z",
      NewValueJson: JSON.stringify(newValueJson),
    })).toBeUndefined();
  });

  it.each([
    ["Onsite", 34, "onsiteAt", "2026-08-25T00:38:46.249Z"],
    ["Workaround", 35, "workaroundAt", "2026-08-25T16:40:40.808Z"],
  ])("ignores completed %s milestone journals without a status transition", (
    milestone,
    id,
    changedField,
    occurredAt,
  ) => {
    expect(mapper.mapStatusActivity({
      Id: id,
      TicketIdId: 7,
      ActivityType: "Status",
      OccurredAt: occurredAt,
      NewValueJson: JSON.stringify({
        schemaVersion: 1,
        operationType: milestone,
        actionCode: "ticket.milestone.record",
        expectedVersion: '"4"',
        occurredAt,
        slaEventKey: `ticket-sla:7:${milestone}:corr-1`,
        changes: { [changedField]: occurredAt, version: "NaN" },
        slaStep: { kind: "milestone", milestone },
      }),
    })).toBeUndefined();
  });

  it("rejects a status activity whose required ActivityType is missing", () => {
    expect(() => mapper.mapStatusActivity({
      Id: 31,
      TicketIdId: 7,
      OccurredAt: "2026-07-03T01:02:03.000Z",
      PreviousValueJson: "{\"status\":\"Assigned\"}",
      NewValueJson: "{\"status\":\"InProgress\"}",
    })).toThrow("TSS_TicketActivities.ActivityType");
  });

  it("rejects a status activity whose ActivityType is not Status", () => {
    expect(() => mapper.mapStatusActivity({
      Id: 31,
      TicketIdId: 7,
      ActivityType: "Worklog",
      OccurredAt: "2026-07-03T01:02:03.000Z",
      PreviousValueJson: "{\"status\":\"Assigned\"}",
      NewValueJson: "{\"status\":\"InProgress\"}",
    })).toThrow("TSS_TicketActivities.ActivityType");
  });

  it("does not map Communication evidence as a status fact", () => {
    expect(() => mapper.mapStatusActivity({
      Id: 35,
      TicketIdId: 7,
      ActivityType: "Communication",
      OccurredAt: "2026-09-02T08:00:00.000Z",
      PreviousValueJson: "{}",
      NewValueJson: JSON.stringify({ messageKey: "MSG-1" }),
    })).toThrow("TSS_TicketActivities.ActivityType");
  });

  it.each([
    [{ Id: 31, ActivityType: "Status", OccurredAt: "2026-07-03T01:02:03.000Z", PreviousValueJson: "{\"status\":\"Assigned\"}", NewValueJson: "{\"status\":\"Closed\"}" }, "TSS_TicketActivities.TicketId"],
    [{ Id: 31, TicketIdId: 7, ActivityType: "Status", PreviousValueJson: "{\"status\":\"Assigned\"}", NewValueJson: "{\"status\":\"Closed\"}" }, "TSS_TicketActivities.OccurredAt"],
  ])("rejects malformed required activity source data with field context", (row, field) => {
    expect(() => mapper.mapStatusActivity(row)).toThrow(field);
  });

  it("rejects invalid DateTime and exact Ticket/SLA Choice values", () => {
    expect(() => mapper.mapTicket({
      Id: 7,
      TicketCode: "TKT-007",
      Status: "Assigned",
      Created: "2026-07-01",
      SeverityId: { Id: 4, SeverityCode: "Critical" },
    })).toThrow("TSS_Tickets.Created");

    expect(() => mapper.mapTicket({
      Id: 7,
      TicketCode: "TKT-007",
      Status: "UnexpectedStatus",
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

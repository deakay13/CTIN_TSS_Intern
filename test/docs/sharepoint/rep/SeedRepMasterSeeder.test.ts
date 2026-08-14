// eslint-disable-next-line @typescript-eslint/no-var-requires
const seeder = require("../../../../.docs/knowledge/sharepoint/REP/seed-data-total-rep/seed-rep-master.js");

function jsonResponse(value: unknown) {
  return { ok: true, status: 200, statusText: "OK", text: async () => JSON.stringify(value) };
}

describe("REP master seeder safety", () => {
  it("is dry-run unless apply is explicitly true and guards cleanup", () => {
    expect(seeder.normalizeOptions()).toMatchObject({ apply: false, cleanupDuplicates: false });
    expect(seeder.normalizeOptions({ delayMs: 0 }).delayMs).toBe(0);
    expect(() => seeder.assertCleanupConfirmation(seeder.normalizeOptions({ apply: true, cleanupDuplicates: true })))
      .toThrow("CLEANUP_CONFIRMATION_REQUIRED");
    expect(() => seeder.assertCleanupConfirmation(seeder.normalizeOptions({
      apply: true,
      cleanupDuplicates: true,
      confirmCleanup: "RECYCLE_REP_MASTER_QA_DUPLICATES_V1",
    }))).not.toThrow();
  });

  it("normalizes only unique positive repair TicketSLA identifiers", () => {
    expect(seeder.normalizeOptions({ repairTicketSlaIds: [782, "782", 0, -1, "x", 783] }))
      .toMatchObject({ repairTicketSlaIds: [782, 783] });
  });

  it("builds a repair update that changes only the SLA definition lookup", () => {
    expect(seeder.buildTicketSlaRepairOperations([
      { Id: 782, TicketIdId: 852, SLADefinitionIdId: 1, SlaStatus: "Breached" },
    ], 7)).toEqual([{
      listTitle: "TSS_TicketSLA", key: "TicketSLA#782", method: "MERGE",
      url: "lists/getByTitle('TSS_TicketSLA')/items(782)", body: { SLADefinitionIdId: 7 },
    }]);
  });

  it("assigns QA SLA tickets round-robin while preserving ACC-NOSLA as unassigned", () => {
    const assignments = seeder.buildQaAssigneePlan([
      { Id: 1, Title: "REP-MASTER-QA-ACC-NOSLA" },
      { Id: 2, Title: "REP-MASTER-QA-ACC-NEW" },
      { Id: 3, Title: "REP-MASTER-QA-BULK-1" },
      { Id: 4, Title: "REP-MASTER-QA-BULK-2" },
    ], { "minhnv@ctin.vn": 11, "tester02@ctin.vn": 13, "tester03@ctin.vn": 14 });
    expect(assignments).toEqual({ 2: 11, 3: 13, 4: 14 });
  });

  it("creates positive-duration Worklog operations only for assigned QA tickets", () => {
    const operations = seeder.buildQaWorklogOperations([
      { Id: 2, Title: "REP-MASTER-QA-ACC-NEW" },
    ], { 2: 11 }, []);
    expect(operations).toHaveLength(1);
    expect(operations[0].body).toMatchObject({ TicketIdId: 2, ActivityType: "Worklog", DurationMinutes: expect.any(Number) });
    expect(operations[0].body.DurationMinutes).toBeGreaterThan(0);
    expect(seeder.buildQaWorklogOperations([{ Id: 2, Title: "REP-MASTER-QA-ACC-NEW" }], { 2: 11 }, [
      { TicketId: { Id: 2 }, ActivityType: "Worklog", DurationMinutes: 30 },
    ])).toEqual([]);
  });

  it("keeps the default invocation read-only after schema preflight", async () => {
    const originalFetch = global.fetch;
    const consoleLog = jest.spyOn(console, "log").mockImplementation(() => undefined);
    const ticketFields: Array<{ InternalName: string; Choices?: string[] }> = [
      "TicketCode", "Subject", "Description", "CustomerId", "ProjectId", "SeverityId", "AssignedTeamId", "PrimaryAssignee", "CustomerCode", "ProjectCode",
    ].map((InternalName) => ({ InternalName }));
    ticketFields.push(
      { InternalName: "Status", Choices: ["New", "Assigned", "InProgress", "Waiting", "Resolved", "Closed", "Cancelled"] },
      { InternalName: "Channel", Choices: ["Email", "Hotline", "Portal", "Manual"] },
      { InternalName: "Priority", Choices: ["P1", "P2", "P3", "P4"] },
      { InternalName: "TicketType", Choices: ["Incident", "Service Request"] },
      { InternalName: "ApprovalStatus", Choices: ["NotRequired"] },
      { InternalName: "WaitingReason", Choices: ["Customer"] },
    );
    const fetchImpl = jest.fn(async (url: string, _init?: RequestInit) => {
      if (url.includes("TSS_Tickets')/fields")) return jsonResponse({ value: ticketFields });
      if (url.includes("TSS_TicketSLA')/fields")) return jsonResponse({ value: [
        { InternalName: "TicketId" }, { InternalName: "SLADefinitionId" },
        { InternalName: "SlaStatus", Choices: ["Breached", "At Risk", "On Track", "Met"] },
      ] });
      if (url.includes("TSS_TicketSLAEvents')/fields")) return jsonResponse({ value: [
        { InternalName: "Title" }, { InternalName: "TicketId" }, { InternalName: "TicketSLAId" },
        { InternalName: "EventType", Choices: ["START", "WARN", "BREACH", "PAUSE", "RESUME", "MET"] }, { InternalName: "OccurredAt" },
      ] });
      if (url.includes("TSS_TicketActivities')/fields")) return jsonResponse({ value: [
        { InternalName: "TicketId" }, { InternalName: "Title" }, { InternalName: "Content" }, { InternalName: "DurationMinutes" }, { InternalName: "OccurredAt" },
        { InternalName: "ActivityType", Choices: ["Worklog"] },
      ] });
      if (url.includes("TSS_NotificationLogs')/fields")) return jsonResponse({ value: [
        "Title", "EntityKey", "IdempotencyKey", "TicketId", "TicketSLAId", "ProjectId", "SLADefinitionId", "RecipientsJson", "RetryCount", "MaxRetries", "SentAt", "SourceModule",
      ].map((InternalName): { InternalName: string; Choices?: string[] } => ({ InternalName })).concat([
        { InternalName: "Target", Choices: ["resolution"] },
        { InternalName: "ActionType", Choices: ["EscalateL1", "EscalateL2", "EscalateL3"] },
        { InternalName: "Channel", Choices: ["Email"] },
        { InternalName: "Status", Choices: ["Sent"] },
      ]) });
      return jsonResponse({ value: [] });
    });
    global.fetch = fetchImpl as unknown as typeof global.fetch;

    await expect(seeder.runRepMasterSeeder()).resolves.toMatchObject({
      applied: false, dryRun: true, plannedTickets: 510, plannedTicketSla: 509,
      plannedTimelineEvents: 192, plannedEscalations: 26, repairTicketSlaIds: [],
    });
    await expect(seeder.runRepMasterSeeder({ repairTicketSlaIds: [782] })).resolves.toMatchObject({
      applied: false, dryRun: true, repairTicketSlaIds: [782],
    });
    const calls = fetchImpl.mock.calls as Array<[string, RequestInit | undefined]>;
    expect(calls.some(([url]) => url.includes("contextinfo"))).toBe(false);
    expect(calls.every(([, init]) => !init || !init.method || init.method === "GET")).toBe(true);

    global.fetch = originalFetch;
    consoleLog.mockRestore();
  });
});

describe("REP master seeder verification", () => {
  it("counts SLA only when its TicketId belongs to a QA ticket", () => {
    const result = seeder.buildVerification({
      tickets: [{ Id: 1, Title: "REP-MASTER-QA-A", Status: "New" }, { Id: 2, Title: "REP-MASTER-QA-B", Status: "Assigned" }],
      slas: [{ TicketIdId: 1, SlaStatus: "On Track" }, { TicketIdId: 999, SlaStatus: "Breached" }],
      expectedTicketCount: 2, expectedSlaCount: 1, failures: [],
    });
    expect(result.success).toBe(true);
    expect(result.ticketStatusCounts).toMatchObject({ New: 1, Assigned: 1, Cancelled: 0 });
    expect(result.slaStatusCounts).toMatchObject({ "On Track": 1, Breached: 0 });
  });

  it("never reports success when writes fail or verification is incomplete", () => {
    expect(seeder.buildVerification({ tickets: [], slas: [], expectedTicketCount: 1, expectedSlaCount: 0, failures: [] }).success).toBe(false);
    expect(seeder.buildVerification({
      tickets: [{ Id: 1, Title: "REP-MASTER-QA-A", Status: "Cancelled" }], slas: [],
      expectedTicketCount: 1, expectedSlaCount: 0, failures: [{ listTitle: "TSS_Tickets", status: 400 }],
    }).success).toBe(false);
  });

  it("requires a readable SLA definition and state-history events for every QA SLA", () => {
    const input = {
      tickets: [{ Id: 1, Title: "REP-MASTER-QA-A", Status: "Assigned" }],
      slas: [{ Id: 10, TicketIdId: 1, SLADefinitionIdId: 7, SlaStatus: "At Risk" }],
      definitions: [{ Id: 7, SlaCode: "STANDARD", OData__UIVersionString: "1.0", SeverityId: { Level: "Normal" } }],
      events: [
        { TicketIdId: 1, TicketSLAIdId: 10, EventType: "START", OccurredAt: "2026-08-01T00:00:00.000Z" },
        { TicketIdId: 1, TicketSLAIdId: 10, EventType: "WARN", OccurredAt: "2026-08-02T00:00:00.000Z" },
      ],
      expectedTicketCount: 1, expectedSlaCount: 1, failures: [] as unknown[],
    };
    expect(seeder.buildVerification(input).success).toBe(true);
    expect(seeder.buildVerification({ ...input, definitions: [] })).toMatchObject({
      success: false, integrityFailures: ["SLA_DEFINITION_INVALID:10:7"],
    });
    expect(seeder.buildVerification({ ...input, events: input.events.slice(0, 1) })).toMatchObject({
      success: false, integrityFailures: ["SLA_EVENT_MISSING:10:WARN"],
    });
  });

  it("builds deterministic state events that reconstruct the selected SLA status", () => {
    const intents = seeder.buildSlaEventIntents([
      { Id: 10, TicketIdId: 1, SlaStatus: "On Track" },
      { Id: 11, TicketIdId: 2, SlaStatus: "Breached" },
    ]);
    expect(intents.map((event: { ticketSlaId: number; eventType: string }) => `${event.ticketSlaId}:${event.eventType}`)).toEqual([
      "10:START", "11:START", "11:BREACH",
    ]);
  });

  it("builds 192 diverse REP SLA events across 14 completed days", () => {
    const slas = Array.from({ length: 164 }, (_, index) => ({
      Id: index + 1,
      TicketIdId: index + 1001,
      SlaStatus: index < 88 ? "At Risk" : index < 136 ? "Breached" : "On Track",
    }));
    const plan = seeder.buildDiverseTimelinePlan(slas, new Date("2026-08-13T12:00:00.000Z"));
    expect(plan.events).toHaveLength(192);
    expect(plan.events.filter((item: any) => item.eventType === "WARN")).toHaveLength(88);
    expect(plan.events.filter((item: any) => item.eventType === "BREACH")).toHaveLength(48);
    expect(plan.events.filter((item: any) => item.eventType === "PAUSE")).toHaveLength(28);
    expect(plan.events.filter((item: any) => item.eventType === "RESUME")).toHaveLength(28);
    expect(new Set(plan.events.map((item: any) => item.dayKey)).size).toBe(14);
  });

  it("keeps every PAUSE before its paired RESUME on the same SLA and day", () => {
    const slas = Array.from({ length: 164 }, (_, index) => ({
      Id: index + 1,
      TicketIdId: index + 1001,
      SlaStatus: index < 88 ? "At Risk" : index < 136 ? "Breached" : "On Track",
    }));
    const plan = seeder.buildDiverseTimelinePlan(slas, new Date("2026-08-13T12:00:00.000Z"));
    const pauses = plan.events.filter((item: any) => item.eventType === "PAUSE");
    pauses.forEach((pause: any) => {
      const resume = plan.events.find((item: any) => item.eventType === "RESUME" && item.pairKey === pause.pairKey);
      expect(new Date(resume.occurredAt).getTime()).toBeGreaterThan(new Date(pause.occurredAt).getTime());
    });
  });

  it("builds 26 Sent SLA escalation logs with deterministic keys", () => {
    const candidates = Array.from({ length: 48 }, (_, index) => ({
      ticketId: index + 1001,
      ticketSlaId: index + 1,
      ticketCode: `REP-MASTER-QA-${index + 1}`,
    }));
    const logs = seeder.buildSlaEscalationIntents(candidates, new Date("2026-08-13T12:00:00.000Z"));
    expect(logs).toHaveLength(26);
    expect(logs.filter((item: any) => item.actionType === "EscalateL1")).toHaveLength(9);
    expect(logs.filter((item: any) => item.actionType === "EscalateL2")).toHaveLength(9);
    expect(logs.filter((item: any) => item.actionType === "EscalateL3")).toHaveLength(8);
    expect(logs.every((item: any) => item.sourceModule === "SLA" && item.status === "Sent")).toBe(true);
  });

  it("does not build duplicate SharePoint posts when deterministic identities already exist", () => {
    const event = {
      ticketId: 1, ticketSlaId: 10, eventType: "WARN", occurredAt: "2026-08-12T11:00:00.000Z",
      key: "REP-MASTER-QA-TIMELINE-10-20260812-WARN-1", title: "REP-MASTER-QA-TIMELINE-10-20260812-WARN-1",
    };
    expect(seeder.buildMissingTimelineEventOperations([event], [{ Title: event.title }])).toEqual([]);
    expect(seeder.buildMissingEscalationOperations([{ idempotencyKey: "REP-MASTER-QA-ESC-1" }], [{ IdempotencyKey: "REP-MASTER-QA-ESC-1" }])).toEqual([]);
  });

  it("writes report-compatible lookup and sent fields for a missing escalation", () => {
    const operation = seeder.buildMissingEscalationOperations([{
      ticketId: 1, ticketSlaId: 10, ticketCode: "REP-MASTER-QA-A", idempotencyKey: "REP-MASTER-QA-ESC-10",
      actionType: "EscalateL1", sentAt: "2026-08-12T09:00:00.000Z",
    }], [], { projectId: 3, slaDefId: 7 })[0];
    expect(operation.body).toMatchObject({
      TicketIdId: 1, TicketSLAIdId: 10, ProjectIdId: 3, SLADefinitionIdId: 7,
      ActionType: "EscalateL1", Status: "Sent", SourceModule: "SLA",
    });
  });

  it("fails diverse timeline verification when a report-facing type count is incomplete", () => {
    const result = seeder.buildDiverseTimelineVerification({
      events: [{ Title: "REP-MASTER-QA-TIMELINE-1-20260812-WARN-1", EventType: "WARN" }],
      notifications: [],
    });
    expect(result).toMatchObject({
      success: false,
      failures: expect.arrayContaining(["TIMELINE_WARN_COUNT:1/88", "ESCALATION_COUNT:0/26"]),
    });
  });

  it("rejects repair targets that are not returned by SharePoint", () => {
    expect(() => seeder.assertRepairTargets([782], [])).toThrow("REPAIR_TICKET_SLA_NOT_FOUND: 782");
  });

  it("verifies a production repair graph without depending on the QA title prefix", () => {
    const result = seeder.buildVerification({
      tickets: [{ Id: 852, Title: "Production ticket", Status: "InProgress" }],
      slas: [{ Id: 782, TicketIdId: 852, SLADefinitionIdId: 7, SlaStatus: "Breached" }],
      definitions: [{ Id: 7, SlaCode: "STANDARD", OData__UIVersionString: "1.0", SeverityId: { Level: "Normal" } }],
      events: [
        { TicketIdId: 852, TicketSLAIdId: 782, EventType: "START", OccurredAt: "2026-08-01T00:00:00.000Z" },
        { TicketIdId: 852, TicketSLAIdId: 782, EventType: "BREACH", OccurredAt: "2026-08-02T00:00:00.000Z" },
      ],
      expectedTicketCount: 1, expectedSlaCount: 1, failures: [] as unknown[],
    });
    expect(result).toMatchObject({ success: true, integrityFailures: [] });
  });

  it("fails engineer seed verification when an SLA ticket lacks a valid Worklog", () => {
    expect(seeder.buildEngineerSeedVerification({
      tickets: [{ Id: 2, Title: "REP-MASTER-QA-ACC-NEW", PrimaryAssigneeId: 11 }],
      ticketIdsWithSla: [2], worklogs: [], allowedAssigneeIds: [11, 13, 14],
    })).toEqual({ success: false, failures: ["WORKLOG_MISSING:2"] });
  });

  it("fails engineer seed verification when the assignee is outside the allowed QA engineers", () => {
    expect(seeder.buildEngineerSeedVerification({
      tickets: [{ Id: 2, Title: "REP-MASTER-QA-ACC-NEW", PrimaryAssigneeId: 99 }],
      ticketIdsWithSla: [2],
      worklogs: [{ TicketId: { Id: 2 }, ActivityType: "Worklog", DurationMinutes: 30 }],
      allowedAssigneeIds: [11, 13, 14],
    })).toEqual({ success: false, failures: ["ASSIGNEE_INVALID:2"] });
  });
});

describe("REP master seeder SharePoint diagnostics", () => {
  it("keeps the SharePoint response body when a direct write returns 400", async () => {
    const originalFetch = global.fetch;
    const consoleError = jest.spyOn(console, "error").mockImplementation(() => undefined);
    global.fetch = jest.fn().mockResolvedValue({
      ok: false, status: 400, statusText: "Bad Request",
      text: async () => '{"error":{"message":{"value":"TicketType invalid"}}}',
    }) as unknown as typeof global.fetch;

    await expect(seeder.sendOperation({
      listTitle: "TSS_Tickets", key: "REP-MASTER-QA-A", method: "POST",
      url: "lists/getByTitle('TSS_Tickets')/items", body: { TicketType: "Unexpected" },
    }, "digest")).rejects.toThrow("TicketType invalid");

    global.fetch = originalFetch;
    consoleError.mockRestore();
  });
});

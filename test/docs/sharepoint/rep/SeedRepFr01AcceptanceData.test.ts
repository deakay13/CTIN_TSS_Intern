import * as fs from "fs";
import * as path from "path";

// eslint-disable-next-line @typescript-eslint/no-var-requires
const seeder = require("../../../../.docs/knowledge/sharepoint/REP/seed-rep-fr-01-acceptance-data.js");
// eslint-disable-next-line @typescript-eslint/no-var-requires
const schemaMigration = require("../../../../.docs/knowledge/sharepoint/REP/migrate-rep-fr-01-ticket-schema.js");

function createMatchingState(fixture: unknown) {
  const initialPlan = seeder.buildFixturePlan(fixture, {
    lists: {},
    currentUser: { id: 9, email: "qa@example.com" },
  });
  const lists = initialPlan.operations.reduce((result: Record<string, unknown[]>, operation: {
    listTitle: string;
    expectedState: Record<string, unknown>;
  }, index: number) => {
    const rows = result[operation.listTitle] || (result[operation.listTitle] = []);
    rows.push({ Id: index + 100, ...operation.expectedState });
    return result;
  }, {});

  return { lists, currentUser: { id: 9, email: "qa@example.com" } };
}

function createConflictingState(fixture: unknown) {
  const state = JSON.parse(JSON.stringify(createMatchingState(fixture)));
  const ticket = state.lists.TSS_Tickets.find((row: { TicketCode: string }) => row.TicketCode === "REP-FR-01-QA-AT-RISK-OPEN");
  ticket.Status = "Assigned";
  return state;
}

function jsonResponse(body: unknown, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: status === 200 ? "OK" : "Error",
    json: async () => body,
    text: async () => JSON.stringify(body),
  };
}

describe("REP-FR-01 fixture definition", () => {
  it("defines the six approved Ticket scenarios and KPI oracle", () => {
    const fixture = seeder.createFixtureDefinition("2026-08-02");

    expect(fixture.key).toBe("REP-FR-01-QA-v1");
    expect(fixture.tickets.map((item: { code: string }) => item.code)).toEqual([
      "REP-FR-01-QA-NEW-UNASSIGNED",
      "REP-FR-01-QA-RESOLVED-OPEN",
      "REP-FR-01-QA-CRITICAL-OPEN",
      "REP-FR-01-QA-AT-RISK-OPEN",
      "REP-FR-01-QA-BREACHED-CLOSED",
      "REP-FR-01-QA-NO-SLA",
    ]);
    expect(fixture.expectedMetrics).toEqual({
      new: 6, open: 5, inProgress: 1, waiting: 1, resolved: 2,
      closed: 1, critical: 1, unassigned: 1, atRisk: 1, breached: 1,
    });
    expect(fixture.ticketSla).toHaveLength(5);
    expect(fixture.statusActivities).toHaveLength(3);
    expect(fixture.slaEvents).toHaveLength(7);
  });

  it("places the anchor before the completed-day cutoff in UTC+7", () => {
    const anchor = seeder.createTimeAnchor(new Date("2026-08-03T08:00:00.000Z"));

    expect(anchor.anchorDate).toBe("2026-08-02");
    expect(anchor.toExclusive).toBe("2026-08-02T17:00:00.000Z");
    expect(Date.parse(anchor.ticketCreatedAt)).toBeLessThan(Date.parse(anchor.toExclusive));
    expect(Date.parse(anchor.warnAt)).toBeLessThan(Date.parse(anchor.toExclusive));
  });

  it("formats Created backdating as a SharePoint form value in UTC+7", () => {
    expect(seeder.formatSharePointFormDateTime("2026-08-02T01:00:00.000Z")).toBe("08/02/2026 08:00 AM");
  });

  it("rejects duplicate Ticket codes and an At Risk Ticket without WARN", () => {
    const fixture = seeder.createFixtureDefinition("2026-08-02");
    const duplicateCode = { ...fixture, tickets: fixture.tickets.concat(fixture.tickets[0]) };
    const missingWarn = {
      ...fixture,
      slaEvents: fixture.slaEvents.filter((event: { eventType: string }) => event.eventType !== "WARN"),
    };

    expect(() => seeder.validateFixtureDefinition(duplicateCode)).toThrow("DUPLICATE_TICKET_CODE");
    expect(() => seeder.validateFixtureDefinition(missingWarn)).toThrow("AT_RISK_HISTORY_INVALID");
  });
});

describe("REP-FR-01 fixture planning", () => {
  it("plans creates from an empty state without TSS_ReportSummary operations", () => {
    const plan = seeder.buildFixturePlan(
      seeder.createFixtureDefinition("2026-08-02"),
      { lists: {}, currentUser: { id: 9, email: "qa@example.com" } },
    );

    expect(plan.valid).toBe(true);
    expect(plan.operations.filter((item: { action: string }) => item.action === "create")).toHaveLength(31);
    expect(plan.operations.some((item: { listTitle: string }) => item.listTitle === "TSS_ReportSummary")).toBe(false);
    expect(plan.expectedMetrics).toEqual(seeder.EXPECTED_METRICS);
  });

  it("reuses matching items and blocks a nonmatching duplicate TicketCode", () => {
    const fixture = seeder.createFixtureDefinition("2026-08-02");
    const reused = seeder.buildFixturePlan(fixture, createMatchingState(fixture));
    const conflict = seeder.buildFixturePlan(fixture, createConflictingState(fixture));

    expect(reused.valid).toBe(true);
    expect(reused.operations.every((item: { action: string }) => item.action === "reuse")).toBe(true);
    expect(conflict).toMatchObject({ valid: false, errors: [expect.stringContaining("FIXTURE_CONFLICT")] });
  });

  it("reuses a Ticket when SharePoint wraps its Note description in rich text", () => {
    const fixture = seeder.createFixtureDefinition("2026-08-02");
    const state = createMatchingState(fixture);
    const ticket = state.lists.TSS_Tickets.find((row: { TicketCode: string }) => row.TicketCode === "REP-FR-01-QA-NEW-UNASSIGNED");
    ticket.Description = `<div class="ExternalClass">${ticket.Description}</div>`;

    expect(seeder.buildFixturePlan(fixture, state).valid).toBe(true);
  });

  it("fails closed for an expired fixture or missing current user ID", () => {
    const fixture = seeder.createFixtureDefinition("2026-08-02");
    const expired = seeder.buildFixturePlan(fixture, {
      lists: {}, currentUser: { id: 9, email: "qa@example.com" }, now: new Date("2026-10-01T08:00:00.000Z"),
    });
    const missingUser = seeder.buildFixturePlan(fixture, { lists: {}, currentUser: { email: "qa@example.com" } });

    expect(expired).toMatchObject({ valid: false, errors: [expect.stringContaining("FIXTURE_EXPIRED")] });
    expect(missingUser).toMatchObject({ valid: false, errors: [expect.stringContaining("CURRENT_USER_INVALID")] });
  });

  it("rejects unexpected NO-SLA children and a primary assignee on the unassigned Ticket", () => {
    const fixture = seeder.createFixtureDefinition("2026-08-02");
    const noSlaState = createMatchingState(fixture);
    noSlaState.lists.TSS_TicketSLA.push({
      Id: 999,
      TicketCode: "REP-FR-01-QA-NO-SLA",
      SlaDefinitionCode: "REP-FR-01-QA-NORMAL:1",
      SlaStatus: "On Track",
    });
    const assignedState = createMatchingState(fixture);
    const unassigned = assignedState.lists.TSS_Tickets.find((row: { TicketCode: string }) => row.TicketCode === "REP-FR-01-QA-NEW-UNASSIGNED");
    unassigned.PrimaryAssigneeId = 9;

    expect(seeder.buildFixturePlan(fixture, noSlaState).errors).toEqual(expect.arrayContaining([expect.stringContaining("NO_SLA_CHILD_INVALID")]));
    expect(seeder.buildFixturePlan(fixture, assignedState).errors).toEqual(expect.arrayContaining([expect.stringContaining("UNASSIGNED_PRIMARY_ASSIGNEE_INVALID")]));
  });
});

describe("REP-FR-01 SharePoint client", () => {
  it("follows nextLink below the SharePoint threshold", async () => {
    const fetchImpl = jest.fn()
      .mockResolvedValueOnce(jsonResponse({ value: [{ Id: 1 }], "@odata.nextLink": "https://next.example/page-2" }))
      .mockResolvedValueOnce(jsonResponse({ value: [{ Id: 2 }] }));
    const client = seeder.createSharePointClient({ fetchImpl, siteUrl: seeder.SITE_URL });

    await expect(client.getPaged("/_api/web/lists/GetByTitle('TSS_Tickets')/items?$top=200")).resolves.toEqual([{ Id: 1 }, { Id: 2 }]);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it("keeps dry-run reads separate from ensureUser and digest writes", () => {
    const client = seeder.createSharePointClient({ fetchImpl: jest.fn(), siteUrl: seeder.SITE_URL });

    expect(client.getCurrentUser).toBeDefined();
    expect(client.ensureUser).toBeDefined();
    expect(client.getRequestDigest).toBeDefined();
  });

  it("uses the hard-coded target from another tenant page", async () => {
    const fetchImpl = jest.fn(async (_url: string, _init?: RequestInit) => jsonResponse({ value: [] }));

    await expect(seeder.seedRepFr01AcceptanceData({
      fetchImpl,
      now: new Date("2026-08-03T08:00:00.000Z"),
      locationImpl: {
        origin: "https://ctinhn.sharepoint.com",
        pathname: "/sites/another-site/SitePages/home.aspx",
      },
    })).resolves.toMatchObject({ applied: false });

    expect((fetchImpl.mock.calls as Array<[string, RequestInit | undefined]>).every(([url]) => String(url).startsWith(seeder.SITE_URL))).toBe(true);
  });

  it("uses child selects and expands when reading Ticket lookups and people", async () => {
    const requestedUrls: string[] = [];
    const client = seeder.createSharePointClient({
      siteUrl: seeder.SITE_URL,
      fetchImpl: jest.fn(async (url: string) => {
        requestedUrls.push(url);
        if (url.includes("TSS_Tickets")) return jsonResponse({ value: [] });
        return jsonResponse({ value: [] });
      }),
    });

    await seeder.readFixtureState(client);

    const ticketUrl = requestedUrls.find((url) => url.includes("TSS_Tickets")) || "";
    expect(ticketUrl).toContain("PrimaryAssignee/Id");
    expect(ticketUrl).toContain("$expand=PrimaryAssignee,CustomerId,ProjectId,AssignedTeamId,SeverityId,DeviceId");
  });

  it("fails schema preflight when a required field or choice is absent", async () => {
    const emptySchema = await seeder.preflightSharePointSchema({ getListFields: jest.fn().mockResolvedValue([]) });
    expect(emptySchema).toMatchObject({ valid: false });
    expect(emptySchema.errors).toEqual(expect.arrayContaining([expect.stringContaining("SCHEMA_MISMATCH")]));

    const choiceMismatch = await seeder.preflightSharePointSchema({
      getListFields: jest.fn(async (listTitle: string) => listTitle === "TSS_Tickets" ? [
        { InternalName: "Status", Choices: { results: ["New"] } },
      ] : []),
    });
    expect(choiceMismatch.errors).toEqual(expect.arrayContaining([expect.stringContaining("CHOICE_MISMATCH")]))
  });
});

describe("REP-FR-01 Ticket schema migration", () => {
  it("plans only the two safe schema corrections for the observed tenant drift", () => {
    const plan = schemaMigration.buildPlan([
      { InternalName: "ClosedAt", TypeAsString: "DateTime", Required: true },
    ]);

    expect(plan).toEqual({
      valid: true,
      errors: [],
      operations: [
        { action: "createTicketType", listTitle: "TSS_Tickets", field: "TicketType", choices: ["Incident", "Service Request"] },
        { action: "makeClosedAtOptional", listTitle: "TSS_Tickets", field: "ClosedAt" },
      ],
    });
  });

  it("fails closed when an existing TicketType has incompatible choices", () => {
    const plan = schemaMigration.buildPlan([
      { InternalName: "TicketType", TypeAsString: "Choice", Required: true, Choices: { results: ["Incident"] } },
      { InternalName: "ClosedAt", TypeAsString: "DateTime", Required: false },
    ]);

    expect(plan).toMatchObject({ valid: false, errors: [expect.stringContaining("Service Request")] });
  });
});

describe("REP-FR-01 apply and cleanup safeguards", () => {
  function createApprovedPlan() {
    return seeder.buildFixturePlan(
      seeder.createFixtureDefinition("2026-08-02"),
      { lists: {}, currentUser: { id: 9, email: "qa@example.com" }, now: new Date("2026-08-03T08:00:00.000Z") },
    );
  }

  it("writes Ticket Created through validation then reads it back before children", async () => {
    const calls: string[] = [];
    let nextId = 10;
    let ticketId = 100;
    const client = {
      getRequestDigest: jest.fn(async () => "digest"),
      ensureUser: jest.fn(async () => 9),
      createItem: jest.fn(async (listTitle: string) => {
        calls.push(`create:${listTitle}`);
        return { Id: listTitle === "TSS_Tickets" ? ++ticketId : ++nextId };
      }),
      validateUpdateItem: jest.fn(async (listTitle: string, itemId: number, values: Array<{ FieldName: string }>) => {
        calls.push(`validate:${listTitle}:${itemId}:${values[0].FieldName}`);
        return { value: [{ HasException: false }] };
      }),
      getItemById: jest.fn(async (listTitle: string, itemId: number) => {
        calls.push(`read:${listTitle}:${itemId}`);
        return { Id: itemId, Created: "2026-08-02T01:00:00.000Z" };
      }),
    };

    await seeder.applyFixturePlan(client, createApprovedPlan(), { userEmail: "qa@example.com" });

    expect(calls.indexOf("validate:TSS_Tickets:101:Created")).toBeLessThan(calls.indexOf("create:TSS_TicketSLA"));
    expect(calls.indexOf("read:TSS_Tickets:101")).toBeLessThan(calls.indexOf("create:TSS_TicketSLA"));
    expect(client.validateUpdateItem).toHaveBeenCalledWith("TSS_Tickets", 101, [{ FieldName: "Created", FieldValue: "08/02/2026 08:00 AM" }], "digest");
    const createCalls = client.createItem.mock.calls as unknown as Array<[string, Record<string, unknown>, string]>;
    const ticketPayloads = createCalls
      .filter(([listTitle]) => listTitle === "TSS_Tickets")
      .map(([, payload]) => payload);
    expect(ticketPayloads[0].PrimaryAssigneeId).toBeUndefined();
    expect(ticketPayloads[1]).toMatchObject({ PrimaryAssigneeId: 9 });
  });

  it("returns a partial manifest and does not rollback after a failed write", async () => {
    const client = {
      getRequestDigest: jest.fn(async () => "digest"),
      ensureUser: jest.fn(async () => 9),
      createItem: jest.fn(async () => { throw new Error("write failed"); }),
      recycleItem: jest.fn(),
    };

    await expect(seeder.applyFixturePlan(client, createApprovedPlan(), { userEmail: "qa@example.com" }))
      .rejects.toMatchObject({ code: "WRITE_FAILED", partialManifest: expect.objectContaining({ verification: { status: "PARTIAL" } }) });
    expect(client.recycleItem).not.toHaveBeenCalled();
  });

  it("does not write by default", async () => {
    const dryRunFetch = jest.fn(async (_url: string, _init?: RequestInit) => jsonResponse({ value: [] }));

    const result = await seeder.seedRepFr01AcceptanceData({
      fetchImpl: dryRunFetch,
      now: new Date("2026-08-03T08:00:00.000Z"),
      downloadImpl: jest.fn(),
    });

    expect(result.applied).toBe(false);
    expect((dryRunFetch.mock.calls as Array<[string, RequestInit | undefined]>).some(([url, init]) => /contextinfo|ensureuser|recycle|validateUpdate/i.test(String(url)) || /POST|MERGE|DELETE/i.test(init?.method || "GET"))).toBe(false);
  });

  it("requires the approved confirmation before recycling manifest-created records", async () => {
    const manifest = {
      schemaVersion: 1, fixtureVersion: 1, fixtureKey: "REP-FR-01-QA-v1", siteUrl: seeder.SITE_URL,
      created: [{ listTitle: "TSS_Tickets", itemId: 42, identity: { field: "TicketCode", value: "REP-FR-01-QA-NO-SLA" } }],
      reused: [] as unknown[],
    };
    const state = { lists: { TSS_Tickets: [{ Id: 42, TicketCode: "REP-FR-01-QA-NO-SLA" }] } };
    const cleanupPlan = seeder.buildCleanupPlan(manifest, state);
    const client = { getRequestDigest: jest.fn(async () => "digest"), recycleItem: jest.fn(async () => undefined) };

    await expect(seeder.applyCleanupPlan(client, cleanupPlan, {})).resolves.toMatchObject({ applied: false });
    await seeder.applyCleanupPlan(client, cleanupPlan, { apply: true, confirmCleanup: "RECYCLE_REP_FR_01_QA_V1" });
    expect(client.recycleItem).toHaveBeenCalledWith("TSS_Tickets", 42, "digest");
  });

  it("keeps a created QA master row when a non-fixture reference remains", () => {
    const manifest = {
      schemaVersion: 1, fixtureVersion: 1, fixtureKey: "REP-FR-01-QA-v1", siteUrl: seeder.SITE_URL,
      created: [{ listTitle: "TSS_Severity", itemId: 7, identity: { field: "SeverityCode", value: "Normal" } }], reused: [] as unknown[],
    };
    const cleanupPlan = seeder.buildCleanupPlan(manifest, {
      lists: { TSS_Severity: [{ Id: 7, Title: "REP-FR-01 QA Normal", SeverityCode: "Normal" }] },
      nonFixtureReferences: { "TSS_Severity|7": true },
    });

    expect(cleanupPlan).toMatchObject({ valid: true, operations: [], warnings: [expect.stringContaining("STILL_REFERENCED")] });
  });

  it("verifies the complete fixture graph and rejects a missing SLA event", () => {
    const fixture = seeder.createFixtureDefinition("2026-08-02");
    const ready = seeder.verifyFixtureState(createMatchingState(fixture), fixture, fixture.anchor);
    const missingEvent = createMatchingState(fixture);
    missingEvent.lists.TSS_TicketSLAEvents.pop();

    expect(ready).toMatchObject({ status: "READY_FOR_ACCEPTANCE", actualCounts: { tickets: 6, ticketSla: 5, activities: 3, slaEvents: 7 } });
    expect(() => seeder.verifyFixtureState(missingEvent, fixture, fixture.anchor)).toThrow("READ_BACK_MISMATCH");
  });
});

describe("REP-FR-01 QA graph reset", () => {
  it("plans the complete QA graph in child-before-parent order", () => {
    const fixture = seeder.createFixtureDefinition("2026-08-02");
    const state = createMatchingState(fixture);
    state.lists.TSS_ReportSummary = [
      { Id: 50, CacheKey: "REP1:summary-one" },
      { Id: 51, CacheKey: "REP1:summary-two" },
    ];
    const plan = seeder.buildQaResetPlan(state);

    expect(plan).toMatchObject({ valid: true, errors: [], warnings: [] });
    expect(plan.operations.map((operation: { listTitle: string }) => operation.listTitle)).toEqual([
      "TSS_ReportSummary",
      "TSS_ReportSummary",
      ...Array(7).fill("TSS_TicketSLAEvents"),
      ...Array(3).fill("TSS_TicketActivities"),
      ...Array(5).fill("TSS_TicketSLA"),
      ...Array(6).fill("TSS_Tickets"),
      "TSS_Devices",
      "TSS_Vendor",
      "TSS_Projects",
      ...Array(2).fill("TSS_SLADefinitions"),
      "TSS_BusinessCalendars",
      "TSS_SupportTeams",
      "TSS_Customers",
      ...Array(2).fill("TSS_Severity"),
    ]);
    expect(seeder.buildQaResetPlan({ lists: {} })).toMatchObject({ valid: true, operations: [] });
  });

  it("blocks the entire reset when a QA master still has a non-QA reference", () => {
    const fixture = seeder.createFixtureDefinition("2026-08-02");
    const state = createMatchingState(fixture);
    const device = state.lists.TSS_Devices[0] as { Id: number };
    const stateWithReferences = {
      ...state,
      nonFixtureReferences: { [`TSS_Devices|${device.Id}`]: true },
    };

    expect(seeder.buildQaResetPlan(stateWithReferences)).toMatchObject({
      valid: false,
      errors: [expect.stringContaining("RESET_NON_QA_REFERENCE: TSS_Devices")],
      operations: [],
    });
  });

  it("does not request a digest or recycle without the dedicated reset confirmation", async () => {
    const resetPlan = seeder.buildQaResetPlan({
      lists: { TSS_Tickets: [{ Id: 42, TicketCode: "REP-FR-01-QA-NO-SLA" }] },
    });
    const client = { getRequestDigest: jest.fn(async () => "digest"), recycleItem: jest.fn(async () => undefined) };

    await expect(seeder.applyQaResetPlan(client, resetPlan, { apply: true })).resolves.toMatchObject({ applied: false });
    expect(client.getRequestDigest).not.toHaveBeenCalled();
    expect(client.recycleItem).not.toHaveBeenCalled();

    await seeder.applyQaResetPlan(client, resetPlan, { apply: true, confirmReset: "RESET_REP_FR_01_QA_AND_SUMMARY_V1" });
    expect(client.recycleItem).toHaveBeenCalledWith("TSS_Tickets", 42, "digest");
  });

  it("routes reset dry-run without running schema preflight or seed", async () => {
    const fetchImpl = jest.fn(async () => jsonResponse({ value: [] }));

    await expect(seeder.seedRepFr01AcceptanceData({ resetQa: true, fetchImpl })).resolves.toMatchObject({
      applied: false,
      resetPlan: { valid: true, operations: [] },
    });
    const requestUrls = (fetchImpl.mock.calls as unknown as Array<[string]>).map(([url]) => url);
    expect(requestUrls.some((url: string) => /\/fields|currentuser/i.test(url))).toBe(false);
  });
});

describe("REP-FR-01 operator documentation", () => {
  it("documents execution, destructive confirmation and the knowledge index", () => {
    const repReadme = fs.readFileSync(path.join(process.cwd(), ".docs", "knowledge", "sharepoint", "REP", "README.md"), "utf8");
    const rootReadme = fs.readFileSync(path.join(process.cwd(), ".docs", "knowledge", "sharepoint", "README.md"), "utf8");

    expect(repReadme).toContain("await seedRepFr01AcceptanceData();");
    expect(repReadme).toContain("await seedRepFr01AcceptanceData({ apply: true });");
    expect(repReadme).toContain("RECYCLE_REP_FR_01_QA_V1");
    expect(repReadme).toContain("await seedRepFr01AcceptanceData({ resetQa: true });");
    expect(repReadme).toContain("RESET_REP_FR_01_QA_AND_SUMMARY_V1");
    expect(repReadme).toContain("không tự seed");
    expect(rootReadme).toContain("seed-rep-fr-01-acceptance-data.js");
  });
});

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

  it("keeps the default invocation read-only after schema preflight", async () => {
    const originalFetch = global.fetch;
    const consoleLog = jest.spyOn(console, "log").mockImplementation(() => undefined);
    const ticketFields: Array<{ InternalName: string; Choices?: string[] }> = [
      "TicketCode", "Subject", "Description", "CustomerId", "ProjectId", "SeverityId", "AssignedTeamId", "CustomerCode", "ProjectCode",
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
      return jsonResponse({ value: [] });
    });
    global.fetch = fetchImpl as unknown as typeof global.fetch;

    await expect(seeder.runRepMasterSeeder()).resolves.toMatchObject({
      applied: false, dryRun: true, plannedTickets: 510, plannedTicketSla: 509,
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

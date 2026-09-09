const audit = require("../../../../.docs/knowledge/sharepoint/INT/email/audit-intake-matched-ticket-lookup.js");

export {};

const jsonResponse = (payload: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => JSON.stringify(payload),
});

const matchingField = {
  InternalName: "MatchedTicketId",
  TypeAsString: "Lookup",
  Required: false,
  Indexed: true,
  EnforceUniqueValues: false,
  LookupList: "{1ea8a900-5ca7-4dd1-b250-28a1c0ff8c43}",
  LookupField: "TicketCode",
};

describe("Intake MatchedTicketId lookup audit", () => {
  it("declares the exact lookup required by the Intake query", () => {
    expect(audit.EXPECTED_FIELD).toEqual({
      internalName: "MatchedTicketId",
      typeAsString: "Lookup",
      lookupListTitle: "TSS_Tickets",
      lookupField: "TicketCode",
    });
  });

  it("reports a missing field without issuing the lookup query", async () => {
    const client = {
      readList: jest.fn(async (title: string) => ({ Id: title === "TSS_Tickets" ? "tickets-id" : "intake-id", Title: title, BaseTemplate: 100 })),
      readMatchedTicketField: jest.fn(async () => undefined),
      probeLookupQuery: jest.fn(),
    };
    await expect(audit.auditIntakeMatchedTicketLookup({ client })).resolves.toMatchObject({
      results: [{ status: "missing_field", checks: { fieldExists: false }, probe: { attempted: false } }],
    });
    expect(client.probeLookupQuery).not.toHaveBeenCalled();
  });

  it("reports incorrect lookup target without issuing the lookup query", async () => {
    const client = {
      readList: jest.fn(async (title: string) => ({ Id: title === "TSS_Tickets" ? "tickets-id" : "intake-id", Title: title, BaseTemplate: 100 })),
      readMatchedTicketField: jest.fn(async () => ({ ...matchingField, LookupList: "other-list" })),
      probeLookupQuery: jest.fn(),
    };
    const result = await audit.auditIntakeMatchedTicketLookup({ client });
    expect(result.results[0]).toMatchObject({ status: "incompatible_field", checks: { fieldTypeMatches: true, lookupListMatches: false } });
    expect(client.probeLookupQuery).not.toHaveBeenCalled();
  });

  it("probes the same expanded lookup query used by the application when schema matches", async () => {
    const fetchImpl = jest.fn(async (url: string) => {
      if (url.includes("getbytitle('TSS_IntakeRequests')?$select")) return jsonResponse({ Id: "intake-id", Title: "TSS_IntakeRequests", BaseTemplate: 100 });
      if (url.includes("getbytitle('TSS_Tickets')?$select")) return jsonResponse({ Id: "1ea8a900-5ca7-4dd1-b250-28a1c0ff8c43", Title: "TSS_Tickets", BaseTemplate: 100 });
      if (url.includes("/fields?")) return jsonResponse({ value: [matchingField] });
      return jsonResponse({ value: [{ Id: 1, MatchedTicketId: { Id: 7 } }] });
    });
    const result = await audit.auditIntakeMatchedTicketLookup({
      siteUrl: "https://ctinhn.sharepoint.com/sites/TestSite",
      fetchImpl,
    });
    expect(result.results[0]).toMatchObject({ status: "ready", probe: { attempted: true, succeeded: true, itemCount: 1 } });
    expect(fetchImpl.mock.calls.map(([url]: [string]) => url)).toEqual(expect.arrayContaining([
      expect.stringContaining("$select=Id,MatchedTicketId/Id&$expand=MatchedTicketId&$top=1"),
    ]));
  });

  it("keeps the other site result when one site cannot be reached", async () => {
    const output = await audit.auditIntakeMatchedTicketLookup({
      siteUrls: ["https://ctinhn.sharepoint.com/sites/TestSite", "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat"],
      fetchImpl: async (url: string) => url.includes("TestSite")
        ? jsonResponse({ error: { code: "accessDenied" } }, 403)
        : jsonResponse({ Id: "intake-id", Title: "TSS_IntakeRequests", BaseTemplate: 100 }),
    });
    expect(output.results).toHaveLength(2);
    expect(output.results[0]).toMatchObject({ status: "audit_failed", error: { status: 403, code: "accessDenied" } });
  });
});

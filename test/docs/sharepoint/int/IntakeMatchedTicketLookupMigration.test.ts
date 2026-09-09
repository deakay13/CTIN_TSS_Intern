const migration = require("../../../../.docs/knowledge/sharepoint/INT/email/migrate-intake-matched-ticket-lookup.js");

export {};

const ticketsId = "1ea8a900-5ca7-4dd1-b250-28a1c0ff8c43";
const schemaWithoutField = () => ({
  intakeList: { id: "intake-id", title: "TSS_IntakeRequests", baseTemplate: 100 },
  ticketsList: { id: ticketsId, title: "TSS_Tickets", baseTemplate: 100 },
  field: undefined,
});
const matchingSchema = () => ({
  ...schemaWithoutField(),
  field: {
    internalName: "MatchedTicketId",
    typeAsString: "Lookup",
    required: false,
    indexed: true,
    enforceUniqueValues: false,
    lookupListId: ticketsId,
    lookupField: "TicketCode",
  },
});
const jsonResponse = (payload: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => JSON.stringify(payload),
});

describe("Intake MatchedTicketId lookup migration", () => {
  it("pins the lookup contract used by the application query", () => {
    expect(migration.MATCHED_TICKET_FIELD).toEqual({
      internalName: "MatchedTicketId",
      typeAsString: "Lookup",
      required: false,
      indexed: true,
      enforceUniqueValues: false,
      lookupListTitle: "TSS_Tickets",
      lookupField: "TicketCode",
    });
    expect(migration.fieldSchemaXml(ticketsId)).toContain(`List="{${ticketsId}}"`);
    expect(migration.fieldSchemaXml(ticketsId)).toContain('ShowField="TicketCode"');
  });

  it("plans one additive field when it is missing", () => {
    expect(migration.buildMigrationPlan(schemaWithoutField())).toEqual({ createField: true, conflicts: [] });
    expect(migration.buildMigrationPlan(matchingSchema())).toEqual({ createField: false, conflicts: [] });
  });

  it("fails closed for missing lists and incompatible lookup metadata", () => {
    expect(migration.buildMigrationPlan({ ...schemaWithoutField(), intakeList: undefined }).conflicts)
      .toEqual([expect.objectContaining({ listTitle: "TSS_IntakeRequests", reason: "MISSING_LIST" })]);
    expect(migration.buildMigrationPlan({
      ...matchingSchema(),
      field: { ...matchingSchema().field, lookupListId: "wrong", indexed: false },
    }).conflicts).toEqual(expect.arrayContaining([
      expect.objectContaining({ property: "indexed", expected: true, actual: false }),
      expect.objectContaining({ property: "lookupListId", expected: ticketsId, actual: "wrong" }),
    ]));
  });

  it("reads a missing field through the filtered collection", async () => {
    const fetchImpl = jest.fn(async (url: string) => {
      if (url.includes("getbytitle('TSS_IntakeRequests')?$select")) {
        return jsonResponse({ Id: "intake-id", Title: "TSS_IntakeRequests", BaseTemplate: 100 });
      }
      if (url.includes("getbytitle('TSS_Tickets')?$select")) {
        return jsonResponse({ Id: ticketsId, Title: "TSS_Tickets", BaseTemplate: 100 });
      }
      return jsonResponse({ value: [] });
    });
    const client = migration.createSharePointClient({
      siteUrl: "https://ctinhn.sharepoint.com/sites/TestSite",
      fetchImpl,
    });
    await expect(client.readSchema()).resolves.toEqual(schemaWithoutField());
    const urls = fetchImpl.mock.calls.map(([url]: [string]) => url);
    expect(urls).toEqual(expect.arrayContaining([expect.stringContaining("$filter=InternalName eq 'MatchedTicketId'")]));
    expect(urls.every((url: string) => !url.includes("getbyinternalnameortitle"))).toBe(true);
  });

  it("is dry-run by default and requires the exact confirmation to apply", async () => {
    const client = {
      readSchema: jest.fn(async () => schemaWithoutField()),
      createField: jest.fn(),
      probeLookupQuery: jest.fn(),
    };
    await expect(migration.migrateIntakeMatchedTicketLookup({ client })).resolves.toMatchObject({
      applied: false,
      results: [{ plan: { createField: true } }],
    });
    expect(client.createField).not.toHaveBeenCalled();
    await expect(migration.migrateIntakeMatchedTicketLookup({ apply: true, confirm: "WRONG", client }))
      .rejects.toThrow("INTAKE_MATCHED_TICKET_LOOKUP_SCHEMA_CONFIRMATION_REQUIRED");
  });

  it("creates, verifies, and probes the application lookup query", async () => {
    let schema = schemaWithoutField();
    const client = {
      readSchema: jest.fn(async () => schema),
      createField: jest.fn(async (lookupListId: string) => {
        expect(lookupListId).toBe(ticketsId);
        schema = matchingSchema();
      }),
      probeLookupQuery: jest.fn(async () => ({ succeeded: true, itemCount: 1 })),
    };
    await expect(migration.migrateIntakeMatchedTicketLookup({
      apply: true,
      confirm: migration.APPLY_CONFIRMATION,
      client,
    })).resolves.toMatchObject({
      applied: true,
      results: [{
        plan: { createField: true, conflicts: [] },
        verificationPlan: { createField: false, conflicts: [] },
        probe: { succeeded: true, itemCount: 1 },
      }],
    });
    expect(client.createField).toHaveBeenCalledTimes(1);
    expect(client.probeLookupQuery).toHaveBeenCalledTimes(1);
  });

  it("processes requested sites sequentially", async () => {
    const seen: string[] = [];
    const result = await migration.migrateIntakeMatchedTicketLookup({
      siteUrls: [
        "https://ctinhn.sharepoint.com/sites/TestSite",
        "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat",
      ],
      clientFactory: (siteUrl: string) => {
        seen.push(siteUrl);
        return { readSchema: async () => matchingSchema(), createField: jest.fn(), probeLookupQuery: jest.fn() };
      },
    });
    expect(seen).toEqual([
      "https://ctinhn.sharepoint.com/sites/TestSite",
      "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat",
    ]);
    expect(result.results).toHaveLength(2);
  });
});

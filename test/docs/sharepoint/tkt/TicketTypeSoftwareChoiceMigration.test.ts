const migration = require("../../../../.docs/knowledge/sharepoint/TKT/ticket-type/migrate-tkt-ticket-type-software-choice.js");
import ReportFilterOptionMapper from "../../../../src/features/reporting/repositories/reportFilterOptionMapper";

export {};

const [SUPPORT_SITE, TEST_SITE] = migration.SITE_URLS;

const existingChoices = () => ["Incident", "Service Request"];
const compliantChoices = () => ["Incident", "Service Request", "Software"];

function makeClient(initialChoices: string[]) {
  let choices = [...initialChoices];
  let revision = 1;
  const getEtag = () => `\"${revision}\"`;
  return {
    readState: jest.fn(async () => ({
      listExists: true,
      fieldExists: true,
      fieldType: "Choice",
      choices: [...choices],
      etag: getEtag(),
    })),
    updateChoices: jest.fn(async (nextChoices: string[], expectedEtag: string) => {
      if (expectedEtag !== "*" && expectedEtag !== undefined && expectedEtag !== getEtag()) {
        const error = new Error("TicketType metadata changed after preflight.");
        (error as Error & { status?: number }).status = 412;
        throw error;
      }
      choices = [...nextChoices];
      revision += 1;
    }),
    appendChoice: (choice: string) => {
      choices.push(choice);
      revision += 1;
    },
    getChoices: () => [...choices],
  };
}

function makeResponse(payload: unknown, etag?: string) {
  return {
    ok: true,
    status: 200,
    text: async () => JSON.stringify(payload),
    headers: { get: (name: string) => name === "ETag" ? etag || null : null },
  };
}

describe("TKT TicketType Software Choice migration", () => {
  test("pins the two required existing choices, one additive choice, and both supported sites", () => {
    expect(migration.MIGRATION_ID).toBe("20260910-tkt-ticket-type-software-choice-v1");
    expect(migration.APPLY_CONFIRMATION).toBe("APPLY_20260910_TKT_TICKET_TYPE_SOFTWARE_BOTH_SITES");
    expect(migration.SITE_URLS).toEqual([
      "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat",
      "https://ctinhn.sharepoint.com/sites/TestSite",
    ]);
    expect(migration.TICKET_LIST_TITLE).toBe("TSS_Tickets");
    expect(migration.TICKET_TYPE_FIELD_NAME).toBe("TicketType");
    expect(migration.REQUIRED_EXISTING_CHOICES).toEqual(["Incident", "Service Request"]);
    expect(migration.ADDITIVE_CHOICES).toEqual(["Software"]);
    expect(migration.SUPPORTED_TICKET_TYPE_CHOICES).toEqual(["Incident", "Service Request", "Software"]);
  });

  test("stops before planning when an unsupported choice is present", () => {
    const plan = migration.buildSitePlan(SUPPORT_SITE, {
      listExists: true,
      fieldExists: true,
      fieldType: "Choice",
      choices: [...existingChoices(), "Legacy Choice"],
    });

    expect(plan.operations).toEqual([]);
    expect(plan).toMatchObject({ conflicts: [expect.objectContaining({
      reason: "unsupported-choice",
      unsupportedChoices: ["Legacy Choice"],
    })] });
    expect(plan.alreadyCompliant).toBe(false);
  });

  test.each([
    [{ listExists: false }, "missing-list"],
    [{ listExists: true, fieldExists: false }, "missing-field"],
    [{ listExists: true, fieldExists: true, fieldType: "Text", choices: [] }, "incompatible-field-type"],
    [{ listExists: true, fieldExists: true, fieldType: "Choice", choices: ["Incident"] }, "missing-existing-contract-choice"],
    [{ listExists: true, fieldExists: true, fieldType: "Choice", choices: ["Incident", "Service Request", " "] }, "malformed-choice-metadata"],
    [{ listExists: true, fieldExists: true, fieldType: "Choice", choices: ["Incident", "Service Request", 1] }, "malformed-choice-metadata"],
    [{ listExists: true, fieldExists: true, fieldType: "Choice", choices: ["Incident", "Service Request", "Incident"] }, "malformed-choice-metadata"],
    [{ listExists: true, fieldExists: true, fieldType: "Choice", choices: { results: "not-an-array" } }, "malformed-choice-metadata"],
    [{ listExists: true, fieldExists: true, fieldType: "Choice", choices: ["Incident", "Service Request", "Problem"] }, "unsupported-choice"],
  ])("fails closed for incompatible source metadata %#", (state, reason) => {
    expect(migration.buildSitePlan(SUPPORT_SITE, state).conflicts)
      .toContainEqual(expect.objectContaining({ reason }));
  });

  test("accepts the migration plan output in the reporting mapper", () => {
    const plan = migration.buildSitePlan(SUPPORT_SITE, {
      listExists: true,
      fieldExists: true,
      fieldType: "Choice",
      choices: existingChoices(),
    });
    const nextChoices = plan.operations[0].nextChoices;

    expect(new ReportFilterOptionMapper().mapTicketTypes(nextChoices)).toEqual({
      ticketTypes: [
        { key: "Incident", label: "Sự cố" },
        { key: "Service Request", label: "Dịch vụ" },
        { key: "Software", label: "Phần mềm" },
      ],
    });
  });

  test("is a no-op when Software is already configured", () => {
    expect(migration.buildSitePlan(SUPPORT_SITE, {
      listExists: true,
      fieldExists: true,
      fieldType: "Choice",
      choices: compliantChoices(),
    })).toMatchObject({ operations: [], conflicts: [], alreadyCompliant: true });
  });

  test("dry-run reads both sites without writing", async () => {
    const clients = {
      [SUPPORT_SITE]: makeClient(existingChoices()),
      [TEST_SITE]: makeClient(existingChoices()),
    };

    const report = await migration.migrateTktTicketTypeSoftwareBothSites({ clients });

    expect(report).toMatchObject({ dryRun: true, applied: false, complete: false });
    expect(clients[SUPPORT_SITE].updateChoices).not.toHaveBeenCalled();
    expect(clients[TEST_SITE].updateChoices).not.toHaveBeenCalled();
  });

  test("requires exact confirmation and preflights both sites before writing either", async () => {
    const clients = {
      [SUPPORT_SITE]: makeClient(existingChoices()),
      [TEST_SITE]: { readState: jest.fn(async () => ({ listExists: false })), updateChoices: jest.fn() },
    };

    await expect(migration.migrateTktTicketTypeSoftwareBothSites({
      apply: true,
      confirm: "WRONG",
      clients,
    })).rejects.toThrow("TKT_TICKET_TYPE_SOFTWARE_CONFIRMATION_REQUIRED");
    expect(clients[SUPPORT_SITE].updateChoices).not.toHaveBeenCalled();

    await expect(migration.migrateTktTicketTypeSoftwareBothSites({
      apply: true,
      confirm: migration.APPLY_CONFIRMATION,
      clients,
    })).rejects.toThrow("TKT_TICKET_TYPE_SOFTWARE_SCHEMA_CONFLICT");
    expect(clients[SUPPORT_SITE].updateChoices).not.toHaveBeenCalled();
    expect(clients[TEST_SITE].updateChoices).not.toHaveBeenCalled();
  });

  test("stops and preserves concurrent metadata changes before the write", async () => {
    const supportClient = makeClient(existingChoices());
    const testClient = makeClient(existingChoices());
    const readTestState = testClient.readState.getMockImplementation()!;
    testClient.readState.mockImplementation(async () => {
      supportClient.appendChoice("Concurrent Admin Choice");
      return readTestState();
    });
    const clients = {
      [SUPPORT_SITE]: supportClient,
      [TEST_SITE]: testClient,
    };

    await expect(migration.migrateTktTicketTypeSoftwareBothSites({
      apply: true,
      confirm: migration.APPLY_CONFIRMATION,
      clients,
    })).rejects.toThrow("TKT_TICKET_TYPE_SOFTWARE_FIELD_CHANGED_AFTER_PREFLIGHT");

    expect(supportClient.updateChoices).not.toHaveBeenCalled();
    expect(supportClient.getChoices()).toEqual([...existingChoices(), "Concurrent Admin Choice"]);
    expect(testClient.updateChoices).not.toHaveBeenCalled();
  });

  test("writes TicketType only with the ETag read during preflight", async () => {
    const fetchImpl = jest.fn()
      .mockResolvedValueOnce(makeResponse({ Id: "ticket-list-id" }))
      .mockResolvedValueOnce(makeResponse({
        InternalName: "TicketType",
        TypeAsString: "Choice",
        Choices: existingChoices(),
      }, "\"12\""))
      .mockResolvedValueOnce(makeResponse({ FormDigestValue: "digest" }))
      .mockResolvedValueOnce(makeResponse(null));
    const client = migration.createSharePointClient(SUPPORT_SITE, { fetchImpl });

    const state = await client.readState();
    await client.updateChoices(compliantChoices(), state.etag);

    expect(fetchImpl.mock.calls[3][1].headers["IF-MATCH"]).toBe("\"12\"");
    expect(JSON.parse(fetchImpl.mock.calls[3][1].body)).toEqual({ Choices: compliantChoices() });
  });

  test("uses the verbose field metadata ETag when the browser cannot expose the response header", async () => {
    const fetchImpl = jest.fn()
      .mockResolvedValueOnce(makeResponse({ Id: "ticket-list-id" }))
      .mockResolvedValueOnce(makeResponse({
        d: {
          __metadata: { etag: "\"15\"" },
          InternalName: "TicketType",
          TypeAsString: "Choice",
          Choices: { results: existingChoices() },
        },
      }))
      .mockResolvedValueOnce(makeResponse({ FormDigestValue: "digest" }))
      .mockResolvedValueOnce(makeResponse(null));
    const client = migration.createSharePointClient(SUPPORT_SITE, { fetchImpl });

    const state = await client.readState();
    await client.updateChoices(compliantChoices(), state.etag);

    expect(state.etag).toBe("\"15\"");
    expect(fetchImpl.mock.calls[3][1].headers["IF-MATCH"]).toBe("\"15\"");
  });

  test("uses wildcard IF-MATCH after a matching fresh read when the field has no ETag", async () => {
    const supportClient = makeClient(existingChoices());
    supportClient.readState.mockImplementation(async () => ({
      listExists: true,
      fieldExists: true,
      fieldType: "Choice",
      choices: supportClient.getChoices(),
    }));
    const testClient = makeClient(existingChoices());

    const report = await migration.migrateTktTicketTypeSoftwareBothSites({
      apply: true,
      confirm: migration.APPLY_CONFIRMATION,
      clients: { [SUPPORT_SITE]: supportClient, [TEST_SITE]: testClient },
    });

    expect(supportClient.updateChoices).toHaveBeenCalledWith(compliantChoices(), undefined);
    expect(report.sites[0].concurrencyGuard).toBe("wildcard-after-reread");
  });

  test("sends wildcard IF-MATCH when the field response has no ETag", async () => {
    const fetchImpl = jest.fn()
      .mockResolvedValueOnce(makeResponse({ Id: "ticket-list-id" }))
      .mockResolvedValueOnce(makeResponse({
        d: {
          InternalName: "TicketType",
          TypeAsString: "Choice",
          Choices: { results: existingChoices() },
        },
      }))
      .mockResolvedValueOnce(makeResponse({ FormDigestValue: "digest" }))
      .mockResolvedValueOnce(makeResponse(null));
    const client = migration.createSharePointClient(SUPPORT_SITE, { fetchImpl });

    const state = await client.readState();
    await client.updateChoices(compliantChoices(), state.etag);

    expect(fetchImpl.mock.calls[3][1].headers["IF-MATCH"]).toBe("*");
  });

  test("applies Software on both sites, preserves choices, verifies, and is idempotent", async () => {
    const clients = {
      [SUPPORT_SITE]: makeClient(existingChoices()),
      [TEST_SITE]: makeClient(existingChoices()),
    };

    const first = await migration.migrateTktTicketTypeSoftwareBothSites({
      apply: true,
      confirm: migration.APPLY_CONFIRMATION,
      clients,
    });

    expect(first).toMatchObject({ applied: true, complete: true });
    expect(clients[SUPPORT_SITE].updateChoices).toHaveBeenCalledWith([
      "Incident", "Service Request", "Software",
    ], "\"1\"");
    expect(clients[TEST_SITE].updateChoices).toHaveBeenCalledWith(compliantChoices(), "\"1\"");
    first.sites.forEach((site: any) => {
      expect(site.verificationPlan).toMatchObject({ operations: [], conflicts: [], alreadyCompliant: true });
    });

    clients[SUPPORT_SITE].updateChoices.mockClear();
    clients[TEST_SITE].updateChoices.mockClear();
    const second = await migration.migrateTktTicketTypeSoftwareBothSites({
      apply: true,
      confirm: migration.APPLY_CONFIRMATION,
      clients,
    });
    expect(second).toMatchObject({ applied: false, alreadyCompliant: true, complete: true });
    expect(clients[SUPPORT_SITE].updateChoices).not.toHaveBeenCalled();
    expect(clients[TEST_SITE].updateChoices).not.toHaveBeenCalled();
  });
});

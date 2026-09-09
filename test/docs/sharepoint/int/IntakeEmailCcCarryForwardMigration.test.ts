const migration = require("../../../../.docs/knowledge/sharepoint/INT/email/migrate-int-email-cc-carry-forward.js");

export {};

const schemaWithoutCc = () => ({
  list: {
    title: "TSS_IntakeRequests",
    baseTemplate: 100,
    field: undefined,
  },
});

const matchingSchema = () => ({
  list: {
    title: "TSS_IntakeRequests",
    baseTemplate: 100,
    field: {
      internalName: "CcRecipientsJson",
      typeAsString: "Note",
      required: false,
      indexed: false,
      richText: false,
    },
  },
});

const jsonResponse = (payload: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  text: async () => JSON.stringify(payload),
});

describe("INT-EMAIL CC carry-forward schema migration", () => {
  it("pins a single additive CcRecipientsJson field", () => {
    expect(migration.MIGRATION_ID).toBe("20260908-int-email-cc-carry-forward-v1");
    expect(migration.CC_FIELD).toEqual({
      internalName: "CcRecipientsJson",
      typeAsString: "Note",
      required: false,
      indexed: false,
      richText: false,
    });
  });

  it("plans only CcRecipientsJson when the field is absent", () => {
    expect(migration.buildMigrationPlan(schemaWithoutCc())).toEqual({
      createField: true,
      conflicts: [],
    });
  });

  it("does not create a field when the existing contract matches", () => {
    expect(migration.buildMigrationPlan(matchingSchema())).toEqual({
      createField: false,
      conflicts: [],
    });
  });

  it("treats an empty filtered field collection as a missing field", async () => {
    const fetchImpl = jest.fn(async (url: string) => {
      if (url.includes("/fields?")) return jsonResponse({ value: [] });
      return jsonResponse({ Title: "TSS_IntakeRequests", BaseTemplate: 100 });
    });
    const client = migration.createSharePointClient({
      siteUrl: "https://ctinhn.sharepoint.com/sites/TestSite",
      fetchImpl,
    });

    await expect(client.readSchema()).resolves.toEqual(schemaWithoutCc());
    expect(fetchImpl).toHaveBeenCalledWith(
      expect.stringContaining("/fields?$select="),
      expect.anything(),
    );
    expect(fetchImpl.mock.calls[1][0]).toContain("$filter=InternalName eq 'CcRecipientsJson'");
    expect(fetchImpl.mock.calls[1][0]).not.toContain("getbyinternalnameortitle");
  });

  it("fails closed for a missing list or incompatible existing field", () => {
    expect(migration.buildMigrationPlan({ list: undefined }).conflicts).toEqual([
      expect.objectContaining({ reason: "MISSING_LIST" }),
    ]);
    expect(migration.buildMigrationPlan({
      list: {
        ...matchingSchema().list,
        field: { ...matchingSchema().list.field, typeAsString: "Text" },
      },
    }).conflicts).toEqual([
      expect.objectContaining({ property: "type", expected: "Note", actual: "Text" }),
    ]);
  });

  it("is read-only by default and requires an explicit confirmation to apply", async () => {
    const client = {
      readSchema: jest.fn(async () => schemaWithoutCc()),
      createField: jest.fn(),
    };

    const dryRun = await migration.migrateIntakeEmailCcCarryForward({ client });
    expect(dryRun).toMatchObject({
      applied: false,
      results: [{ plan: { createField: true } }],
    });
    expect(client.createField).not.toHaveBeenCalled();

    await expect(migration.migrateIntakeEmailCcCarryForward({
      apply: true,
      confirm: "WRONG",
      client,
    })).rejects.toThrow("INT_EMAIL_CC_CARRY_FORWARD_SCHEMA_CONFIRMATION_REQUIRED");
    expect(client.createField).not.toHaveBeenCalled();
  });

  it("creates and verifies only the CC field after an explicit apply", async () => {
    let schema = schemaWithoutCc();
    const client = {
      readSchema: jest.fn(async () => schema),
      createField: jest.fn(async () => { schema = matchingSchema(); }),
    };

    await expect(migration.migrateIntakeEmailCcCarryForward({
      apply: true,
      confirm: migration.APPLY_CONFIRMATION,
      client,
    })).resolves.toMatchObject({
      applied: true,
      results: [{
        plan: { createField: true, conflicts: [] },
        verificationPlan: { createField: false, conflicts: [] },
      }],
    });
    expect(client.createField).toHaveBeenCalledTimes(1);
  });

  it("runs each requested site sequentially and preserves individual plans", async () => {
    const seenSites: string[] = [];
    const result = await migration.migrateIntakeEmailCcCarryForward({
      siteUrls: [
        "https://ctinhn.sharepoint.com/sites/TestSite",
        "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat",
      ],
      clientFactory: (siteUrl: string) => {
        seenSites.push(siteUrl);
        return { readSchema: async () => matchingSchema(), createField: jest.fn() };
      },
    });

    expect(seenSites).toEqual([
      "https://ctinhn.sharepoint.com/sites/TestSite",
      "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat",
    ]);
    expect(result.results).toHaveLength(2);
    expect(result.results.every((item: any) => item.plan.createField === false)).toBe(true);
  });
});

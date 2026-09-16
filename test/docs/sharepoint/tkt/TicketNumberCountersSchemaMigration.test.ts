const migration = require("../../../../.docs/knowledge/sharepoint/TKT/ticket-numbering/migrate-tss-ticket-number-counters-schema.js");

export {};

type SchemaField = {
  internalName: string;
  typeAsString: string;
  required: boolean;
  indexed: boolean;
  unique: boolean;
};

type SchemaList = {
  title: string;
  baseTemplate: number;
  itemCount: number;
  enableVersioning: boolean;
  enableAttachments: boolean;
  fields: SchemaField[];
};

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

const toSchemaField = (contractField: any): SchemaField => ({
  internalName: contractField.internalName,
  typeAsString: contractField.typeAsString,
  required: contractField.required,
  indexed: contractField.indexed,
  unique: contractField.unique,
});

const createMatchingSchema = (): { list: SchemaList } => ({
  list: {
    title: migration.LIST_TITLE,
    baseTemplate: 100,
    itemCount: 0,
    enableVersioning: false,
    enableAttachments: false,
    fields: migration.CONTRACT_FIELDS.map(toSchemaField),
  },
});

const okJson = (body: unknown) => ({
  ok: true,
  status: 200,
  headers: { get: (_name: string): string | null => null },
  text: async () => JSON.stringify(body),
});

describe("TSS_TicketNumberCounters SharePoint schema migration contract", () => {
  test("pins the approved migration scope", () => {
    expect(migration.MIGRATION_ID).toBe("20260915-tss-ticket-number-counters-v1");
    expect(migration.APPLY_CONFIRMATION).toBe("APPLY_20260915_TSS_TICKET_NUMBER_COUNTERS_V1");
    expect(migration.LIST_TITLE).toBe("TSS_TicketNumberCounters");
  });

  test("pins every field in the contract", () => {
    expect(migration.CONTRACT_FIELDS.map((field: any) => field.internalName)).toEqual(["Title", "LastSequence"]);
  });

  test("pins the Title uniqueness constraint and the LastSequence type", () => {
    expect(migration.CONTRACT_FIELDS.find((field: any) => field.internalName === "Title"))
      .toMatchObject({ unique: true, indexed: true, required: true, typeAsString: "Text" });
    expect(migration.CONTRACT_FIELDS.find((field: any) => field.internalName === "LastSequence"))
      .toMatchObject({ typeAsString: "Number", required: true });
  });

  test("is a no-op for a matching schema", () => {
    const plan = migration.buildMigrationPlan(createMatchingSchema());
    expect(migration.isPlanEmpty(plan)).toBe(true);
    expect(plan.conflicts).toEqual([]);
  });

  test("plans full creation when the list does not exist yet", () => {
    const plan = migration.buildMigrationPlan({ list: null });
    expect(plan.listToCreate).toMatchObject({ title: "TSS_TicketNumberCounters" });
    expect(plan.fieldsToCreate.map((step: any) => step.field.internalName)).toEqual(["LastSequence"]);
    expect(plan.fieldsToUpdate).toContainEqual(
      expect.objectContaining({ fieldName: "Title", updates: { Indexed: true, EnforceUniqueValues: true } }),
    );
    expect(migration.isPlanEmpty(plan)).toBe(false);
  });

  test("reports a field type mismatch as a conflict instead of silently recreating it", () => {
    const schema = createMatchingSchema();
    schema.list.fields.find((field) => field.internalName === "LastSequence")!.typeAsString = "Text";
    const plan = migration.buildMigrationPlan(schema);
    expect(plan.conflicts).toContainEqual(expect.objectContaining({ fieldName: "LastSequence", property: "typeAsString" }));
  });

  test("allows tightening a constraint on an empty list but stops on a populated one", () => {
    const empty = createMatchingSchema();
    empty.list.fields.find((field) => field.internalName === "LastSequence")!.required = false;
    const emptyPlan = migration.buildMigrationPlan(empty);
    expect(emptyPlan.fieldsToUpdate).toContainEqual(expect.objectContaining({ fieldName: "LastSequence", updates: { Required: true } }));
    expect(emptyPlan.conflicts).toEqual([]);

    const populated = createMatchingSchema();
    populated.list.itemCount = 5;
    populated.list.fields.find((field) => field.internalName === "LastSequence")!.required = false;
    const populatedPlan = migration.buildMigrationPlan(populated);
    expect(populatedPlan.conflicts).toContainEqual(expect.objectContaining({ fieldName: "LastSequence", property: "required", reason: "non-additive-or-populated-list" }));
  });
});

describe("TSS_TicketNumberCounters SharePoint schema migration execution", () => {
  test("dry-run performs GET requests only", async () => {
    const fetchImpl = jest.fn(async () => okJson({ value: [] }));
    const result = await migration.migrateTssTicketNumberCountersSchema({ fetchImpl, origin: "https://ctinhn.sharepoint.com" });

    expect(result).toMatchObject({ migrationId: migration.MIGRATION_ID, applied: false, alreadyCompliant: false });
    expect((fetchImpl.mock.calls as unknown as Array<[string, RequestInit]>).every(([, init]) => !init || init.method === "GET")).toBe(true);
  });

  test("stops before requesting a digest or writing when the tenant origin does not match", async () => {
    const fetchImpl = jest.fn(async () => okJson({ value: [] }));
    const result = await migration.migrateTssTicketNumberCountersSchema({ fetchImpl, origin: "https://example.com", openImpl: jest.fn() });

    expect(result).toMatchObject({ applied: false, stopped: true, reason: "wrong-origin" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  test("defaults to the production site when no siteUrl is given", async () => {
    const fetchImpl = jest.fn(async () => okJson({ value: [] }));
    const result = await migration.migrateTssTicketNumberCountersSchema({ fetchImpl, origin: "https://ctinhn.sharepoint.com" });

    expect(result.siteUrl).toBe(migration.PRODUCTION_SITE_URL);
    expect((fetchImpl.mock.calls as unknown as Array<[string]>).every(([url]) => url.startsWith(migration.PRODUCTION_SITE_URL))).toBe(true);
  });

  describe("auto-detecting the current site when siteUrl is omitted", () => {
    afterEach(() => {
      delete (globalThis as any)._spPageContextInfo;
      delete (globalThis as any).location;
    });

    test("prefers _spPageContextInfo.webAbsoluteUrl when the console is running on a SharePoint page", () => {
      (globalThis as any)._spPageContextInfo = { webAbsoluteUrl: "https://ctinhn.sharepoint.com/sites/TestSite/" };
      expect(migration.detectCurrentSiteUrl()).toBe("https://ctinhn.sharepoint.com/sites/TestSite");
    });

    test("falls back to parsing /sites/<name> out of location.pathname", () => {
      (globalThis as any).location = {
        origin: "https://ctinhn.sharepoint.com",
        pathname: "/sites/TestSite/_layouts/15/workbench.aspx",
      };
      expect(migration.detectCurrentSiteUrl()).toBe("https://ctinhn.sharepoint.com/sites/TestSite");
    });

    test("returns null when neither signal is available, leaving the caller to fall back to DEFAULT_SITE_URL", () => {
      expect(migration.detectCurrentSiteUrl()).toBeNull();
    });

    test("migrateTssTicketNumberCountersSchema targets the current site instead of production when siteUrl is omitted", async () => {
      (globalThis as any)._spPageContextInfo = { webAbsoluteUrl: "https://ctinhn.sharepoint.com/sites/TestSite" };
      const fetchImpl = jest.fn(async () => okJson({ value: [] }));
      const result = await migration.migrateTssTicketNumberCountersSchema({ fetchImpl, origin: "https://ctinhn.sharepoint.com" });

      expect(result.siteUrl).toBe("https://ctinhn.sharepoint.com/sites/TestSite");
      expect((fetchImpl.mock.calls as unknown as Array<[string]>).every(([url]) => url.startsWith("https://ctinhn.sharepoint.com/sites/TestSite"))).toBe(true);
    });

    test("an explicit siteUrl still wins over auto-detection", async () => {
      (globalThis as any)._spPageContextInfo = { webAbsoluteUrl: "https://ctinhn.sharepoint.com/sites/TestSite" };
      const fetchImpl = jest.fn(async () => okJson({ value: [] }));
      const result = await migration.migrateTssTicketNumberCountersSchema({
        fetchImpl, origin: "https://ctinhn.sharepoint.com", siteUrl: migration.PRODUCTION_SITE_URL,
      });

      expect(result.siteUrl).toBe(migration.PRODUCTION_SITE_URL);
    });
  });

  test("targets TestSite instead of production when siteUrl is passed", async () => {
    const fetchImpl = jest.fn(async () => okJson({ value: [] }));
    const result = await migration.migrateTssTicketNumberCountersSchema({
      fetchImpl, origin: "https://ctinhn.sharepoint.com", siteUrl: migration.TESTSITE_SITE_URL,
    });

    expect(result.siteUrl).toBe(migration.TESTSITE_SITE_URL);
    expect(fetchImpl).toHaveBeenCalled();
    expect((fetchImpl.mock.calls as unknown as Array<[string]>).every(([url]) => url.startsWith(migration.TESTSITE_SITE_URL))).toBe(true);
    expect((fetchImpl.mock.calls as unknown as Array<[string]>).some(([url]) => url.includes(migration.PRODUCTION_SITE_URL))).toBe(false);
  });

  test("requires the exact confirmation string before any write", async () => {
    const fetchImpl = jest.fn(async () => okJson({ value: [] }));
    await expect(migration.migrateTssTicketNumberCountersSchema({
      apply: true, confirm: "WRONG", fetchImpl, origin: "https://ctinhn.sharepoint.com",
    })).rejects.toThrow("TSS_TICKET_NUMBER_COUNTERS_SCHEMA_CONFIRMATION_REQUIRED");
    expect((fetchImpl.mock.calls as unknown as Array<[string, RequestInit]>).some(([, init]) => init?.method === "POST")).toBe(false);
  });

  test("creates the list, its fields and the Title constraints, then verifies clean", async () => {
    const schema: { list: SchemaList | null } = { list: null };
    const calls: string[] = [];
    const client = {
      readSchema: jest.fn(async () => clone(schema)),
      createList: jest.fn(async () => {
        calls.push("list");
        schema.list = {
          title: migration.LIST_TITLE, baseTemplate: 100, itemCount: 0,
          enableVersioning: false, enableAttachments: false,
          fields: [{ internalName: "Title", typeAsString: "Text", required: false, indexed: false, unique: false }],
        };
      }),
      createField: jest.fn(async (field: any) => {
        calls.push(`field:${field.internalName}`);
        schema.list!.fields.push(toSchemaField(field));
      }),
      updateField: jest.fn(async (fieldName: string, updates: Record<string, unknown>) => {
        calls.push(`update:${fieldName}`);
        const target = schema.list!.fields.find((item) => item.internalName === fieldName)!;
        if (updates.Required !== undefined) target.required = Boolean(updates.Required);
        if (updates.Indexed !== undefined) target.indexed = Boolean(updates.Indexed);
        if (updates.EnforceUniqueValues !== undefined) target.unique = Boolean(updates.EnforceUniqueValues);
      }),
    };

    const result = await migration.applySchemaChanges(client, { list: null });

    expect(migration.isPlanEmpty(result.verificationPlan)).toBe(true);
    expect(calls[0]).toBe("list");
    expect(calls).toEqual(expect.arrayContaining(["field:LastSequence", "update:Title"]));
    expect(calls.indexOf("field:LastSequence")).toBeLessThan(calls.indexOf("update:Title"));
  });
});

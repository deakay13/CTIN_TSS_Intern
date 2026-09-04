const migration = require("../../../../.docs/knowledge/sharepoint/MDM/import/migrate-tss-import-batches-schema.js");

export {};

type SchemaField = {
  internalName: string;
  typeAsString: string;
  required: boolean;
  indexed: boolean;
  unique: boolean;
  choices?: string[];
  displayFormat?: number | null;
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
  choices: contractField.choices ? [...contractField.choices] : [],
  displayFormat: contractField.displayFormat !== undefined ? contractField.displayFormat : null,
});

const createMatchingSchema = (): { list: SchemaList } => ({
  list: {
    title: migration.LIST_TITLE,
    baseTemplate: 100,
    itemCount: 0,
    enableVersioning: true,
    enableAttachments: true,
    fields: migration.CONTRACT_FIELDS.map(toSchemaField),
  },
});

const okJson = (body: unknown) => ({
  ok: true,
  status: 200,
  headers: { get: (_name: string): string | null => null },
  text: async () => JSON.stringify(body),
});

describe("TSS_ImportBatches SharePoint schema migration contract", () => {
  test("pins the approved migration scope", () => {
    expect(migration.MIGRATION_ID).toBe("20260904-tss-import-batches-v1");
    expect(migration.APPLY_CONFIRMATION).toBe("APPLY_20260904_TSS_IMPORT_BATCHES_V1");
    expect(migration.LIST_TITLE).toBe("TSS_ImportBatches");
  });

  test("pins every field in the contract", () => {
    expect(migration.CONTRACT_FIELDS.map((field: any) => field.internalName)).toEqual([
      "Title", "FileName", "ImportedAt", "ImportedByEmail", "ImportedByName",
      "TotalRows", "NewRows", "SkippedRows", "FailedRows", "ConflictRows",
      "Status", "ErrorSummary",
    ]);
  });

  test("pins list settings, the Status choice set and the ImportedAt date format", () => {
    expect(migration.LIST_CONTRACT).toMatchObject({ baseTemplate: 100, enableVersioning: true, enableAttachments: true });
    expect(migration.IMPORT_BATCH_STATUSES).toEqual(["Completed", "PartiallyFailed", "Failed"]);
    expect(migration.CONTRACT_FIELDS.find((field: any) => field.internalName === "Status").choices)
      .toEqual(["Completed", "PartiallyFailed", "Failed"]);
    expect(migration.CONTRACT_FIELDS.find((field: any) => field.internalName === "ImportedAt").displayFormat).toBe(1);
    expect(migration.CONTRACT_FIELDS.find((field: any) => field.internalName === "Title")).toMatchObject({ unique: true, indexed: true, required: true });
  });

  test("is a no-op for a matching schema", () => {
    const plan = migration.buildMigrationPlan(createMatchingSchema());
    expect(migration.isPlanEmpty(plan)).toBe(true);
    expect(plan.conflicts).toEqual([]);
  });

  test("plans full creation when the list does not exist yet", () => {
    const plan = migration.buildMigrationPlan({ list: null });
    expect(plan.listToCreate).toMatchObject({ title: "TSS_ImportBatches" });
    expect(plan.fieldsToCreate.map((step: any) => step.field.internalName)).toEqual([
      "FileName", "ImportedAt", "ImportedByEmail", "ImportedByName",
      "TotalRows", "NewRows", "SkippedRows", "FailedRows", "ConflictRows",
      "Status", "ErrorSummary",
    ]);
    expect(plan.listSettingsToUpdate).toEqual({ EnableVersioning: true, EnableAttachments: true });
    expect(migration.isPlanEmpty(plan)).toBe(false);
  });

  test("reports a field type mismatch as a conflict instead of silently recreating it", () => {
    const schema = createMatchingSchema();
    schema.list.fields.find((field) => field.internalName === "TotalRows")!.typeAsString = "Text";
    const plan = migration.buildMigrationPlan(schema);
    expect(plan.conflicts).toContainEqual(expect.objectContaining({ fieldName: "TotalRows", property: "typeAsString" }));
  });

  test("reports a Status choice-set mismatch as a conflict", () => {
    const schema = createMatchingSchema();
    schema.list.fields.find((field) => field.internalName === "Status")!.choices = ["Completed", "Failed"];
    const plan = migration.buildMigrationPlan(schema);
    expect(plan.conflicts).toContainEqual(expect.objectContaining({ fieldName: "Status", property: "choices" }));
  });

  test("allows tightening a constraint on an empty list but stops on a populated one", () => {
    const empty = createMatchingSchema();
    empty.list.fields.find((field) => field.internalName === "ImportedByEmail")!.required = false;
    const emptyPlan = migration.buildMigrationPlan(empty);
    expect(emptyPlan.fieldsToUpdate).toContainEqual(expect.objectContaining({ fieldName: "ImportedByEmail", updates: { Required: true } }));
    expect(emptyPlan.conflicts).toEqual([]);

    const populated = createMatchingSchema();
    populated.list.itemCount = 5;
    populated.list.fields.find((field) => field.internalName === "ImportedByEmail")!.required = false;
    const populatedPlan = migration.buildMigrationPlan(populated);
    expect(populatedPlan.conflicts).toContainEqual(expect.objectContaining({ fieldName: "ImportedByEmail", property: "required", reason: "non-additive-or-populated-list" }));
  });
});

describe("TSS_ImportBatches SharePoint schema migration execution", () => {
  test("dry-run performs GET requests only", async () => {
    const fetchImpl = jest.fn(async () => okJson({ value: [] }));
    const result = await migration.migrateTssImportBatchesSchema({ fetchImpl, origin: "https://ctinhn.sharepoint.com" });

    expect(result).toMatchObject({ migrationId: migration.MIGRATION_ID, applied: false, alreadyCompliant: false });
    expect((fetchImpl.mock.calls as unknown as Array<[string, RequestInit]>).every(([, init]) => !init || init.method === "GET")).toBe(true);
  });

  test("stops before requesting a digest or writing when the tenant origin does not match", async () => {
    const fetchImpl = jest.fn(async () => okJson({ value: [] }));
    const result = await migration.migrateTssImportBatchesSchema({ fetchImpl, origin: "https://example.com", openImpl: jest.fn() });

    expect(result).toMatchObject({ applied: false, stopped: true, reason: "wrong-origin" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  test("defaults to the production site when no siteUrl is given", async () => {
    const fetchImpl = jest.fn(async () => okJson({ value: [] }));
    const result = await migration.migrateTssImportBatchesSchema({ fetchImpl, origin: "https://ctinhn.sharepoint.com" });

    expect(result.siteUrl).toBe(migration.PRODUCTION_SITE_URL);
    expect((fetchImpl.mock.calls as unknown as Array<[string]>).every(([url]) => url.startsWith(migration.PRODUCTION_SITE_URL))).toBe(true);
  });

  test("targets TestSite instead of production when siteUrl is passed", async () => {
    const fetchImpl = jest.fn(async () => okJson({ value: [] }));
    const result = await migration.migrateTssImportBatchesSchema({
      fetchImpl, origin: "https://ctinhn.sharepoint.com", siteUrl: migration.TESTSITE_SITE_URL,
    });

    expect(result.siteUrl).toBe(migration.TESTSITE_SITE_URL);
    expect(fetchImpl).toHaveBeenCalled();
    expect((fetchImpl.mock.calls as unknown as Array<[string]>).every(([url]) => url.startsWith(migration.TESTSITE_SITE_URL))).toBe(true);
    expect((fetchImpl.mock.calls as unknown as Array<[string]>).some(([url]) => url.includes(migration.PRODUCTION_SITE_URL))).toBe(false);
  });

  test("requires the exact confirmation string before any write", async () => {
    const fetchImpl = jest.fn(async () => okJson({ value: [] }));
    await expect(migration.migrateTssImportBatchesSchema({
      apply: true, confirm: "WRONG", fetchImpl, origin: "https://ctinhn.sharepoint.com",
    })).rejects.toThrow("TSS_IMPORT_BATCHES_SCHEMA_CONFIRMATION_REQUIRED");
    expect((fetchImpl.mock.calls as unknown as Array<[string, RequestInit]>).some(([, init]) => init?.method === "POST")).toBe(false);
  });

  test("creates the list, its fields, the Title constraints and list settings, then verifies clean", async () => {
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
      updateListSettings: jest.fn(async (updates: Record<string, unknown>) => {
        calls.push("settings");
        if (updates.EnableVersioning !== undefined) schema.list!.enableVersioning = Boolean(updates.EnableVersioning);
        if (updates.EnableAttachments !== undefined) schema.list!.enableAttachments = Boolean(updates.EnableAttachments);
      }),
    };

    const result = await migration.applySchemaChanges(client, { list: null });

    expect(migration.isPlanEmpty(result.verificationPlan)).toBe(true);
    expect(calls[0]).toBe("list");
    expect(calls).toEqual(expect.arrayContaining([
      "field:FileName", "field:ImportedAt", "field:Status", "field:ErrorSummary", "update:Title", "settings",
    ]));
    expect(calls.indexOf("field:FileName")).toBeLessThan(calls.indexOf("update:Title"));
  });
});

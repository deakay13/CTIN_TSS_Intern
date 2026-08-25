const migration = require("../../../../.docs/knowledge/sharepoint/ADM/taxonomy/migrate-adm-domain-specialization-schema.js");
const fs = require("fs");
const path = require("path");

export {};

type SchemaField = {
  internalName: string;
  typeAsString: string;
  required: boolean;
  indexed: boolean;
  unique: boolean;
  lookupListId?: string;
  lookupField?: string;
};

type SchemaList = {
  id: string;
  title: string;
  baseTemplate: number;
  itemCount: number;
  fields: SchemaField[];
};

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

const listIds: Record<string, string> = {
  TSS_Domains: "00000000-0000-0000-0000-000000000001",
  TSS_Specializations: "00000000-0000-0000-0000-000000000002",
  TSS_Technologies: "00000000-0000-0000-0000-000000000003",
};

const toSchemaField = (field: any): SchemaField => ({
  internalName: field.internalName,
  typeAsString: field.typeAsString,
  required: field.required,
  indexed: field.indexed,
  unique: field.unique,
  ...(field.lookupListTitle
    ? { lookupListId: listIds[field.lookupListTitle], lookupField: "Title" }
    : {}),
});

const createMatchingSchema = (): { lists: SchemaList[] } => ({
  lists: migration.SCHEMA_CONTRACT.lists.map((list: any) => ({
    id: listIds[list.title],
    title: list.title,
    baseTemplate: 100,
    itemCount: 0,
    fields: list.fields.map(toSchemaField),
  })),
});

const okJson = (body: unknown) => ({
  ok: true,
  status: 200,
  headers: { get: (_name: string): string | null => null },
  text: async () => JSON.stringify(body),
});

describe("ADM taxonomy Phase 1A migration contract", () => {
  test("pins the approved migration ID and exact three-list scope", () => {
    expect(migration.MIGRATION_ID).toBe("20260824-adm-domain-specialization-v1");
    expect(migration.APPLY_CONFIRMATION).toBe("APPLY_20260824_ADM_DOMAIN_SPECIALIZATION_V1");
    expect(migration.SCHEMA_CONTRACT.lists.map((list: any) => list.title)).toEqual([
      "TSS_Domains",
      "TSS_Specializations",
      "TSS_Technologies",
    ]);

    const serializedContract = JSON.stringify(migration.SCHEMA_CONTRACT);
    expect(serializedContract).not.toContain("TSS_EmployeeCapabilities");
    expect(serializedContract).not.toContain("TSS_TeamScopes");
    expect(serializedContract).not.toContain("TSS_Tickets");
  });

  test("defines the exact business keys, indexes, and parent lookups", () => {
    const lists = new Map(migration.SCHEMA_CONTRACT.lists.map((list: any) => [list.title, list]));
    const domains = lists.get("TSS_Domains") as any;
    const specializations = lists.get("TSS_Specializations") as any;
    const technologies = lists.get("TSS_Technologies") as any;

    expect(domains.fields.find((field: any) => field.internalName === "DomainCode"))
      .toMatchObject({ typeAsString: "Text", required: true, indexed: true, unique: true });
    expect(specializations.fields.find((field: any) => field.internalName === "SpecializationCode"))
      .toMatchObject({ typeAsString: "Text", required: true, indexed: true, unique: true });
    expect(technologies.fields.find((field: any) => field.internalName === "TechnologyCode"))
      .toMatchObject({ typeAsString: "Text", required: true, indexed: true, unique: true });
    expect(specializations.fields.find((field: any) => field.internalName === "DomainId"))
      .toMatchObject({ typeAsString: "Lookup", required: true, indexed: true, lookupListTitle: "TSS_Domains" });
    expect(technologies.fields.find((field: any) => field.internalName === "SpecializationId"))
      .toMatchObject({ typeAsString: "Lookup", required: true, indexed: true, lookupListTitle: "TSS_Specializations" });
  });

  test("plans all missing objects without introducing out-of-scope schema", () => {
    const plan = migration.buildMigrationPlan({ lists: [] });

    expect(plan.conflicts).toEqual([]);
    expect(plan.listsToCreate.map((list: any) => list.title)).toEqual([
      "TSS_Domains",
      "TSS_Specializations",
      "TSS_Technologies",
    ]);
    expect(plan.fieldsToCreate).toHaveLength(15);
    expect(plan.fieldsToCreate.map((step: any) => `${step.listTitle}.${step.field.internalName}`)).toEqual(
      expect.arrayContaining([
        "TSS_Domains.DomainCode",
        "TSS_Specializations.DomainId",
        "TSS_Technologies.SpecializationId",
      ])
    );
    expect(JSON.stringify(plan)).not.toMatch(/EmployeeCapabilities|TeamScopes|Tickets/);
  });

  test("is a no-op for a matching schema", () => {
    const plan = migration.buildMigrationPlan(createMatchingSchema());

    expect(plan).toMatchObject({
      listsToCreate: [],
      fieldsToCreate: [],
      fieldsToUpdate: [],
      conflicts: [],
    });
    expect(migration.isPlanEmpty(plan)).toBe(true);
  });

  test("reports incompatible field and lookup contracts descriptively", () => {
    const schema = createMatchingSchema();
    const domainCode = schema.lists[0].fields.find((field) => field.internalName === "DomainCode")!;
    domainCode.typeAsString = "Number";
    const specializationId = schema.lists[2].fields.find((field) => field.internalName === "SpecializationId")!;
    specializationId.lookupListId = listIds.TSS_Domains;

    const plan = migration.buildMigrationPlan(schema);

    expect(plan.conflicts).toEqual(expect.arrayContaining([
      expect.objectContaining({ listTitle: "TSS_Domains", fieldName: "DomainCode", property: "typeAsString" }),
      expect.objectContaining({ listTitle: "TSS_Technologies", fieldName: "SpecializationId", property: "lookupTarget" }),
    ]));
  });

  test("repairs additive constraints only while the list is empty", () => {
    const emptySchema = createMatchingSchema();
    const emptyCode = emptySchema.lists[0].fields.find((field) => field.internalName === "DomainCode")!;
    emptyCode.indexed = false;
    emptyCode.unique = false;
    const emptyPlan = migration.buildMigrationPlan(emptySchema);

    expect(emptyPlan.conflicts).toEqual([]);
    expect(emptyPlan.fieldsToUpdate).toContainEqual(expect.objectContaining({
      listTitle: "TSS_Domains",
      fieldName: "DomainCode",
      updates: { Indexed: true, EnforceUniqueValues: true },
    }));

    const populatedSchema = clone(emptySchema);
    populatedSchema.lists[0].itemCount = 2;
    const populatedPlan = migration.buildMigrationPlan(populatedSchema);
    expect(populatedPlan.conflicts).toContainEqual(expect.objectContaining({
      listTitle: "TSS_Domains",
      fieldName: "DomainCode",
      property: "unique",
    }));
  });

  test("does not assume an unknown item count is safe for unique enforcement", () => {
    const normalized = migration.normalizeList({
      Id: listIds.TSS_Domains,
      Title: "TSS_Domains",
      BaseTemplate: 100,
    }, []);

    expect(normalized.itemCount).toBeNull();
  });

  test("builds unique and lookup field XML from verified list GUIDs", () => {
    const schema = createMatchingSchema();
    const domainCode = migration.SCHEMA_CONTRACT.lists[0].fields
      .find((field: any) => field.internalName === "DomainCode");
    const domainId = migration.SCHEMA_CONTRACT.lists[1].fields
      .find((field: any) => field.internalName === "DomainId");

    expect(migration.fieldSchemaXml(domainCode, schema)).toContain('Indexed="TRUE" EnforceUniqueValues="TRUE"');
    expect(migration.fieldSchemaXml(domainId, schema)).toContain(`List="{${listIds.TSS_Domains}}"`);
    expect(migration.fieldSchemaXml(domainId, schema)).toContain('ShowField="Title"');
  });
});

describe("ADM taxonomy Phase 1A migration execution", () => {
  test("dry-run only reads schema metadata", async () => {
    const fetchImpl = jest.fn(async () => okJson({ value: [] }));

    const result = await migration.migrateAdmDomainSpecializationSchema({
      fetchImpl,
      origin: "https://ctinhn.sharepoint.com",
    });

    expect(result).toMatchObject({ applied: false, alreadyCompliant: false });
    expect(result.plan.listsToCreate).toHaveLength(3);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect((fetchImpl.mock.calls as unknown as Array<[string, RequestInit]>).every(([, init]) => !init || init.method === "GET")).toBe(true);
  });

  test("requires the exact confirmation before requesting a digest or writing", async () => {
    const fetchImpl = jest.fn(async () => okJson({ value: [] }));

    await expect(migration.migrateAdmDomainSpecializationSchema({
      apply: true,
      confirm: "WRONG",
      fetchImpl,
      origin: "https://ctinhn.sharepoint.com",
    })).rejects.toThrow("ADM_TAXONOMY_CONFIRMATION_REQUIRED");

    expect((fetchImpl.mock.calls as unknown as Array<[string, RequestInit]>).some(([, init]) => init && init.method === "POST")).toBe(false);
  });

  test("creates parent lists and scalar fields before lookup fields, then verifies a no-op", async () => {
    const schema: { lists: SchemaList[] } = { lists: [] };
    const calls: string[] = [];
    const client = {
      readSchema: jest.fn(async () => clone(schema)),
      createList: jest.fn(async (list: any) => {
        calls.push(`list:${list.title}`);
        schema.lists.push({
          id: listIds[list.title],
          title: list.title,
          baseTemplate: 100,
          itemCount: 0,
          fields: [{ internalName: "Title", typeAsString: "Text", required: true, indexed: false, unique: false }],
        });
      }),
      createField: jest.fn(async (listTitle: string, field: any) => {
        calls.push(`field:${listTitle}.${field.internalName}`);
        const target = schema.lists.find((list) => list.title === listTitle)!;
        target.fields.push(toSchemaField(field));
      }),
      updateField: jest.fn(async (listTitle: string, fieldName: string, updates: Record<string, boolean>) => {
        calls.push(`update:${listTitle}.${fieldName}`);
        const field = schema.lists.find((list) => list.title === listTitle)!.fields.find((item) => item.internalName === fieldName)!;
        if (updates.Required !== undefined) field.required = updates.Required;
        if (updates.Indexed !== undefined) field.indexed = updates.Indexed;
        if (updates.EnforceUniqueValues !== undefined) field.unique = updates.EnforceUniqueValues;
      }),
    };

    const result = await migration.applySchemaChanges(client, clone(schema));

    expect(result.verificationPlan).toMatchObject({
      listsToCreate: [], fieldsToCreate: [], fieldsToUpdate: [], conflicts: [],
    });
    expect(calls.slice(0, 3)).toEqual([
      "list:TSS_Domains",
      "list:TSS_Specializations",
      "list:TSS_Technologies",
    ]);
    expect(calls.indexOf("field:TSS_Domains.DomainCode"))
      .toBeLessThan(calls.indexOf("field:TSS_Specializations.DomainId"));
    expect(calls.indexOf("field:TSS_Specializations.SpecializationCode"))
      .toBeLessThan(calls.indexOf("field:TSS_Technologies.SpecializationId"));
  });
});

describe("ADM taxonomy Phase 1A operator documentation", () => {
  test("documents dry-run, guarded apply, scope boundaries, and pending live verification", () => {
    const operatorReadme = fs.readFileSync(path.join(
      process.cwd(), ".docs", "knowledge", "sharepoint", "ADM", "taxonomy", "README.md"
    ), "utf8");
    const sharePointReadme = fs.readFileSync(path.join(
      process.cwd(), ".docs", "knowledge", "sharepoint", "README.md"
    ), "utf8");
    const taskSummary = fs.readFileSync(path.join(
      process.cwd(), ".docs", "knowledge", "chat", "adm-domain-specialization", "summary.md"
    ), "utf8");

    expect(operatorReadme).toContain("await migrateAdmDomainSpecializationSchema();");
    expect(operatorReadme).toContain("APPLY_20260824_ADM_DOMAIN_SPECIALIZATION_V1");
    expect(operatorReadme).toContain("TSS_EmployeeCapabilities");
    expect(operatorReadme).toContain("Ngoài phạm vi");
    expect(sharePointReadme).toContain("ADM/taxonomy/README.md");
    expect(taskSummary).toContain("BA đã duyệt toàn bộ seed candidate cho Phase 1B");
  });
});

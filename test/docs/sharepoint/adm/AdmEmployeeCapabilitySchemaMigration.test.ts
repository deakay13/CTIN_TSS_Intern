const migration = require("../../../../.docs/knowledge/sharepoint/ADM/capabilities/migrate-adm-employee-capability-schema.js");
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
  choices?: string[];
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
  TSS_Employees: "00000000-0000-0000-0000-000000000011",
  TSS_Specializations: "00000000-0000-0000-0000-000000000012",
  TSS_Projects: "00000000-0000-0000-0000-000000000013",
  TSS_EmployeeCapabilities: "00000000-0000-0000-0000-000000000014",
};

const toSchemaField = (field: any): SchemaField => ({
  internalName: field.internalName,
  typeAsString: field.typeAsString,
  required: field.required,
  indexed: field.indexed,
  unique: field.unique,
  ...(field.lookupListTitle
    ? { lookupListId: listIds[field.lookupListTitle], lookupField: field.lookupField || "Title" }
    : {}),
  ...(field.choices ? { choices: field.choices } : {}),
});

const createPrerequisiteLists = (): SchemaList[] => [
  { id: listIds.TSS_Employees, title: "TSS_Employees", baseTemplate: 100, itemCount: 1, fields: [] },
  { id: listIds.TSS_Specializations, title: "TSS_Specializations", baseTemplate: 100, itemCount: 1, fields: [] },
  { id: listIds.TSS_Projects, title: "TSS_Projects", baseTemplate: 100, itemCount: 1, fields: [] },
];

const createMatchingSchema = (): { lists: SchemaList[] } => ({
  lists: [
    ...createPrerequisiteLists(),
    ...migration.SCHEMA_CONTRACT.lists.map((list: any) => ({
      id: listIds[list.title],
      title: list.title,
      baseTemplate: list.baseTemplate,
      itemCount: 0,
      fields: list.fields.map(toSchemaField),
    })),
  ],
});

const okJson = (body: unknown) => ({
  ok: true,
  status: 200,
  headers: { get: (_name: string): string | null => null },
  text: async () => JSON.stringify(body),
});

describe("ADM employee capability Phase 1C migration contract", () => {
  test("pins the approved migration ID and exact single-list boundary", () => {
    expect(migration.MIGRATION_ID).toBe("20260825-adm-employee-capability-v1");
    expect(migration.APPLY_CONFIRMATION).toBe("APPLY_20260825_ADM_EMPLOYEE_CAPABILITY_V1");
    expect(migration.SCHEMA_CONTRACT.lists.map((item: any) => item.title))
      .toEqual(["TSS_EmployeeCapabilities"]);

    expect(JSON.stringify(migration.SCHEMA_CONTRACT))
      .not.toMatch(/TSS_Tickets|TSS_TeamScopes|TSS_Domains|TSS_Technologies/);
  });

  test("defines capability keys, required lookups, exact choices, and indexed effective fields", () => {
    const fields = migration.SCHEMA_CONTRACT.lists[0].fields as any[];
    const fieldByName = (name: string) => fields.find((field) => field.internalName === name);

    expect(fieldByName("CapabilityKey")).toMatchObject({
      typeAsString: "Text", required: true, indexed: true, unique: true,
    });
    expect(fieldByName("EmployeeId")).toMatchObject({
      typeAsString: "Lookup", required: true, indexed: true, lookupListTitle: "TSS_Employees",
    });
    expect(fieldByName("SpecializationId")).toMatchObject({
      typeAsString: "Lookup", required: true, indexed: true, lookupListTitle: "TSS_Specializations",
    });
    expect(fieldByName("ProjectId")).toMatchObject({
      typeAsString: "Lookup", required: false, indexed: true, lookupListTitle: "TSS_Projects",
    });
    expect(fieldByName("Region").choices).toEqual(["Miền Bắc", "Miền Trung", "Miền Nam", "Toàn quốc"]);
    expect(fieldByName("MaxSupportLevel").choices).toEqual(["L1", "L2", "L3"]);
    expect(fieldByName("CapabilityRole").choices).toEqual(["Engineer", "SeniorEngineer", "Support", "DomainLead"]);
    expect(fieldByName("IsActive")).toMatchObject({ typeAsString: "Boolean", required: true, indexed: true });
    expect(fieldByName("EffectiveFrom")).toMatchObject({ typeAsString: "DateTime", required: true, indexed: true });
    expect(fieldByName("EffectiveTo")).toMatchObject({ typeAsString: "DateTime", required: false, indexed: true });
  });

  test("requires all lookup prerequisite lists before planning", () => {
    const plan = migration.buildMigrationPlan({ lists: createPrerequisiteLists().slice(0, 2) });

    expect(plan.conflicts).toContainEqual(expect.objectContaining({
      listTitle: "TSS_Projects", property: "existence", reason: "missing-prerequisite-list",
    }));
  });

  test("is a no-op for a matching schema", () => {
    const plan = migration.buildMigrationPlan(createMatchingSchema());

    expect(plan).toMatchObject({
      listsToCreate: [], fieldsToCreate: [], fieldsToUpdate: [], conflicts: [],
    });
    expect(migration.isPlanEmpty(plan)).toBe(true);
  });

  test("reports incompatible types, lookup targets, and choices", () => {
    const schema = createMatchingSchema();
    const capability = schema.lists.find((list) => list.title === "TSS_EmployeeCapabilities")!;
    capability.fields.find((field) => field.internalName === "CapabilityKey")!.typeAsString = "Note";
    capability.fields.find((field) => field.internalName === "ProjectId")!.lookupListId = listIds.TSS_Employees;
    capability.fields.find((field) => field.internalName === "Region")!.choices = ["Miền Bắc"];

    const plan = migration.buildMigrationPlan(schema);

    expect(plan.conflicts).toEqual(expect.arrayContaining([
      expect.objectContaining({ fieldName: "CapabilityKey", property: "typeAsString" }),
      expect.objectContaining({ fieldName: "ProjectId", property: "lookupTarget" }),
      expect.objectContaining({ fieldName: "Region", property: "choices" }),
    ]));
  });

  test("allows additive uniqueness only while the managed list is empty", () => {
    const emptySchema = createMatchingSchema();
    const key = emptySchema.lists.find((list) => list.title === "TSS_EmployeeCapabilities")!
      .fields.find((field) => field.internalName === "CapabilityKey")!;
    key.indexed = false;
    key.unique = false;

    expect(migration.buildMigrationPlan(emptySchema).fieldsToUpdate).toContainEqual(expect.objectContaining({
      fieldName: "CapabilityKey", updates: { Indexed: true, EnforceUniqueValues: true },
    }));

    const populatedSchema = clone(emptySchema);
    populatedSchema.lists.find((list) => list.title === "TSS_EmployeeCapabilities")!.itemCount = 2;
    expect(migration.buildMigrationPlan(populatedSchema).conflicts).toContainEqual(expect.objectContaining({
      fieldName: "CapabilityKey", property: "unique", reason: "populated-list-requires-data-review",
    }));
  });

  test("builds lookup field XML from verified prerequisite GUIDs", () => {
    const schema = createMatchingSchema();
    const employee = migration.SCHEMA_CONTRACT.lists[0].fields
      .find((field: any) => field.internalName === "EmployeeId");
    const region = migration.SCHEMA_CONTRACT.lists[0].fields
      .find((field: any) => field.internalName === "Region");

    expect(migration.fieldSchemaXml(employee, schema))
      .toContain(`List="{${listIds.TSS_Employees}}"`);
    expect(migration.fieldSchemaXml(employee, schema)).toContain('ShowField="Title"');
    expect(migration.fieldSchemaXml(region, schema)).toContain('FillInChoice="FALSE"');
  });
});

describe("ADM employee capability Phase 1C migration execution", () => {
  test("dry-run only reads schema metadata", async () => {
    const fetchImpl = jest.fn(async () => okJson({ value: [] }));

    const result = await migration.migrateAdmEmployeeCapabilitySchema({
      fetchImpl,
      origin: "https://ctinhn.sharepoint.com",
    });

    expect(result).toMatchObject({ applied: false, alreadyCompliant: false });
    expect(result.plan.listsToCreate).toHaveLength(1);
    expect((fetchImpl.mock.calls as unknown as Array<[string, RequestInit]>).every(([, init]) => !init || init.method === "GET")).toBe(true);
  });

  test("requires exact confirmation before a digest or write", async () => {
    const fetchImpl = jest.fn(async () => okJson({ value: [] }));

    await expect(migration.migrateAdmEmployeeCapabilitySchema({
      apply: true,
      confirm: "WRONG",
      fetchImpl,
      origin: "https://ctinhn.sharepoint.com",
    })).rejects.toThrow("ADM_EMPLOYEE_CAPABILITY_CONFIRMATION_REQUIRED");

    expect((fetchImpl.mock.calls as unknown as Array<[string, RequestInit]>).some(([, init]) => init && init.method === "POST")).toBe(false);
  });

  test("creates scalar fields before lookups and verifies the final schema", async () => {
    const schema: { lists: SchemaList[] } = { lists: createPrerequisiteLists() };
    const calls: string[] = [];
    const client = {
      readSchema: jest.fn(async () => clone(schema)),
      createList: jest.fn(async (list: any) => {
        calls.push(`list:${list.title}`);
        schema.lists.push({
          id: listIds[list.title], title: list.title, baseTemplate: 100, itemCount: 0,
          fields: [{ internalName: "Title", typeAsString: "Text", required: true, indexed: false, unique: false }],
        });
      }),
      createField: jest.fn(async (listTitle: string, field: any) => {
        calls.push(`field:${listTitle}.${field.internalName}`);
        schema.lists.find((list) => list.title === listTitle)!.fields.push(toSchemaField(field));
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
    expect(calls[0]).toBe("list:TSS_EmployeeCapabilities");
    expect(calls.indexOf("field:TSS_EmployeeCapabilities.CapabilityKey"))
      .toBeLessThan(calls.indexOf("field:TSS_EmployeeCapabilities.EmployeeId"));
  });
});

describe("ADM employee capability Phase 1C operator documentation", () => {
  test("documents dry-run, guarded apply, scope, and no live apply", () => {
    const readme = fs.readFileSync(path.join(
      process.cwd(), ".docs", "knowledge", "sharepoint", "ADM", "capabilities", "README.md"
    ), "utf8");

    expect(readme).toContain("await migrateAdmEmployeeCapabilitySchema();");
    expect(readme).toContain("APPLY_20260825_ADM_EMPLOYEE_CAPABILITY_V1");
    expect(readme).toContain("TSS_EmployeeCapabilities");
    expect(readme).toContain("Ngoài phạm vi");
    expect(readme).toContain("dry-run");
  });
});

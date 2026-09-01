const migration = require("../../../../.docs/knowledge/sharepoint/RMA/migrate-rma-schema.js");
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
  displayFormat?: number;
};

type SchemaList = {
  id: string;
  title: string;
  baseTemplate: number;
  itemCount: number;
  enableVersioning: boolean;
  enableAttachments: boolean;
  fields: SchemaField[];
};

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const requiredPrerequisites = [
  "TSS_Tickets",
  "TSS_Customers",
  "TSS_Projects",
  "TSS_Devices",
  "TSS_Employees",
  "TSS_Vendor",
  "TSS_DeviceReplacements",
];
const listIds: Record<string, string> = Object.fromEntries(
  [...requiredPrerequisites, "TSS_RMACases", "TSS_RMAEvents"].map((title, index) => [
    title,
    `00000000-0000-0000-0000-${String(index + 1).padStart(12, "0")}`,
  ]),
);

const toSchemaField = (field: any): SchemaField => ({
  internalName: field.internalName,
  typeAsString: field.typeAsString,
  required: field.required,
  indexed: field.indexed,
  unique: field.unique,
  ...(field.lookupListTitle
    ? { lookupListId: listIds[field.lookupListTitle], lookupField: field.lookupField }
    : {}),
  ...(field.choices ? { choices: [...field.choices] } : {}),
  ...(field.displayFormat !== undefined ? { displayFormat: field.displayFormat } : {}),
});

const createMatchingSchema = (): { lists: SchemaList[] } => ({
  lists: [
    ...requiredPrerequisites.map((title) => ({
      id: listIds[title],
      title,
      baseTemplate: 100,
      itemCount: 0,
      enableVersioning: true,
      enableAttachments: true,
      fields: title === "TSS_DeviceReplacements"
        ? migration.SCHEMA_CONTRACT.additiveFields.map(toSchemaField)
        : [],
    })),
    ...migration.SCHEMA_CONTRACT.lists.map((list: any) => ({
      id: listIds[list.title],
      title: list.title,
      baseTemplate: 100,
      itemCount: 0,
      enableVersioning: true,
      enableAttachments: true,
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

describe("RMA SharePoint schema migration contract", () => {
  test("pins the approved migration scope and prerequisites", () => {
    expect(migration.MIGRATION_ID).toBe("20260828-rma-mvp-v1");
    expect(migration.APPLY_CONFIRMATION).toBe("APPLY_20260828_RMA_MVP_V1");
    expect(migration.SCHEMA_CONTRACT.prerequisiteLists).toEqual(requiredPrerequisites);
    expect(migration.SCHEMA_CONTRACT.lists.map((item: any) => item.title)).toEqual([
      "TSS_RMACases",
      "TSS_RMAEvents",
    ]);
    expect(migration.SCHEMA_CONTRACT.additiveFields.map((item: any) => item.internalName)).toEqual([
      "RmaId",
      "NewDeviceId",
      "ReplacementKey",
    ]);
  });

  test("pins every RMA case and event field", () => {
    const [cases, events] = migration.SCHEMA_CONTRACT.lists;
    expect(cases.fields.map((field: any) => field.internalName)).toEqual([
      "Title", "TicketId", "CustomerId", "ProjectId", "OldDeviceId",
      "OldSerialSnapshot", "OwnerId", "VendorId", "VendorSrNumber",
      "VendorRmaNumber", "RmaCreatedAt", "SubmittedToVendorAt",
      "VendorProcessingAt", "OutcomeType", "Status", "GoodDeviceReceivedAt",
      "NewSerialCandidate", "NewDeviceId", "CustomerInstalledAt",
      "DefectiveDeviceReceivedAt", "DefectiveDeviceReturnedAt",
      "VendorRejectedAt", "VendorRejectedReason", "CancelledAt",
      "CancelledReason", "ClosedAt", "Notes", "ActiveDeviceKey",
      "OpenOperationKey", "ConsistencyState", "PendingOperationKey",
      "LastErrorCode",
    ]);
    expect(events.fields.map((field: any) => field.internalName)).toEqual([
      "Title", "RmaCaseId", "TicketId", "EventType", "StatusBefore",
      "StatusAfter", "ActorId", "ActorEmailSnapshot",
      "ActorDisplayNameSnapshot", "OccurredAt", "Reason", "ChangesJson",
      "EvidenceJson", "OperationKey", "PersistenceState", "AttemptCount",
      "LastErrorCode",
    ]);
  });

  test("pins choices, lookups, list settings and date formats", () => {
    const [cases, events] = migration.SCHEMA_CONTRACT.lists;
    expect(cases).toMatchObject({ enableVersioning: true, enableAttachments: true });
    expect(events).toMatchObject({ enableVersioning: true });
    expect(cases.fields.find((field: any) => field.internalName === "Status").choices).toEqual([
      "Draft", "SubmittedToVendor", "VendorProcessing", "GoodDeviceReceived",
      "InstalledAndVerified", "DefectiveDeviceReceived", "Closed", "VendorRejected", "Cancelled",
    ]);
    expect(cases.fields.find((field: any) => field.internalName === "OutcomeType").choices)
      .toEqual(["Pending", "Repair", "Replacement"]);
    expect(events.fields.find((field: any) => field.internalName === "PersistenceState").choices)
      .toEqual(["Pending", "Completed", "Failed"]);
    expect(cases.fields.find((field: any) => field.internalName === "OwnerId"))
      .toMatchObject({ lookupListTitle: "TSS_Employees", lookupField: "FullName" });
    expect(events.fields.find((field: any) => field.internalName === "ActorId"))
      .toMatchObject({ lookupListTitle: "TSS_Employees", lookupField: "FullName" });
    expect(cases.fields.find((field: any) => field.internalName === "RmaCreatedAt").displayFormat).toBe(0);
    expect(cases.fields.find((field: any) => field.internalName === "CancelledAt").displayFormat).toBe(1);
    expect(events.fields.find((field: any) => field.internalName === "OccurredAt").displayFormat).toBe(1);
  });

  test("is a no-op for a matching schema", () => {
    const plan = migration.buildMigrationPlan(createMatchingSchema());
    expect(plan).toMatchObject({
      listsToCreate: [],
      fieldsToCreate: [],
      fieldsToUpdate: [],
      listSettingsToUpdate: [],
      conflicts: [],
    });
    expect(migration.isPlanEmpty(plan)).toBe(true);
  });

  test("reports missing prerequisites and incompatible contracts", () => {
    const missing = createMatchingSchema();
    missing.lists = missing.lists.filter((list) => list.title !== "TSS_Vendor");
    expect(migration.buildMigrationPlan(missing).conflicts).toContainEqual(
      expect.objectContaining({ listTitle: "TSS_Vendor", property: "prerequisite" }),
    );

    const mismatch = createMatchingSchema();
    const status = mismatch.lists.find((list) => list.title === "TSS_RMACases")!
      .fields.find((field) => field.internalName === "Status")!;
    status.choices = ["Draft", "Closed"];
    expect(migration.buildMigrationPlan(mismatch).conflicts).toContainEqual(
      expect.objectContaining({ listTitle: "TSS_RMACases", fieldName: "Status", property: "choices" }),
    );
  });

  test("stops additive required and unique changes on populated replacement data", () => {
    const schema = createMatchingSchema();
    const replacements = schema.lists.find((list) => list.title === "TSS_DeviceReplacements")!;
    replacements.itemCount = 1;
    replacements.fields = [];
    const plan = migration.buildMigrationPlan(schema);
    expect(plan.conflicts).toContainEqual(expect.objectContaining({
      listTitle: "TSS_DeviceReplacements",
      property: "populated-list",
    }));
  });

  test("reports lookup, uniqueness, date format and list-setting mismatches", () => {
    const schema = createMatchingSchema();
    const cases = schema.lists.find((list) => list.title === "TSS_RMACases")!;
    cases.enableVersioning = false;
    cases.enableAttachments = false;
    const owner = cases.fields.find((field) => field.internalName === "OwnerId")!;
    owner.lookupListId = listIds.TSS_Devices;
    const created = cases.fields.find((field) => field.internalName === "RmaCreatedAt")!;
    created.displayFormat = 1;
    const openKey = cases.fields.find((field) => field.internalName === "OpenOperationKey")!;
    openKey.unique = false;

    const plan = migration.buildMigrationPlan(schema);
    expect(plan.conflicts).toEqual(expect.arrayContaining([
      expect.objectContaining({ fieldName: "OwnerId", property: "lookupTarget" }),
      expect.objectContaining({ fieldName: "RmaCreatedAt", property: "displayFormat" }),
    ]));
    expect(plan.fieldsToUpdate).toContainEqual(expect.objectContaining({ fieldName: "OpenOperationKey" }));
    expect(plan.listSettingsToUpdate).toContainEqual(expect.objectContaining({ listTitle: "TSS_RMACases" }));
  });
});

describe("RMA SharePoint schema migration execution", () => {
  test("dry-run performs GET requests only", async () => {
    const fetchImpl = jest.fn(async () => okJson({ value: [] }));
    const result = await migration.migrateRmaSchema({
      fetchImpl,
      origin: "https://ctinhn.sharepoint.com",
    });
    expect(result).toMatchObject({ migrationId: "20260828-rma-mvp-v1", applied: false });
    expect((fetchImpl.mock.calls as unknown as Array<[string, RequestInit]>).every(([, init]) => !init || init.method === "GET"))
      .toBe(true);
  });

  test("requires confirmation before digest or write", async () => {
    const fetchImpl = jest.fn(async () => okJson({ value: [] }));
    await expect(migration.migrateRmaSchema({
      apply: true,
      confirm: "WRONG",
      fetchImpl,
      origin: "https://ctinhn.sharepoint.com",
    })).rejects.toThrow("RMA_SCHEMA_CONFIRMATION_REQUIRED");
    expect((fetchImpl.mock.calls as unknown as Array<[string, RequestInit]>).some(([, init]) => init?.method === "POST"))
      .toBe(false);
  });

  test("creates shells, scalar fields, lookups, additive fields, settings, then verifies", async () => {
    const schema = createMatchingSchema();
    schema.lists = schema.lists.filter((list) => !["TSS_RMACases", "TSS_RMAEvents"].includes(list.title));
    const replacements = schema.lists.find((list) => list.title === "TSS_DeviceReplacements")!;
    replacements.fields = [];
    const calls: string[] = [];
    const client = {
      readSchema: jest.fn(async () => clone(schema)),
      createList: jest.fn(async (list: any) => {
        calls.push(`list:${list.title}`);
        schema.lists.push({
          id: listIds[list.title], title: list.title, baseTemplate: 100, itemCount: 0,
          enableVersioning: false, enableAttachments: true,
          fields: [{ internalName: "Title", typeAsString: "Text", required: true, indexed: false, unique: false }],
        });
      }),
      createField: jest.fn(async (listTitle: string, field: any) => {
        calls.push(`field:${listTitle}.${field.internalName}`);
        schema.lists.find((list) => list.title === listTitle)!.fields.push(toSchemaField(field));
      }),
      updateField: jest.fn(async (listTitle: string, fieldName: string, updates: Record<string, unknown>) => {
        calls.push(`update:${listTitle}.${fieldName}`);
        const target = schema.lists.find((list) => list.title === listTitle)!.fields.find((item) => item.internalName === fieldName)!;
        if (updates.Required !== undefined) target.required = Boolean(updates.Required);
        if (updates.Indexed !== undefined) target.indexed = Boolean(updates.Indexed);
        if (updates.EnforceUniqueValues !== undefined) target.unique = Boolean(updates.EnforceUniqueValues);
      }),
      updateListSettings: jest.fn(async (listTitle: string, updates: Record<string, unknown>) => {
        calls.push(`settings:${listTitle}`);
        const target = schema.lists.find((list) => list.title === listTitle)!;
        if (updates.EnableVersioning !== undefined) target.enableVersioning = Boolean(updates.EnableVersioning);
        if (updates.EnableAttachments !== undefined) target.enableAttachments = Boolean(updates.EnableAttachments);
      }),
    };

    const result = await migration.applySchemaChanges(client, clone(schema));
    expect(result.verificationPlan).toMatchObject({
      listsToCreate: [], fieldsToCreate: [], fieldsToUpdate: [], listSettingsToUpdate: [], conflicts: [],
    });
    expect(calls.indexOf("field:TSS_RMACases.Status")).toBeLessThan(calls.indexOf("field:TSS_RMACases.TicketId"));
    expect(calls.indexOf("field:TSS_RMACases.TicketId")).toBeLessThan(calls.indexOf("field:TSS_RMAEvents.RmaCaseId"));
    expect(calls).toEqual(expect.arrayContaining([
      "field:TSS_DeviceReplacements.RmaId",
      "field:TSS_DeviceReplacements.NewDeviceId",
      "field:TSS_DeviceReplacements.ReplacementKey",
    ]));
  });
});

describe("RMA schema operator documentation", () => {
  test("documents dry-run, guarded apply and local no-apply rule", () => {
    const readme = fs.readFileSync(path.join(
      process.cwd(), ".docs", "knowledge", "sharepoint", "RMA", "README.md",
    ), "utf8");
    expect(readme).toContain("await migrateRmaSchema();");
    expect(readme).toContain("APPLY_20260828_RMA_MVP_V1");
    expect(readme).toContain("không tự chạy apply");
    expect(readme).toContain("verificationPlan");
  });
});

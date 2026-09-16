const migration = require("../../../../.docs/knowledge/sharepoint/INT/email/migrate-int-intake-messages-schema.js");
const audit = require("../../../../.docs/knowledge/sharepoint/INT/email/audit-int-intake-messages-schema.js");

export {};

const INTAKE_ID = "00000000-0000-0000-0000-000000000111";
const MESSAGES_ID = "00000000-0000-0000-0000-000000000333";

const messageContract = () => migration.SCHEMA_CONTRACT.lists[0];

const fieldFromContract = (field: any) => ({
  internalName: field.internalName,
  typeAsString: field.typeAsString,
  required: field.required,
  indexed: field.indexed,
  unique: field.unique,
  lookupListId: field.lookupListTitle ? INTAKE_ID : "",
  lookupField: field.lookupField,
});

const matchingSchema = () => ({
  lists: [
    { id: INTAKE_ID, title: "TSS_IntakeRequests", baseTemplate: 100, itemCount: 12, fields: [] },
    {
      id: MESSAGES_ID,
      title: "TSS_IntakeMessages",
      baseTemplate: 100,
      itemCount: 0,
      enableVersioning: true,
      enableAttachments: false,
      fields: messageContract().fields.map(fieldFromContract),
    },
  ],
});

describe("TSS_IntakeMessages SharePoint schema migration", () => {
  it("pins the additive scope and guarded apply identity", () => {
    expect(migration.MIGRATION_ID).toBe("20260916-int-intake-messages-v1");
    expect(migration.APPLY_CONFIRMATION).toBe("APPLY_20260916_INT_INTAKE_MESSAGES_V1");
    expect(migration.SCHEMA_CONTRACT.prerequisiteLists).toEqual(["TSS_IntakeRequests"]);
    expect(migration.SCHEMA_CONTRACT.lists.map((list: any) => [list.title, list.baseTemplate])).toEqual([
      ["TSS_IntakeMessages", 100],
    ]);
  });

  it("pins every field, its lookup target and required/indexed/unique rules", () => {
    expect(messageContract().fields.map((field: any) => field.internalName)).toEqual([
      "IntakeId", "InternetMessageId", "IdempotencyKey", "InReplyTo", "ReferencesJson",
      "SequenceNo", "IsPrimary", "Subject", "SenderEmail", "SenderName", "CcRecipientsJson",
      "BodyOriginal", "MailboxAddress", "GraphImmutableId", "CurrentProviderMessageId",
      "ReceivedAt", "CorrelationId",
    ]);

    const intakeIdField = messageContract().fields.find((f: any) => f.internalName === "IntakeId");
    expect(intakeIdField).toMatchObject({ required: true, indexed: true, lookupListTitle: "TSS_IntakeRequests", lookupField: "IntakeCode" });

    const idempotencyField = messageContract().fields.find((f: any) => f.internalName === "IdempotencyKey");
    expect(idempotencyField).toMatchObject({ required: true, indexed: true, unique: true });

    const bodyField = messageContract().fields.find((f: any) => f.internalName === "BodyOriginal");
    expect(bodyField).toMatchObject({ typeAsString: "Note", required: true, richText: true });

    const inReplyToField = messageContract().fields.find((f: any) => f.internalName === "InReplyTo");
    expect(inReplyToField).toMatchObject({ typeAsString: "Note", indexed: false, richText: false });
  });

  it("does not touch TSS_IntakeRequests directly", () => {
    expect(migration.SCHEMA_CONTRACT.forbiddenAdditiveTargets).toEqual(["TSS_IntakeRequests"]);
  });

  it("is a no-op for a matching schema", () => {
    const plan = migration.buildMigrationPlan(matchingSchema());
    expect(plan).toEqual({ listsToCreate: [], fieldsToCreate: [], fieldsToUpdate: [], listSettingsToUpdate: [], choicesToExtend: [], foldersToCreate: [], conflicts: [] });
    expect(migration.isPlanEmpty(plan)).toBe(true);
  });

  it("plans to create the whole list and all its fields when TSS_IntakeMessages does not exist yet", () => {
    const schema = matchingSchema();
    schema.lists = schema.lists.filter((list: any) => list.title !== "TSS_IntakeMessages");

    const plan = migration.buildMigrationPlan(schema);

    expect(plan.conflicts).toEqual([]);
    expect(plan.listsToCreate).toEqual([{ listTitle: "TSS_IntakeMessages", baseTemplate: 100 }]);
    expect(plan.fieldsToCreate).toHaveLength(messageContract().fields.length);
  });

  it("fails closed when the prerequisite TSS_IntakeRequests list is missing", () => {
    const schema = matchingSchema();
    schema.lists = schema.lists.filter((list: any) => list.title !== "TSS_IntakeRequests");

    expect(migration.buildMigrationPlan(schema).conflicts).toEqual([
      expect.objectContaining({ listTitle: "TSS_IntakeRequests", property: "prerequisite" }),
    ]);
  });

  it("fails closed on an incompatible lookup target for IntakeId", () => {
    const schema = matchingSchema();
    const messages = schema.lists.find((list: any) => list.title === "TSS_IntakeMessages");
    messages.fields.find((field: any) => field.internalName === "IntakeId").lookupListId = MESSAGES_ID;

    expect(migration.buildMigrationPlan(schema).conflicts).toEqual(expect.arrayContaining([
      expect.objectContaining({ fieldName: "IntakeId", property: "lookupTarget" }),
    ]));
  });

  it("is read-only in dry-run and requires the exact confirmation before apply", async () => {
    const client = {
      readSchema: jest.fn(async () => matchingSchema()),
      createList: jest.fn(),
      createField: jest.fn(),
      updateField: jest.fn(),
      updateListSettings: jest.fn(),
    };

    const result = await migration.migrateIntakeMessagesSchema({ client });
    expect(result).toMatchObject({ migrationId: migration.MIGRATION_ID, applied: false });
    expect(client.createList).not.toHaveBeenCalled();
    expect(client.createField).not.toHaveBeenCalled();

    await expect(migration.migrateIntakeMessagesSchema({
      apply: true,
      confirm: "WRONG",
      client,
    })).rejects.toThrow("INT_INTAKE_MESSAGES_SCHEMA_CONFIRMATION_REQUIRED");
    expect(client.createList).not.toHaveBeenCalled();
  });

  it("returns schema metadata and no item content from the read-only audit", async () => {
    const result = await audit.auditIntakeMessagesSchema({
      client: { readSchema: async () => matchingSchema() },
    });

    expect(result.auditId).toBe("20260916-int-intake-messages-v1-audit");
    expect(result.plan.conflicts).toEqual([]);
    expect(result.lists.find((l: any) => l.title === "TSS_IntakeMessages")).toEqual(expect.objectContaining({
      id: MESSAGES_ID,
      fields: expect.any(Array),
    }));
  });

  it("exports site URL constants for both ho-tro-ky-thuat and TestSite", () => {
    expect(migration.SITE_URL).toBe("https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat");
    expect(migration.SECONDARY_SITE_URL).toBe("https://ctinhn.sharepoint.com/sites/TestSite");
    expect(migration.SITE_URLS).toEqual([
      "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat",
      "https://ctinhn.sharepoint.com/sites/TestSite",
    ]);
  });

  it("runs migrateIntakeMessagesSchemaAllSites across both sites", async () => {
    const fakeClient = {
      readSchema: jest.fn(async () => matchingSchema()),
      createList: jest.fn(),
      createField: jest.fn(),
      updateField: jest.fn(),
      updateListSettings: jest.fn(),
    };

    const result = await migration.migrateIntakeMessagesSchemaAllSites({
      clientFactory: () => fakeClient,
    });

    expect(result.migrationId).toBe("20260916-int-intake-messages-v1-all-sites");
    expect(result.applied).toBe(false);
    expect(result.sites).toHaveLength(2);
    expect(result.sites.map((s: any) => s.siteUrl)).toEqual([
      "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat",
      "https://ctinhn.sharepoint.com/sites/TestSite",
    ]);
    expect(fakeClient.readSchema).toHaveBeenCalledTimes(2);
  });

  it("runs auditIntakeMessagesSchemaAllSites across both sites", async () => {
    const fakeClient = {
      readSchema: jest.fn(async () => matchingSchema()),
    };

    const result = await audit.auditIntakeMessagesSchemaAllSites({
      clientFactory: () => fakeClient,
    });

    expect(result.auditId).toBe("20260916-int-intake-messages-v1-audit-all-sites");
    expect(result.sites).toHaveLength(2);
    expect(fakeClient.readSchema).toHaveBeenCalledTimes(2);
  });
});

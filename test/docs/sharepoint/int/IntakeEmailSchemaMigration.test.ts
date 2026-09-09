const migration = require("../../../../.docs/knowledge/sharepoint/INT/email/migrate-int-email-intake-classification.js");
const audit = require("../../../../.docs/knowledge/sharepoint/INT/email/audit-int-email-intake-classification.js");

export {};

const INTAKE_ID = "00000000-0000-0000-0000-000000000111";
const TICKETS_ID = "00000000-0000-0000-0000-000000000222";

const fieldFromContract = (field: any) => ({
  internalName: field.internalName,
  typeAsString: field.typeAsString,
  required: false,
  indexed: field.indexed,
  unique: false,
  lookupListId: field.lookupListTitle ? TICKETS_ID : "",
  lookupField: field.lookupField,
  choices: field.choices ? [...field.choices] : [],
});

const matchingSchema = () => ({
  lists: [
    {
      id: INTAKE_ID,
      title: "TSS_IntakeRequests",
      baseTemplate: 100,
      itemCount: 12,
      fields: [
        { internalName: "Status", typeAsString: "Choice", required: true, indexed: true, unique: false, choices: ["Confirmed", "Rejected", "Duplicate", "NeedsReview", "Routed"] },
        ...migration.INTAKE_FIELDS.map(fieldFromContract),
      ],
    },
    {
      id: TICKETS_ID,
      title: "TSS_Tickets",
      baseTemplate: 100,
      itemCount: 4,
      fields: [],
    },
  ],
});

describe("INT-EMAIL-02 SharePoint schema migration", () => {
  it("pins the additive TSS_IntakeRequests-only contract", () => {
    expect(migration.MIGRATION_ID).toBe("20260908-int-email-classification-v1");
    expect(migration.SCHEMA_CONTRACT.prerequisiteLists).toEqual(["TSS_IntakeRequests", "TSS_Tickets"]);
    expect(migration.INTAKE_FIELDS.map((field: any) => field.internalName)).toEqual([
      "MailboxAddress", "GraphImmutableId", "CurrentProviderMessageId", "ConversationId",
      "InReplyTo", "ReferencesJson", "IntakeIdempotencyKey", "Classification",
      "ClassificationReason", "ClassificationStatus", "MatchedTicketId",
      "MatchedThreadKey", "MailboxFolder", "MoveStatus",
    ]);
    expect(migration.STATUS_CHOICE_ADDITIONS).toEqual(["NeedsReview", "Routed"]);
  });

  it("plans no changes for a matching schema", () => {
    const plan = migration.buildMigrationPlan(matchingSchema());
    expect(plan).toEqual({ fieldsToCreate: [], choicesToExtend: [], conflicts: [] });
    expect(migration.isPlanEmpty(plan)).toBe(true);
  });

  it("adds only missing fields and preserves tenant Status choices", () => {
    const schema = matchingSchema();
    const intake = schema.lists[0];
    intake.fields = intake.fields.filter((field: any) => field.internalName !== "Classification");
    intake.fields.find((field: any) => field.internalName === "Status").choices = ["Confirmed", "TenantCustom"];

    const plan = migration.buildMigrationPlan(schema);

    expect(plan.conflicts).toEqual([]);
    expect(plan.fieldsToCreate).toEqual([
      expect.objectContaining({ listTitle: "TSS_IntakeRequests", fieldName: "Classification" }),
    ]);
    expect(plan.choicesToExtend).toEqual([
      expect.objectContaining({
        listTitle: "TSS_IntakeRequests",
        fieldName: "Status",
        values: ["Confirmed", "TenantCustom", "NeedsReview", "Routed"],
      }),
    ]);
  });

  it("fails closed for an incompatible lookup or missing prerequisite", () => {
    const schema = matchingSchema();
    const intake = schema.lists[0];
    intake.fields.find((field: any) => field.internalName === "MatchedTicketId").lookupListId = INTAKE_ID;
    schema.lists = schema.lists.filter((list: any) => list.title !== "TSS_Tickets");

    expect(migration.buildMigrationPlan(schema).conflicts).toEqual(expect.arrayContaining([
      expect.objectContaining({ listTitle: "TSS_Tickets", property: "prerequisite" }),
    ]));
  });

  it("is read-only in dry-run and requires the exact confirmation before apply", async () => {
    const client = {
      readSchema: jest.fn(async () => matchingSchema()),
      createField: jest.fn(),
      updateChoices: jest.fn(),
    };

    const result = await migration.migrateIntakeEmailClassificationSchema({ client });
    expect(result).toMatchObject({ migrationId: migration.MIGRATION_ID, applied: false });
    expect(client.createField).not.toHaveBeenCalled();
    expect(client.updateChoices).not.toHaveBeenCalled();

    await expect(migration.migrateIntakeEmailClassificationSchema({
      apply: true,
      confirm: "WRONG",
      client,
    })).rejects.toThrow("INT_EMAIL_CLASSIFICATION_SCHEMA_CONFIRMATION_REQUIRED");
    expect(client.createField).not.toHaveBeenCalled();
    expect(client.updateChoices).not.toHaveBeenCalled();
  });

  it("returns schema metadata and no item content from the read-only audit", async () => {
    const result = await audit.auditIntakeEmailClassificationSchema({
      client: { readSchema: async () => matchingSchema() },
    });

    expect(result.auditId).toBe("20260908-int-email-classification-v1-audit");
    expect(result.plan.conflicts).toEqual([]);
    expect(JSON.stringify(result)).not.toContain("BodyOriginal");
    expect(JSON.stringify(result)).not.toContain("CcRecipientsJson");
  });
});

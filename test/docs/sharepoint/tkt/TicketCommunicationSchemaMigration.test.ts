const migration = require("../../../../.docs/knowledge/sharepoint/TKT/communication/migrate-tkt-communication-schema.js");
const audit = require("../../../../.docs/knowledge/sharepoint/TKT/communication/audit-tkt-communication-schema.js");
const fs = require("fs");

export {};

const allTitles = [
  ...migration.SCHEMA_CONTRACT.prerequisiteLists,
  ...migration.SCHEMA_CONTRACT.lists.map((list: any) => list.title),
];
const ids: Record<string, string> = Object.fromEntries(allTitles.map((title, index) => [
  title,
  `00000000-0000-0000-0000-${String(index + 1).padStart(12, "0")}`,
]));

const mapField = (field: any) => ({
  internalName: field.internalName,
  typeAsString: field.typeAsString,
  required: field.required,
  indexed: field.indexed,
  unique: field.unique,
  choices: field.choices ? [...field.choices] : [],
  lookupListId: field.lookupListTitle ? ids[field.lookupListTitle] : "",
  lookupField: field.lookupField,
  displayFormat: field.displayFormat,
});

const matchingSchema = () => ({
  lists: [
    ...migration.SCHEMA_CONTRACT.prerequisiteLists.map((title: string) => ({
      id: ids[title], title, baseTemplate: 100, itemCount: 0,
      enableVersioning: true, enableAttachments: true,
      fields: title === "TSS_TicketActivities"
        ? [{ internalName: "ActivityType", typeAsString: "Choice", required: true, indexed: true, unique: false, choices: ["Worklog", "Status", "Communication"] }]
        : [],
    })),
    ...migration.SCHEMA_CONTRACT.lists.map((list: any) => ({
      id: ids[list.title], title: list.title, baseTemplate: list.baseTemplate, itemCount: 0,
      enableVersioning: list.enableVersioning, enableAttachments: list.enableAttachments,
      rootUrl: `/sites/ho-tro-ky-thuat/${list.title}`,
      rootFolders: [...(list.rootFolders || [])],
      fields: list.fields.map(mapField),
      permissions: [] as Array<{ member: string; roles: string[] }>,
    })),
  ],
});

const loadBrowserScript = (scriptPath: string, browser: any) => {
  const source = fs.readFileSync(scriptPath, "utf8");
  const execute = new Function("globalThis", "window", "module", "require", source);
  execute(browser, browser, undefined, undefined);
};

describe("TKT Communication SharePoint schema contract", () => {
  it("pins the additive scope and guarded apply identity", () => {
    expect(migration.MIGRATION_ID).toBe("20260902-tkt-communication-v1");
    expect(migration.APPLY_CONFIRMATION).toBe("APPLY_20260902_TKT_COMMUNICATION_V1");
    expect(migration.SCHEMA_CONTRACT.lists.map((list: any) => [list.title, list.baseTemplate])).toEqual([
      ["TSS_VendorCommunicationProfiles", 100],
      ["TSS_TicketCommunicationThreads", 100],
      ["TSS_TicketCommunicationMessages", 100],
      ["TSS_TicketCommunicationArchive", 101],
    ]);
    expect(migration.SCHEMA_CONTRACT.additiveChoices).toEqual([{
      listTitle: "TSS_TicketActivities", fieldName: "ActivityType", values: ["Communication"],
    }]);
  });

  it("pins every approved field, lookup, choice, index and uniqueness rule", () => {
    const byTitle = (title: string) => migration.SCHEMA_CONTRACT.lists.find((list: any) => list.title === title);
    expect(byTitle("TSS_TicketCommunicationThreads").fields.map((field: any) => field.internalName)).toEqual([
      "ThreadKey", "TicketId", "Audience", "VendorId", "MailboxProfileId", "SenderMailbox",
      "ExternalConversationId", "RmaCaseId", "VendorSrNumber", "Status", "LastMessageAt",
      "LastInboundAt", "LastOutboundAt", "HasNewInbound", "IdempotencyKey",
    ]);
    expect(byTitle("TSS_TicketCommunicationMessages").fields.map((field: any) => field.internalName)).toEqual([
      "MessageKey", "ThreadId", "TicketId", "Direction", "FromAddress", "ToRecipientsJson",
      "CcRecipientsJson", "ReplyToJson", "Subject", "BodyPreview", "OriginalEmlUrl", "BodyContentUrl",
      "AttachmentsJson", "ArchiveStatus", "ArchiveRetryCount", "ArchiveLastError", "DeliveryStatus",
      "NotificationLogId", "InternetMessageId", "GraphImmutableId", "CurrentProviderMessageId", "InReplyTo",
      "ReferencesJson", "SentAt", "ReceivedAt", "ActorEmail", "CorrelationId", "IdempotencyKey",
    ]);
    expect(byTitle("TSS_VendorCommunicationProfiles").fields.map((field: any) => field.internalName)).toEqual([
      "ProfileKey", "ProfileName", "VendorId", "ToRecipientsJson", "CcRecipientsJson", "SenderMailbox",
      "ReplyToJson", "ScopeType", "ScopeKey", "TemplateKey", "Priority", "IsActive", "EffectiveFrom", "EffectiveTo",
    ]);

    const rmaCase = byTitle("TSS_TicketCommunicationThreads").fields.find((field: any) => field.internalName === "RmaCaseId");
    expect(rmaCase).toMatchObject({ required: false, indexed: true, lookupListTitle: "TSS_RMACases", lookupField: "Title" });
    expect(byTitle("TSS_TicketCommunicationMessages").fields.find((field: any) => field.internalName === "ThreadId"))
      .toMatchObject({ lookupListTitle: "TSS_TicketCommunicationThreads", lookupField: "ThreadKey" });
    expect(byTitle("TSS_TicketCommunicationThreads").fields.find((field: any) => field.internalName === "Status").choices)
      .toEqual(["Draft", "Active", "Closed", "Error"]);
    expect(byTitle("TSS_TicketCommunicationMessages").fields.find((field: any) => field.internalName === "DeliveryStatus").choices)
      .toEqual(["Received", "Pending", "Processing", "Sent", "Failed", "DeadLetter"]);
  });

  it("does not add reverse links, full bodies, binary data or guessed production profiles", () => {
    const fields = migration.SCHEMA_CONTRACT.lists.flatMap((list: any) => list.fields.map((item: any) => item.internalName));
    expect(migration.SCHEMA_CONTRACT.forbiddenAdditiveTargets).toEqual(["TSS_Tickets", "TSS_RMACases", "TSS_RMAEvents"]);
    expect(fields).not.toContain("CommunicationThreadId");
    expect(fields).not.toContain("BodyHtml");
    expect(fields).not.toContain("BodyContent");
    expect(fields).not.toContain("AttachmentContent");
    expect(migration.SCHEMA_CONTRACT).not.toHaveProperty("seedData");
  });
});

describe("TKT Communication schema planning and execution guard", () => {
  it("is a no-op for a matching schema", () => {
    const plan = migration.buildMigrationPlan(matchingSchema());
    expect(plan).toEqual({ listsToCreate: [], fieldsToCreate: [], fieldsToUpdate: [], listSettingsToUpdate: [], choicesToExtend: [], foldersToCreate: [], conflicts: [] });
    expect(migration.isPlanEmpty(plan)).toBe(true);
  });

  it("preserves existing choices while extending ActivityType and domain choices", () => {
    const schema = matchingSchema();
    const activities = schema.lists.find((list: any) => list.title === "TSS_TicketActivities");
    activities.fields[0].choices = ["Worklog", "Status", "CustomTenantValue"];
    const threads = schema.lists.find((list: any) => list.title === "TSS_TicketCommunicationThreads");
    threads.fields.find((field: any) => field.internalName === "Status").choices = ["Draft", "CustomStatus"];

    const plan = migration.buildMigrationPlan(schema);
    expect(plan.choicesToExtend).toEqual(expect.arrayContaining([
      expect.objectContaining({ listTitle: "TSS_TicketActivities", values: ["Worklog", "Status", "CustomTenantValue", "Communication"] }),
      expect.objectContaining({ listTitle: "TSS_TicketCommunicationThreads", values: ["Draft", "CustomStatus", "Active", "Closed", "Error"] }),
    ]));
  });

  it("fails closed on incompatible type, lookup target and missing prerequisites", () => {
    const schema = matchingSchema();
    schema.lists = schema.lists.filter((list: any) => list.title !== "TSS_RMACases");
    const messages = schema.lists.find((list: any) => list.title === "TSS_TicketCommunicationMessages");
    messages.fields.find((field: any) => field.internalName === "Subject").typeAsString = "Note";
    messages.fields.find((field: any) => field.internalName === "ThreadId").lookupListId = ids.TSS_Vendor;

    expect(migration.buildMigrationPlan(schema).conflicts).toEqual(expect.arrayContaining([
      expect.objectContaining({ listTitle: "TSS_RMACases", property: "prerequisite" }),
      expect.objectContaining({ fieldName: "Subject", property: "type" }),
      expect.objectContaining({ fieldName: "ThreadId", property: "lookupTarget" }),
    ]));
  });

  it("dry-run performs reads only and apply requires the exact confirmation", async () => {
    const ok = { ok: true, status: 200, text: async () => JSON.stringify({ value: [] }) };
    const fetchImpl = jest.fn(async () => ok);
    const result = await migration.migrateTicketCommunicationSchema({ fetchImpl });
    expect(result).toMatchObject({ applied: false, migrationId: "20260902-tkt-communication-v1" });
    expect(fetchImpl.mock.calls.every((call: any[]) => !call[1] || call[1].method !== "POST")).toBe(true);
    expect(fetchImpl.mock.calls.every((call: any[]) => !String(call[0]).includes("RoleAssignments"))).toBe(true);

    await expect(migration.migrateTicketCommunicationSchema({ apply: true, confirm: "WRONG", fetchImpl }))
      .rejects.toThrow("TKT_COMMUNICATION_SCHEMA_CONFIRMATION_REQUIRED");
    expect(fetchImpl.mock.calls.every((call: any[]) => !call[1] || call[1].method !== "POST")).toBe(true);
  });

  it("follows alternate SharePoint next-link properties when prerequisites are on a later page", async () => {
    const siteUrl = "https://ctinhn.sharepoint.com/sites/TestSite";
    const prerequisiteRows = migration.SCHEMA_CONTRACT.prerequisiteLists.map((title: string, index: number) => ({
      Id: ids[title],
      Title: title,
      BaseTemplate: 100,
      ItemCount: 0,
      EnableVersioning: true,
      EnableAttachments: true,
      RootFolder: { ServerRelativeUrl: `/sites/TestSite/Lists/${title}` },
      page: index,
    }));
    const registryNextUrl = `${siteUrl}/_api/web/lists?page=2`;
    const fetchImpl = jest.fn(async (url: string) => {
      if (url.includes("/web/lists?") && !url.includes("page=2")) {
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ value: [], "odata.nextLink": registryNextUrl }),
        };
      }
      if (url === registryNextUrl) {
        return {
          ok: true,
          status: 200,
          text: async () => JSON.stringify({ d: { results: prerequisiteRows } }),
        };
      }
      const fieldMatch = url.match(/lists\(guid'([^']+)'\)\/fields/);
      if (fieldMatch) {
        const listTitle = Object.keys(ids).find((title) => ids[title] === fieldMatch[1]);
        const fields = listTitle === "TSS_TicketActivities"
          ? [{ InternalName: "ActivityType", TypeAsString: "Choice", Required: true, Indexed: true, EnforceUniqueValues: false, Choices: ["Worklog", "Status"] }]
          : [];
        return { ok: true, status: 200, text: async () => JSON.stringify({ value: fields }) };
      }
      if (url.includes("/web/lists/getbytitle(")) {
        return { ok: false, status: 404, text: async () => "" };
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const result = await migration.migrateTicketCommunicationSchema({ siteUrl, fetchImpl });

    expect(result.plan.conflicts).toEqual([]);
    expect(result.plan.choicesToExtend).toEqual([
      expect.objectContaining({ listTitle: "TSS_TicketActivities", fieldName: "ActivityType", values: ["Worklog", "Status", "Communication"] }),
    ]);
    expect(result.plan.listsToCreate.map((entry: any) => entry.listTitle)).toEqual([
      "TSS_VendorCommunicationProfiles",
      "TSS_TicketCommunicationThreads",
      "TSS_TicketCommunicationMessages",
      "TSS_TicketCommunicationArchive",
    ]);
  });

  it("resolves relevant lists directly when the registry omits them", async () => {
    const siteUrl = "https://ctinhn.sharepoint.com/sites/TestSite";
    const rowsByTitle = new Map(migration.SCHEMA_CONTRACT.prerequisiteLists.map((title: string) => [title, {
      Id: ids[title],
      Title: title,
      BaseTemplate: 100,
      ItemCount: 0,
      EnableVersioning: true,
      EnableAttachments: true,
      RootFolder: { ServerRelativeUrl: `/sites/TestSite/Lists/${title}` },
    }]));
    const fetchImpl = jest.fn(async (url: string) => {
      if (url.includes("/web/lists?") || url.includes("/web/lists/getbytitle(")) {
        const titleMatch = url.match(/getbytitle\('([^']+)'\)/);
        if (!titleMatch) return { ok: true, status: 200, text: async () => JSON.stringify({ value: [] }) };
        const row = rowsByTitle.get(titleMatch[1]);
        return row
          ? { ok: true, status: 200, text: async () => JSON.stringify(row) }
          : { ok: false, status: 404, text: async () => "" };
      }
      const fieldMatch = url.match(/lists\(guid'([^']+)'\)\/fields/);
      if (fieldMatch) {
        const listTitle = Object.keys(ids).find((title) => ids[title] === fieldMatch[1]);
        const fields = listTitle === "TSS_TicketActivities"
          ? [{ InternalName: "ActivityType", TypeAsString: "Choice", Required: true, Indexed: true, EnforceUniqueValues: false, Choices: ["Worklog", "Status"] }]
          : [];
        return { ok: true, status: 200, text: async () => JSON.stringify({ value: fields }) };
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const result = await migration.migrateTicketCommunicationSchema({ siteUrl, fetchImpl });

    expect(result.plan.conflicts).toEqual([]);
    expect(result.plan.choicesToExtend).toEqual([
      expect.objectContaining({ listTitle: "TSS_TicketActivities", fieldName: "ActivityType", values: ["Worklog", "Status", "Communication"] }),
    ]);
  });

  it("audit returns schema metadata without item content", async () => {
    const result = await audit.auditTicketCommunicationSchema({ client: { readSchema: async () => matchingSchema() } });
    expect(result.plan.conflicts).toEqual([]);
    expect(result.lists[0]).toEqual(expect.objectContaining({ id: expect.any(String), fields: expect.any(Array), permissions: expect.any(Array) }));
    expect(JSON.stringify(result)).not.toContain("messageBody");
    expect(JSON.stringify(result)).not.toContain("RecipientsJson\":\"");
  });

  it("runs the audit in a browser after the migration script is loaded", async () => {
    const browser: any = {};
    loadBrowserScript(require.resolve("../../../../.docs/knowledge/sharepoint/TKT/communication/migrate-tkt-communication-schema.js"), browser);
    loadBrowserScript(require.resolve("../../../../.docs/knowledge/sharepoint/TKT/communication/audit-tkt-communication-schema.js"), browser);

    const result = await browser.auditTicketCommunicationSchema({ client: { readSchema: async () => matchingSchema() } });

    expect(result.auditId).toBe("20260902-tkt-communication-v1-audit");
    expect(result.plan).toEqual({ listsToCreate: [], fieldsToCreate: [], fieldsToUpdate: [], listSettingsToUpdate: [], choicesToExtend: [], foldersToCreate: [], conflicts: [] });
  });
});

const helper = require("../../../.docs/knowledge/sharepoint/TestSite/clone-ho-tro-ky-thuat-to-testsite.js");

const okResponse = (body: unknown, headers: Record<string, string> = {}) => ({
  ok: true,
  status: 200,
  headers: { get: (name: string) => headers[name] || headers[name.toLowerCase()] || null },
  text: async () => JSON.stringify(body),
  arrayBuffer: async () => new TextEncoder().encode("attachment").buffer
});

const errorResponse = (status: number, body: unknown, headers: Record<string, string> = {}) => ({
  ok: false,
  status,
  headers: { get: (name: string) => headers[name] || headers[name.toLowerCase()] || null },
  text: async () => JSON.stringify(body)
});

const customerList = {
  id: "customers",
  title: "TSS_Customers",
  baseTemplate: 100,
  hidden: false,
  enableAttachments: true,
  entityType: "SP.Data.TSS_CustomersListItem",
  fields: [
    { internalName: "Title", typeAsString: "Text", fromBaseType: true, hidden: false, readOnly: false },
    { internalName: "CustomerCode", typeAsString: "Text", required: true, indexed: true, unique: true, fromBaseType: false, hidden: false, readOnly: false, schemaXml: '<Field Type="Text" Name="CustomerCode" />' },
    { internalName: "Modified", typeAsString: "DateTime", fromBaseType: true, hidden: false, readOnly: true }
  ]
};

describe("TestSite Erp-Staging clone contract", () => {
  test("pins sites, ledger, and dry-run defaults", () => {
    expect(helper.SOURCE_SITE_URL).toBe("https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat");
    expect(helper.TARGET_SITE_URL).toBe("https://ctinhn.sharepoint.com/sites/TestSite");
    expect(helper.LEDGER_LIST_TITLE).toBe("TSS_ErpStagingMigrationMap");
    expect(helper.normalizeOptions({})).toMatchObject({ apply: false, pageSize: 1000, concurrency: 5 });
    expect(helper.normalizeOptions({ pageSize: 9999 })).toMatchObject({ pageSize: 4999 });
    expect(helper.normalizeOptions({ concurrency: 999 })).toMatchObject({ concurrency: 5 });
    expect(helper.sourceKey("customers", 7)).toBe("customers:7");
  });

  test("caps concurrent work at the requested worker count", async () => {
    let active = 0;
    let maxActive = 0;

    await helper.runWithConcurrency([1, 2, 3, 4, 5, 6], 3, async () => {
      active += 1;
      maxActive = Math.max(maxActive, active);
      await new Promise<void>(resolve => setTimeout(resolve, 0));
      active -= 1;
    });

    expect(maxActive).toBe(3);
  });

  test("reports TestSite list item counts without reading list fields or items", async () => {
    const fetchImpl = jest.fn(async (url: string) => {
      if (url.includes("/sites/TestSite/_api/web/lists?")) {
        return okResponse({ value: [
          { Id: "devices", Title: "TSS_Devices", BaseTemplate: 100, Hidden: false, EnableAttachments: true, ItemCount: 7583 },
          { Id: "tickets", Title: "TSS_Tickets", BaseTemplate: 100, Hidden: false, EnableAttachments: true, ItemCount: 0 },
          { Id: "documents", Title: "Documents", BaseTemplate: 101, Hidden: false, EnableAttachments: true, ItemCount: 12 },
        ] });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    const result = await helper.inspectTestSiteData({ fetchImpl, origin: "https://ctinhn.sharepoint.com" });

    expect(result).toMatchObject({ checked: true, stopped: false, reason: null, report: { totalLists: 2, listsWithData: 1, emptyLists: 1, totalItems: 7583 } });
    expect(result.report.lists).toEqual([
      { listTitle: "TSS_Devices", itemCount: 7583, hasData: true },
      { listTitle: "TSS_Tickets", itemCount: 0, hasData: false },
    ]);
    expect(fetchImpl.mock.calls.some((call: any[]) => String(call[0]).includes("/fields?") || String(call[0]).includes("/items?"))).toBe(false);
    expect(fetchImpl.mock.calls.some((call: any[]) => ["POST", "MERGE", "DELETE"].includes(String(call[1] && call[1].method || "GET").toUpperCase()))).toBe(false);
  });

  test("does not report a list as empty when SharePoint omits its ItemCount", async () => {
    const fetchImpl = jest.fn(async () => okResponse({ value: [
      { Id: "devices", Title: "TSS_Devices", BaseTemplate: 100, Hidden: false, EnableAttachments: true },
    ] }));

    const result = await helper.inspectTestSiteData({ fetchImpl, origin: "https://ctinhn.sharepoint.com" });

    expect(result.report).toMatchObject({ totalLists: 1, listsWithData: 0, emptyLists: 0, unknownItemCounts: 1, totalItems: null });
    expect(result.report.lists).toEqual([{ listTitle: "TSS_Devices", itemCount: null, hasData: null }]);
  });

  test("plans schema-only provisioning without reading item data or Ledger", async () => {
    const fetchImpl = jest.fn(async (url: string) => {
      if (url.includes("/sites/ho-tro-ky-thuat/_api/web/lists?") && !url.includes("getbytitle")) {
        return okResponse({ value: [{ Id: "customers", Title: "TSS_Customers", BaseTemplate: 100, Hidden: false, EnableAttachments: true }] });
      }
      if (url.includes("/sites/TestSite/_api/web/lists?") && !url.includes("getbytitle")) return okResponse({ value: [] });
      if (url.includes("/sites/ho-tro-ky-thuat/") && url.includes("/fields?")) {
        return okResponse({ value: [
          { Id: "title", Title: "Title", InternalName: "Title", StaticName: "Title", TypeAsString: "Text", FromBaseType: true, Hidden: false, ReadOnlyField: false },
          { Id: "code", Title: "CustomerCode", InternalName: "CustomerCode", StaticName: "CustomerCode", TypeAsString: "Text", FromBaseType: false, Hidden: false, ReadOnlyField: false, SchemaXml: '<Field Type="Text" Name="CustomerCode" />' },
        ] });
      }
      throw new Error(`Unexpected request: ${url}`);
    });

    const result = await helper.provisionErpStagingSchemaToTestSite({ fetchImpl, origin: "https://ctinhn.sharepoint.com" });

    expect(result).toMatchObject({ applied: false, stopped: false, reason: null, report: { mode: "schema-only" } });
    expect(result.plan.listsToCreate).toContainEqual(expect.objectContaining({ title: "TSS_Customers" }));
    expect(result.plan.ledgerToCreate).toBe(false);
    expect(fetchImpl.mock.calls.some((call: any[]) => String(call[0]).includes("/items?") || String(call[0]).includes("TSS_ErpStagingMigrationMap"))).toBe(false);
    expect(fetchImpl.mock.calls.some((call: any[]) => ["POST", "MERGE", "DELETE"].includes(String(call[1] && call[1].method || "GET").toUpperCase()))).toBe(false);
  });

  test("blocks new child rows that reference an explicitly excluded source list", () => {
    const projects = { id: "projects", title: "TSS_Projects", itemCount: 43, fields: [] as Array<Record<string, unknown>> };
    const mappings = {
      id: "project-sla-mappings",
      title: "TSS_ProjectSLAMappings",
      itemCount: 1,
      fields: [{ internalName: "ProjectId", typeAsString: "Lookup", lookupListId: "projects" }]
    };
    const severities = { id: "severities", title: "TSS_Severity", itemCount: 1, fields: [] as Array<Record<string, unknown>> };
    const itemsByList = new Map([
      [mappings.id, [{ Id: 91, ProjectId: { Id: 7 } }]],
      [severities.id, [{ Id: 1, Title: "High" }]],
    ]);

    const subset = helper.buildDataMigrationSubset([projects, mappings, severities], itemsByList, new Map());

    expect(subset.excludedLists).toContainEqual(expect.objectContaining({ listTitle: "TSS_Projects", reason: "explicit-exclusion" }));
    expect(subset.blockedLists).toContainEqual(expect.objectContaining({
      listTitle: "TSS_ProjectSLAMappings",
      dependencies: [expect.objectContaining({ internalName: "ProjectId", sourceListTitle: "TSS_Projects", affectedItemCount: 1, sampleSourceItemIds: [91] })]
    }));
    expect(subset.migratableLists.map((list: { title: string }) => list.title)).toEqual(["TSS_Severity"]);
  });

  test("blocks new child rows when their lookup source item cannot be mapped", () => {
    const tickets = { id: "tickets", title: "TSS_Tickets", itemCount: 0, fields: [] as Array<Record<string, unknown>> };
    const participants = {
      id: "participants",
      title: "TSS_TicketParticipants",
      itemCount: 1,
      fields: [{ internalName: "TicketId", typeAsString: "Lookup", lookupListId: "tickets" }]
    };
    const subset = helper.buildDataMigrationSubset(
      [tickets, participants],
      new Map([[participants.id, [{ Id: 5, TicketId: { Id: 99 } }]]]),
      new Map()
    );

    expect(subset.blockedLists).toContainEqual(expect.objectContaining({
      listTitle: "TSS_TicketParticipants",
      dependencies: [expect.objectContaining({ internalName: "TicketId", sourceListTitle: "TSS_Tickets", reason: "source-item-unavailable", affectedItemCount: 1 })]
    }));
  });

  test("plans the other-data migration without reading or auditing excluded device data", async () => {
    const baseFields = [{ Id: "title", Title: "Title", InternalName: "Title", StaticName: "Title", TypeAsString: "Text", FromBaseType: true, Hidden: false, ReadOnlyField: false }];
    const fetchImpl = jest.fn(async (url: string) => {
      if (url.includes("/sites/ho-tro-ky-thuat/_api/web/lists?") && !url.includes("getbytitle")) {
        return okResponse({ value: [
          { Id: "customers", Title: "TSS_Customers", BaseTemplate: 100, Hidden: false, EnableAttachments: true, ItemCount: 17 },
          { Id: "devices", Title: "TSS_Devices", BaseTemplate: 100, Hidden: false, EnableAttachments: true, ItemCount: 37767 },
          { Id: "severities", Title: "TSS_Severity", BaseTemplate: 100, Hidden: false, EnableAttachments: true, ItemCount: 1 },
        ] });
      }
      if (url.includes("/sites/TestSite/_api/web/lists?") && !url.includes("getbytitle")) {
        return okResponse({ value: [
          { Id: "target-customers", Title: "TSS_Customers", BaseTemplate: 100, Hidden: false, EnableAttachments: true, ItemCount: 17 },
          { Id: "target-devices", Title: "TSS_Devices", BaseTemplate: 100, Hidden: false, EnableAttachments: true, ItemCount: 10522 },
          { Id: "target-severities", Title: "TSS_Severity", BaseTemplate: 100, Hidden: false, EnableAttachments: true, ItemCount: 0 },
          { Id: "ledger", Title: "TSS_ErpStagingMigrationMap", BaseTemplate: 100, Hidden: true, EnableAttachments: false, ItemCount: 0 },
        ] });
      }
      if (url.includes("/fields?")) return okResponse({ value: baseFields });
      if (url.includes("TSS_ErpStagingMigrationMap") && url.includes("/items?")) return okResponse({ value: [] });
      if (url.includes("/sites/ho-tro-ky-thuat/") && url.includes("TSS_Severity") && url.includes("/items?")) return okResponse({ value: [{ Id: 1, Title: "High", Attachments: false }] });
      if (url.includes("/sites/TestSite/") && url.includes("TSS_Severity") && url.includes("/items?$select=Id")) return okResponse({ value: [] });
      throw new Error(`Unexpected request: ${url}`);
    });

    const result = await helper.migrateDataExceptDevicesProjectsCustomersToTestSite({ fetchImpl, origin: "https://ctinhn.sharepoint.com" });

    expect(result).toMatchObject({ applied: false, stopped: false, reason: null, report: { mode: "data-excluding-devices-projects-customers", ledgerAudit: [] } });
    expect(result.plan.excludedLists).toEqual(expect.arrayContaining([
      expect.objectContaining({ listTitle: "TSS_Customers" }),
      expect.objectContaining({ listTitle: "TSS_Devices" }),
    ]));
    expect(result.plan.itemPlans).toEqual([{ listTitle: "TSS_Severity", sourceItemCount: 1, itemsRead: 1, itemsToCreate: 1, itemsToSkip: 0, resume: 0 }]);
    expect(fetchImpl.mock.calls.some((call: any[]) => String(call[0]).includes("TSS_Devices") && String(call[0]).includes("/items?"))).toBe(false);
    expect(fetchImpl.mock.calls.some((call: any[]) => String(call[0]).includes("TSS_Customers") && String(call[0]).includes("/items?"))).toBe(false);
  });

  test("accepts the nometadata request-digest response shape before a target mutation", async () => {
    const fetchImpl = jest.fn(async (url: string) => url.includes("contextinfo")
      ? okResponse({ FormDigestValue: "digest-value", FormDigestTimeoutSeconds: 1200 })
      : okResponse({ Id: 19 }));
    const client = helper.createSharePointClient({ fetchImpl });

    await expect(client.targetPost("https://ctinhn.sharepoint.com/sites/TestSite/_api/web/lists", { Title: "TSS_Test" })).resolves.toEqual({ Id: 19 });

    const requests = fetchImpl.mock.calls as unknown as Array<[string, { headers: Record<string, string> }]>;
    expect(requests[0]![0]).toContain("contextinfo");
    expect(requests[1]![1].headers["X-RequestDigest"]).toBe("digest-value");
  });
});

describe("TestSite Erp-Staging clone planning", () => {
  test("follows paged source registries and filters only visible TSS generic lists", async () => {
    const sourceRegistryUrl = "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat/_api/web/lists?page=2";
    const fetchImpl = jest.fn(async (url: string) => {
      if (url.includes("/_api/web/lists?") && !url.includes("page=2")) {
        return okResponse({
          value: [
            { Id: "customers", Title: "TSS_Customers", BaseTemplate: 100, Hidden: false, EnableAttachments: true },
            { Id: "docs", Title: "Documents", BaseTemplate: 101, Hidden: false }
          ],
          "@odata.nextLink": sourceRegistryUrl
        });
      }
      return okResponse({ value: [{ Id: "hidden", Title: "TSS_Hidden", BaseTemplate: 100, Hidden: true }] });
    });

    const lists = await helper.readSourceRegistry(helper.createSharePointClient({ fetchImpl }));

    expect(lists).toEqual([expect.objectContaining({ id: "customers", title: "TSS_Customers", baseTemplate: 100 })]);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  test("follows both SharePoint continuation property names", async () => {
    const modernRequest = jest.fn(async (url: string) => url === "first"
      ? { value: [{ Id: 1 }], "@odata.nextLink": "second" }
      : { value: [{ Id: 2 }] });
    const legacyRequest = jest.fn(async (url: string) => url === "first"
      ? { value: [{ Id: 1 }], "odata.nextLink": "second" }
      : { value: [{ Id: 2 }] });

    await expect(helper.readPaged(modernRequest, "first")).resolves.toEqual([{ Id: 1 }, { Id: 2 }]);
    await expect(helper.readPaged(legacyRequest, "first")).resolves.toEqual([{ Id: 1 }, { Id: 2 }]);
  });

  test("rewrites source lookup GUID to the matching target list GUID", () => {
    const xml = '<Field Type="Lookup" Name="CustomerId" List="{source-customers}" ShowField="CustomerCode" />';

    expect(helper.transformLookupSchemaXml(xml, new Map([["source-customers", "target-customers"]])))
      .toContain('List="{target-customers}"');
  });

  test("keeps the SharePoint UserInfo target when provisioning a Person field", () => {
    const schemaXml = '<Field Type="User" Name="Owner" List="UserInfo" UserSelectionMode="PeopleOnly" />';

    expect(helper.buildFieldSchemaXml({ typeAsString: "User", lookupListId: "userinfo", schemaXml }, new Map()))
      .toBe(schemaXml);
  });

  test("plans missing lists and business fields without system fields", () => {
    const plan = helper.buildProvisionPlan({ lists: [customerList] }, { lists: [] });

    expect(plan.listsToCreate).toEqual([customerList]);
    expect(plan.fieldsToCreate).toEqual([expect.objectContaining({ listTitle: "TSS_Customers", field: expect.objectContaining({ internalName: "CustomerCode" }) })]);
    expect(plan.fieldsToCreate.some((entry: { field: { internalName: string } }) => entry.field.internalName === "Modified")).toBe(false);
    expect(plan.ledgerToCreate).toBe(true);
  });

  test("reports incompatible target field rather than planning a replacement", () => {
    const target = {
      ...customerList,
      fields: [{ internalName: "CustomerCode", typeAsString: "Number", fromBaseType: false, hidden: false, readOnly: false }]
    };

    const plan = helper.buildProvisionPlan({ lists: [customerList] }, { lists: [target] });

    expect(plan.conflicts).toContainEqual(expect.objectContaining({ listTitle: "TSS_Customers", internalName: "CustomerCode", reason: "type" }));
  });

  test("reports a different existing lookup target or constraint as a schema conflict", () => {
    expect(helper.fieldConflict(
      { typeAsString: "Lookup", required: false, indexed: false, unique: false, lookupListId: "source-customers" },
      { typeAsString: "Lookup", required: false, indexed: false, unique: false, lookupListId: "wrong-target" },
      new Map([["source-customers", "target-customers"]])
    )).toBe("lookup-target");
    expect(helper.fieldConflict(
      { typeAsString: "Text", required: true, indexed: true, unique: true },
      { typeAsString: "Text", required: false, indexed: true, unique: true },
      new Map()
    )).toBe("required");
  });

  test("only applies field constraints that need enabling", () => {
    expect(helper.buildFieldConstraintUpdates({ indexed: false, unique: false, required: false })).toEqual({});
    expect(helper.buildFieldConstraintUpdates({ indexed: false, unique: true, required: true })).toEqual({ Indexed: true, EnforceUniqueValues: true, Required: true });
  });
});

describe("TestSite Erp-Staging clone data mapping", () => {
  test("keeps scalar fields and defers lookup values", () => {
    const payload = helper.buildScalarItemPayload({ Title: "T-1", CustomerId: { Id: 4 }, Active: true }, [
      { internalName: "Title", typeAsString: "Text", fromBaseType: true, hidden: false, readOnly: false },
      { internalName: "CustomerId", typeAsString: "Lookup", fromBaseType: false, hidden: false, readOnly: false },
      { internalName: "Active", typeAsString: "Boolean", fromBaseType: false, hidden: false, readOnly: false }
    ]);

    expect(payload).toEqual({ Title: "T-1", Active: true });
  });

  test("uses JSON arrays for nometadata multi-choice payloads", () => {
    const payload = helper.buildScalarItemPayload({ Title: "T-1", Channels: { results: ["Email", "Portal"] } }, [
      { internalName: "Title", typeAsString: "Text", fromBaseType: true, hidden: false, readOnly: false },
      { internalName: "Channels", typeAsString: "MultiChoice", fromBaseType: false, hidden: false, readOnly: false }
    ]);

    expect(payload).toEqual({ Title: "T-1", Channels: ["Email", "Portal"] });
  });

  test("skips source rows already represented by a ledger mapping", () => {
    const plan = helper.buildDataPlan([{ Id: 7, Title: "T-7" }], new Map([["tickets:7", { targetItemId: 71, status: "AttachmentsComplete" }]]), customerList.fields, "tickets");

    expect(plan.itemsToCreate).toHaveLength(0);
    expect(plan.itemsToSkip).toContainEqual(expect.objectContaining({ sourceKey: "tickets:7" }));
  });

  test("detects target items without Ledger entries and Ledger entries whose target item is missing", async () => {
    const targetCustomerList = { ...customerList, id: "target-customers" };
    const client = { targetGet: jest.fn(async () => ({ value: [{ Id: 71 }, { Id: 72 }] })) };
    const ledger = new Map([
      ["customers:1", { sourceListId: "customers", targetListId: "target-customers", targetItemId: 71 }],
      ["customers:2", { sourceListId: "customers", targetListId: "target-customers", targetItemId: 99 }],
    ]);

    const audit = await helper.auditTargetLedgerConsistency(client, [customerList], new Map([[customerList.title, targetCustomerList]]), ledger, 1000);

    expect(audit).toEqual([expect.objectContaining({
      listTitle: "TSS_Customers",
      targetItemCount: 2,
      ledgerEntryCount: 2,
      untrackedTargetItemIds: [72],
      missingTargetItemIds: [99],
      wrongTargetListMappings: 0,
    })]);
  });

  test("maps a Device orphan to exactly one source serial number before adding Ledger", () => {
    const devices = { id: "devices", title: "TSS_Devices" };
    const sourceItems = [{ Id: 17, SerialNumberNormalized: "SN-17", DeviceCode: "DEV-17" }];
    const targetItems = [{ Id: 4741, SerialNumberNormalized: "sn-17", DeviceCode: "DEV-17" }];

    const plan = helper.buildDeviceOrphanLedgerPlan(devices, sourceItems, targetItems, [4741], new Map());

    expect(plan.issues).toEqual([]);
    expect(plan.mappings).toEqual([{ sourceKey: "devices:17", sourceItemId: 17, targetItemId: 4741, serialNumberNormalized: "sn-17" }]);
  });

  test("refuses to map a Device orphan when its source serial number is ambiguous", () => {
    const devices = { id: "devices", title: "TSS_Devices" };
    const sourceItems = [
      { Id: 17, SerialNumberNormalized: "SN-17", DeviceCode: "DEV-17" },
      { Id: 18, SerialNumberNormalized: "SN-17", DeviceCode: "DEV-18" },
    ];
    const targetItems = [{ Id: 4741, SerialNumberNormalized: "SN-17", DeviceCode: "DEV-17" }];

    const plan = helper.buildDeviceOrphanLedgerPlan(devices, sourceItems, targetItems, [4741], new Map());

    expect(plan.mappings).toEqual([]);
    expect(plan.issues).toEqual([expect.objectContaining({ targetItemId: 4741, reason: "SOURCE_DEVICE_MATCH_NOT_UNIQUE", candidateCount: 2 })]);
  });

  test("orders required lookup dependencies and resolves target user IDs", async () => {
    const tickets = {
      id: "tickets",
      title: "TSS_Tickets",
      fields: [{ internalName: "CustomerId", typeAsString: "Lookup", required: true, lookupListId: "customers" }]
    };
    const ordered = helper.orderListsByRequiredLookup([tickets, customerList]);
    const client = { ensureUser: jest.fn(async () => 91) };
    const payload = await helper.buildRelationPayload({ Owner: { EMail: "engineer@ctin.vn" }, CustomerId: { Id: 4 } }, [
      { internalName: "Owner", typeAsString: "User", required: false },
      { internalName: "CustomerId", typeAsString: "Lookup", required: true, lookupListId: "customers" }
    ], { client, ledger: new Map([["customers:4", { targetItemId: 44 }]]), userIds: new Map() });

    expect(ordered.map((list: { title: string }) => list.title)).toEqual(["TSS_Customers", "TSS_Tickets"]);
    expect(client.ensureUser).toHaveBeenCalledWith("engineer@ctin.vn");
    expect(payload).toEqual({ OwnerId: 91, CustomerIdId: 44 });
  });

  test("uses JSON arrays for nometadata multi-user and multi-lookup payloads", async () => {
    const client = { ensureUser: jest.fn(async (email: string) => email === "one@ctin.vn" ? 91 : 92) };
    const payload = await helper.buildRelationPayload({
      Approvers: { results: [{ EMail: "one@ctin.vn" }, { EMail: "two@ctin.vn" }] },
      SeverityIds: { results: [{ Id: 4 }, { Id: 5 }] }
    }, [
      { internalName: "Approvers", typeAsString: "UserMulti", required: false },
      { internalName: "SeverityIds", typeAsString: "LookupMulti", required: false, lookupListId: "severities" }
    ], { client, ledger: new Map([["severities:4", { targetItemId: 44 }], ["severities:5", { targetItemId: 45 }]]), userIds: new Map() });

    expect(payload).toEqual({ ApproversId: [91, 92], SeverityIdsId: [44, 45] });
  });

  test("shares one ensure-user request across concurrent source rows", async () => {
    const client = { ensureUser: jest.fn(async () => 91) };
    const context = { client, ledger: new Map(), userIds: new Map() };
    const fields = [{ internalName: "Owner", typeAsString: "User", required: false }];
    const item = { Owner: { EMail: "engineer@ctin.vn" } };

    await Promise.all([
      helper.buildRelationPayload(item, fields, context),
      helper.buildRelationPayload(item, fields, context),
    ]);

    expect(client.ensureUser).toHaveBeenCalledTimes(1);
  });

  test("marks fresh rows without attachments or optional relations as complete in the ledger", async () => {
    const statuses: string[] = [];
    const client = {
      targetPost: jest.fn(async (url: string, payload: Record<string, unknown>) => {
        if (url.includes("TSS_ErpStagingMigrationMap")) {
          statuses.push(String(payload.Status));
          return { Id: 91 };
        }
        return { Id: 71 };
      })
    };
    const ledger = new Map();
    const report = { lists: {}, failures: [] as Array<Record<string, unknown>> };

    await helper.copyNewItems(
      client,
      [customerList],
      new Map([[customerList.title, customerList]]),
      new Map([[customerList.id, [{ Id: 7, Title: "Customer One", CustomerCode: "CUS-1", Attachments: false }]]]),
      ledger,
      report,
      5,
    );

    expect(statuses).toEqual(["AttachmentsComplete"]);
    expect(ledger.get("customers:7")).toMatchObject({ status: "AttachmentsComplete" });
  });

  test("rejects a required lookup cycle before item creation", () => {
    const listA = { id: "a", title: "TSS_A", fields: [{ typeAsString: "Lookup", required: true, lookupListId: "b" }] };
    const listB = { id: "b", title: "TSS_B", fields: [{ typeAsString: "Lookup", required: true, lookupListId: "a" }] };

    expect(() => helper.orderListsByRequiredLookup([listA, listB])).toThrow("REQUIRED_LOOKUP_CYCLE");
  });
});

describe("TestSite Erp-Staging clone recovery", () => {
  test("retries a throttled request using Retry-After", async () => {
    const fetchImpl = jest.fn()
      .mockResolvedValueOnce(errorResponse(429, "slow down", { "Retry-After": "0" }))
      .mockResolvedValueOnce(okResponse({ value: [] }));

    await expect(helper.requestWithRetry(fetchImpl, "https://target/_api/web/lists", {}, { sleepImpl: async (): Promise<void> => undefined })).resolves.toEqual({ value: [] });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  test("keeps retrying throttled requests up to five times", async () => {
    let attempts = 0;
    const fetchImpl = jest.fn(async () => {
      attempts += 1;
      return attempts <= 5
        ? errorResponse(429, "slow down", { "Retry-After": "0" })
        : okResponse({ value: [] });
    });

    await expect(helper.requestWithRetry(fetchImpl, "https://target/_api/web/lists", {}, { sleepImpl: async (): Promise<void> => undefined })).resolves.toEqual({ value: [] });
    expect(fetchImpl).toHaveBeenCalledTimes(6);
  });

  test("retries a throttled attachment download before reading its binary body", async () => {
    const fetchImpl = jest.fn()
      .mockResolvedValueOnce(errorResponse(503, "temporarily unavailable", { "Retry-After": "0" }))
      .mockResolvedValueOnce(okResponse({ value: [] }));

    await expect(helper.requestBinaryWithRetry(fetchImpl, "https://target/file", {}, { sleepImpl: async (): Promise<void> => undefined }))
      .resolves.toBeInstanceOf(ArrayBuffer);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  test("copies only missing attachments and reports completion after uploads", async () => {
    const client = {
      sourceGet: jest.fn(async () => ({ value: [{ FileName: "a.txt", ServerRelativeUrl: "/sites/ho-tro-ky-thuat/a.txt" }, { FileName: "b.txt", ServerRelativeUrl: "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat/b.txt" }] })),
      targetGet: jest.fn(async () => ({ value: [{ FileName: "a.txt", ServerRelativeUrl: "/sites/TestSite/a.txt" }] })),
      sourceBinary: jest.fn(async () => new TextEncoder().encode("binary").buffer),
      targetPost: jest.fn(async () => undefined)
    };

    const result = await helper.copyAttachments({ listTitle: "TSS_Customers", sourceItemId: 7 }, client, { targetItemId: 71 });

    expect(result).toMatchObject({ copied: 1, status: "AttachmentsComplete", fingerprint: "a.txt|b.txt" });
    expect(client.sourceBinary).toHaveBeenCalledWith("https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat/b.txt");
    expect(client.targetPost).toHaveBeenCalledTimes(1);
  });

  test("does not query attachment endpoints for a source row marked Attachments=false", async () => {
    const sourceGet = jest.fn(async () => { throw new Error("Attachment endpoint should not be queried"); });
    const client = {
      sourceGet,
      targetPost: jest.fn(async () => undefined)
    };
    const ledger = new Map([["customers:7", { ledgerItemId: 17, targetItemId: 71, status: "Created" }]]);
    const report = { lists: { TSS_Customers: { listsCreated: 0, fieldsCreated: 0, itemsCreated: 0, itemsSkipped: 0, attachmentsCopied: 0, failures: 0 } }, failures: [] as Array<Record<string, unknown>> };

    await helper.copyAllAttachments(
      client,
      [customerList],
      new Map([[customerList.id, [{ Id: 7, Attachments: false }]]]),
      ledger,
      report,
      5,
    );

    expect(sourceGet).not.toHaveBeenCalled();
    expect(client.targetPost).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({ Status: "AttachmentsComplete" }), expect.anything());
    expect(ledger.get("customers:7")).toMatchObject({ status: "AttachmentsComplete" });
  });
});

describe("TestSite Erp-Staging clone dry-run", () => {
  test("returns a full create plan without mutation", async () => {
    const fetchImpl = jest.fn(async (url: string) => {
      if (url.includes("/sites/ho-tro-ky-thuat/_api/web/lists?") && !url.includes("getbytitle")) {
        return okResponse({ value: [{ Id: "customers", Title: "TSS_Customers", BaseTemplate: 100, Hidden: false, EnableAttachments: true }] });
      }
      if (url.includes("/sites/TestSite/_api/web/lists?") && !url.includes("getbytitle")) return okResponse({ value: [] });
      if (url.includes("/sites/ho-tro-ky-thuat/") && url.includes("/fields?")) {
        return okResponse({ value: [
          { Id: "title", Title: "Title", InternalName: "Title", StaticName: "Title", TypeAsString: "Text", FromBaseType: true, Hidden: false, ReadOnlyField: false },
          { Id: "code", Title: "CustomerCode", InternalName: "CustomerCode", StaticName: "CustomerCode", TypeAsString: "Text", FromBaseType: false, Hidden: false, ReadOnlyField: false, Required: true, SchemaXml: '<Field Type="Text" Name="CustomerCode" />' }
        ] });
      }
      if (url.includes("/sites/ho-tro-ky-thuat/") && url.includes("/items?")) return okResponse({ value: [{ Id: 1, Title: "Customer One", CustomerCode: "CUS-1", Attachments: false }] });
      throw new Error(`Unexpected request: ${url}`);
    });

    const result = await helper.cloneErpStagingToTestSite({ fetchImpl, origin: "https://ctinhn.sharepoint.com" });

    expect(result.applied).toBe(false);
    expect(result.plan.listsToCreate).toContainEqual(expect.objectContaining({ title: "TSS_Customers" }));
    expect(fetchImpl.mock.calls.some((call: any[]) => ["POST", "MERGE", "DELETE"].includes(String(call[1] && call[1].method || "GET").toUpperCase()))).toBe(false);
  });

  test("stops before mutation when the fetched source rows do not match ItemCount", async () => {
    const fetchImpl = jest.fn(async (url: string) => {
      if (url.includes("/sites/ho-tro-ky-thuat/_api/web/lists?") && !url.includes("getbytitle")) {
        return okResponse({ value: [{ Id: "customers", Title: "TSS_Customers", BaseTemplate: 100, Hidden: false, EnableAttachments: true, ItemCount: 2 }] });
      }
      if (url.includes("/sites/TestSite/_api/web/lists?") && !url.includes("getbytitle")) return okResponse({ value: [] });
      if (url.includes("/sites/ho-tro-ky-thuat/") && url.includes("/fields?")) {
        return okResponse({ value: [
          { Id: "title", Title: "Title", InternalName: "Title", StaticName: "Title", TypeAsString: "Text", FromBaseType: true, Hidden: false, ReadOnlyField: false },
          { Id: "code", Title: "CustomerCode", InternalName: "CustomerCode", StaticName: "CustomerCode", TypeAsString: "Text", FromBaseType: false, Hidden: false, ReadOnlyField: false, Required: true, SchemaXml: '<Field Type="Text" Name="CustomerCode" />' }
        ] });
      }
      if (url.includes("/sites/ho-tro-ky-thuat/") && url.includes("/items?")) return okResponse({ value: [{ Id: 1, Title: "Customer One", CustomerCode: "CUS-1", Attachments: false }] });
      throw new Error(`Unexpected request: ${url}`);
    });

    const result = await helper.cloneErpStagingToTestSite({ fetchImpl, origin: "https://ctinhn.sharepoint.com" });

    expect(result).toMatchObject({ applied: false, stopped: true, reason: "source-item-count-mismatch" });
    expect(result.report.warnings).toContain("SOURCE_ITEM_COUNT_MISMATCH:TSS_Customers:expected=2:read=1");
    expect(fetchImpl.mock.calls.some((call: any[]) => ["POST", "MERGE", "DELETE"].includes(String(call[1] && call[1].method || "GET").toUpperCase()))).toBe(false);
  });

  test("blocks resume before reading source items when target data and Ledger disagree", async () => {
    const sourceFields = [
      { Id: "title", Title: "Title", InternalName: "Title", StaticName: "Title", TypeAsString: "Text", FromBaseType: true, Hidden: false, ReadOnlyField: false },
      { Id: "code", Title: "CustomerCode", InternalName: "CustomerCode", StaticName: "CustomerCode", TypeAsString: "Text", FromBaseType: false, Hidden: false, ReadOnlyField: false, Required: true, SchemaXml: '<Field Type="Text" Name="CustomerCode" />' },
    ];
    const fetchImpl = jest.fn(async (url: string) => {
      if (url.includes("/sites/ho-tro-ky-thuat/_api/web/lists?") && !url.includes("getbytitle")) {
        return okResponse({ value: [{ Id: "customers", Title: "TSS_Customers", BaseTemplate: 100, Hidden: false, EnableAttachments: true, ItemCount: 1 }] });
      }
      if (url.includes("/sites/TestSite/_api/web/lists?") && !url.includes("getbytitle")) {
        return okResponse({ value: [
          { Id: "target-customers", Title: "TSS_Customers", BaseTemplate: 100, Hidden: false, EnableAttachments: true },
          { Id: "ledger", Title: "TSS_ErpStagingMigrationMap", BaseTemplate: 100, Hidden: true, EnableAttachments: false },
        ] });
      }
      if (url.includes("/sites/ho-tro-ky-thuat/") && url.includes("/fields?")) return okResponse({ value: sourceFields });
      if (url.includes("/sites/TestSite/") && url.includes("TSS_Customers") && url.includes("/fields?")) return okResponse({ value: sourceFields });
      if (url.includes("/sites/TestSite/") && url.includes("TSS_ErpStagingMigrationMap") && url.includes("/fields?")) return okResponse({ value: [] });
      if (url.includes("TSS_ErpStagingMigrationMap") && url.includes("/items?$select=Id,SourceKey")) {
        return okResponse({ value: [{ Id: 1, SourceKey: "customers:1", SourceListId: "customers", SourceItemId: 1, TargetListId: "target-customers", TargetItemId: 71, Status: "AttachmentsComplete" }] });
      }
      if (url.includes("/sites/TestSite/") && url.includes("TSS_Customers") && url.includes("/items?$select=Id")) return okResponse({ value: [{ Id: 71 }, { Id: 72 }] });
      throw new Error(`Unexpected request: ${url}`);
    });

    const result = await helper.cloneErpStagingToTestSite({ fetchImpl, origin: "https://ctinhn.sharepoint.com" });

    expect(result).toMatchObject({ applied: false, stopped: true, reason: "target-ledger-mismatch" });
    expect(result.report.warnings).toContain("TARGET_LEDGER_MISMATCH:1");
    expect(result.plan.ledgerAudit).toContainEqual(expect.objectContaining({ listTitle: "TSS_Customers", untrackedTargetItemIds: [72] }));
    expect(fetchImpl.mock.calls.some((call: any[]) => String(call[0]).includes("/sites/ho-tro-ky-thuat/") && String(call[0]).includes("/items?"))).toBe(false);
    expect(fetchImpl.mock.calls.some((call: any[]) => ["POST", "MERGE", "DELETE"].includes(String(call[1] && call[1].method || "GET").toUpperCase()))).toBe(false);
  });
});

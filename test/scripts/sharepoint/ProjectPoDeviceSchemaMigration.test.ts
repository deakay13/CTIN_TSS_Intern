const migration = require("../../../scripts/sharepoint/migrate-project-po-device-schema.js");

const field = (InternalName: string, TypeAsString: string, overrides: Record<string, unknown> = {}) => ({
  InternalName,
  TypeAsString,
  Required: false,
  Indexed: false,
  EnforceUniqueValues: false,
  ...overrides,
});

describe("project PO device schema migration", () => {
  it("writes LookupMulti values as an array for OData nometadata requests", () => {
    expect(migration.lookupMultiPayload(["1", 2])).toEqual([1, 2]);
  });

  it("plans the scoped PO fields and junction list from an empty compatible schema", () => {
    const plan = migration.buildProjectPoDeviceSchemaPlan({
      TSS_ProjectPOs: [field("POCode", "Text")],
      TSS_ProjectPODevices: undefined,
    });

    expect(plan).toEqual(expect.arrayContaining([
      expect.objectContaining({ action: "ensureField", list: "TSS_ProjectPOs", internalName: "ProjectId", required: false }),
      expect.objectContaining({ action: "ensureList", list: "TSS_ProjectPODevices" }),
      expect.objectContaining({ action: "ensureFieldSettings", list: "TSS_ProjectPODevices", internalName: "Title", required: false }),
      expect.objectContaining({
        action: "ensureField",
        list: "TSS_ProjectPOs",
        internalName: "ProjectPOKey",
        type: "Text",
        indexed: true,
        unique: false,
      }),
      expect.objectContaining({
        action: "ensureField",
        list: "TSS_ProjectPODevices",
        internalName: "ProjectPODeviceKey",
        type: "Text",
        indexed: true,
        unique: true,
      }),
    ]));

    const backfillIndex = plan.findIndex((operation: any) => operation.action === "backfillProjectPos");
    const finalizeIndex = plan.findIndex((operation: any) =>
      operation.action === "ensureFieldSettings" && operation.internalName === "ProjectId" && operation.required === true,
    );
    expect(backfillIndex).toBeGreaterThan(-1);
    expect(finalizeIndex).toBeGreaterThan(backfillIndex);
    expect(plan.slice(finalizeIndex)).toContainEqual(expect.objectContaining({
      action: "ensureFieldSettings",
      internalName: "ProjectPOKey",
      required: true,
      indexed: true,
      unique: true,
    }));
  });

  it("returns no operations when every list and field is compatible", () => {
    const schema = migration.expectedSchema();
    expect(migration.buildProjectPoDeviceSchemaPlan(schema)).toEqual([]);
  });

  it("indexes the junction DeviceId lookup used by Ticket serial resolution", () => {
    const schema = migration.expectedSchema();
    schema.TSS_ProjectPODevices = schema.TSS_ProjectPODevices.map((item: Record<string, unknown>) =>
      item.InternalName === "DeviceId" ? { ...item, Indexed: false } : item,
    );

    expect(migration.buildProjectPoDeviceSchemaPlan(schema)).toContainEqual(expect.objectContaining({
      action: "ensureFieldSettings",
      list: "TSS_ProjectPODevices",
      internalName: "DeviceId",
      indexed: true,
    }));
  });

  it("rejects an incompatible existing field instead of changing its type", () => {
    const schema = migration.expectedSchema();
    schema.TSS_ProjectPOs = schema.TSS_ProjectPOs.map((item: Record<string, unknown>) =>
      item.InternalName === "ProjectId" ? { ...item, TypeAsString: "Text" } : item,
    );

    expect(() => migration.buildProjectPoDeviceSchemaPlan(schema)).toThrow("TSS_ProjectPOs.ProjectId");
  });

  it("accepts the legacy text Status field and replaces POCode uniqueness with ProjectPOKey", () => {
    const plan = migration.buildProjectPoDeviceSchemaPlan({
      TSS_ProjectPOs: [
        field("POCode", "Text", { Required: true, Indexed: true, EnforceUniqueValues: true }),
        field("Status", "Text", { Required: true, Indexed: true }),
      ],
      TSS_ProjectPODevices: undefined,
    });

    expect(plan).toContainEqual(expect.objectContaining({
      action: "ensureFieldSettings",
      list: "TSS_ProjectPOs",
      internalName: "POCode",
      indexed: true,
      unique: false,
    }));
    expect(plan).not.toContainEqual(expect.objectContaining({ internalName: "Status" }));
  });

  it("keeps the default execution read-only", async () => {
    const client = {
      getSchema: jest.fn().mockResolvedValue({
        TSS_ProjectPOs: [field("POCode", "Text")],
        TSS_ProjectPODevices: undefined,
      }),
      applyOperation: jest.fn(),
    };

    const result = await migration.migrateProjectPoDeviceSchema({ client });

    expect(result.applied).toBe(false);
    expect(result.plan.length).toBeGreaterThan(0);
    expect(client.applyOperation).not.toHaveBeenCalled();
  });

  it("blocks browser execution on the wrong SharePoint site", () => {
    expect(() => migration.createBrowserClient({
      siteUrl: "https://ctinhn.sharepoint.com/sites/wrong-site",
      fetchImpl: jest.fn(),
    })).toThrow("Wrong SharePoint site");
  });

  it.each([
    "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat",
    "https://ctinhn.sharepoint.com/sites/TestSite",
  ])("allows browser execution on %s", siteUrl => {
    expect(() => migration.createBrowserClient({ siteUrl, fetchImpl: jest.fn() })).not.toThrow();
  });
});

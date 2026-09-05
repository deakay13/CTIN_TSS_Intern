import * as path from "path";

const helperPath = path.join(
  process.cwd(),
  ".docs",
  "knowledge",
  "sharepoint",
  "full-schema",
  "inspect-ho-tro-ky-thuat-all-schema.js"
);

const SITE_URL = "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat";

const okJson = (body: unknown) => ({
  ok: true,
  status: 200,
  statusText: "OK",
  json: async () => body,
  text: async () => JSON.stringify(body)
});

const errorJson = (status: number, body: unknown) => ({
  ok: false,
  status,
  statusText: "Error",
  json: async () => body,
  text: async () => JSON.stringify(body)
});

const loadInspector = () => {
  jest.resetModules();
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  return require(helperPath);
};

const makeList = (id: string, title: string, baseTemplate = 100) => ({
  Id: id,
  Title: title,
  EntityTypeName: `${title}List`,
  ListItemEntityTypeFullName: `SP.Data.${title}ListItem`,
  Hidden: false,
  BaseTemplate: baseTemplate,
  ItemCount: 3,
  RootFolder: {
    Name: title,
    ServerRelativeUrl: `/sites/ho-tro-ky-thuat/${title}`
  }
});

describe("inspectHoTroKyThuatAllSchema", () => {
  test("follows paged registries and fields, preserves choices and resolves lookup titles", async () => {
    const inspector = loadInspector();
    const customersId = "{11111111-1111-1111-1111-111111111111}";
    const ticketsId = "{22222222-2222-2222-2222-222222222222}";
    const fetchedUrls: string[] = [];
    const fetchImpl = jest.fn(async (url: string) => {
      fetchedUrls.push(url);
      if (url.includes("/_api/web/lists?") && !url.includes("page=2")) {
        return okJson({
          value: [makeList(customersId, "Customers")],
          "@odata.nextLink": `${SITE_URL}/_api/web/lists?page=2`
        });
      }
      if (url.endsWith("/_api/web/lists?page=2")) {
        return okJson({ value: [makeList(ticketsId, "Tickets", 101)] });
      }
      if (url.includes("11111111-1111-1111-1111-111111111111") && !url.includes("field-page=2")) {
        return okJson({
          value: [{ Id: "c1", Title: "Title", InternalName: "Title", StaticName: "Title", TypeAsString: "Text", FieldTypeKind: 2 }],
          "@odata.nextLink": `${SITE_URL}/_api/customer-field-page=2`
        });
      }
      if (url.endsWith("customer-field-page=2")) {
        return okJson({ value: [{ Id: "c2", Title: "Legacy", InternalName: "Legacy", StaticName: "Legacy", TypeAsString: "Text", FieldTypeKind: 2, Hidden: true, FromBaseType: true }] });
      }
      if (url.includes("22222222-2222-2222-2222-222222222222")) {
        return okJson({
          value: [
            {
              Id: "t1",
              Title: "Customer",
              InternalName: "Customer",
              StaticName: "Customer",
              TypeAsString: "Lookup",
              FieldTypeKind: 7,
              LookupList: customersId,
              LookupField: "Title"
            },
            {
              Id: "t2",
              Title: "Priority",
              InternalName: "Priority",
              StaticName: "Priority",
              TypeAsString: "Choice",
              FieldTypeKind: 6,
              Choices: { results: ["Low", "High"] },
              DefaultValue: "High",
              Description: "Mức ưu tiên"
            }
          ]
        });
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const result = await inspector.inspectHoTroKyThuatAllSchema({
      fetchImpl,
      saveToFile: false,
      consoleImpl: { log: jest.fn(), warn: jest.fn(), error: jest.fn(), table: jest.fn() }
    });

    expect(result.complete).toBe(true);
    expect(result.listRows).toHaveLength(2);
    expect(result.fieldRows).toHaveLength(4);
    expect(result.listRows.map((row: any) => row.displayTitle)).toEqual(["Customers", "Tickets"]);
    expect(result.fieldRows.find((row: any) => row.internalName === "Legacy")).toMatchObject({ hidden: true, fromBaseType: true });
    expect(result.fieldRows.find((row: any) => row.internalName === "Customer")).toMatchObject({
      lookupListTitle: "Customers",
      lookupField: "Title"
    });
    expect(result.fieldRows.find((row: any) => row.internalName === "Priority")).toMatchObject({
      choices: ["Low", "High"],
      defaultValue: "High",
      description: "Mức ưu tiên"
    });
    expect(fetchedUrls).toHaveLength(5);
    expect(fetchedUrls.every((url) => !/\/items(?:[/?]|$)/i.test(url))).toBe(true);
  });

  test("stops a repeated continuation and preserves fields from successful lists", async () => {
    const inspector = loadInspector();
    const firstId = "11111111-1111-1111-1111-111111111111";
    const secondId = "22222222-2222-2222-2222-222222222222";
    const loopUrl = `${SITE_URL}/_api/field-loop`;
    const fetchImpl = jest.fn(async (url: string) => {
      if (url.includes("/_api/web/lists?")) return okJson({ value: [makeList(firstId, "Broken"), makeList(secondId, "Good")] });
      if (url.includes(firstId)) return okJson({ value: [], "@odata.nextLink": loopUrl });
      if (url === loopUrl) return okJson({ value: [], "@odata.nextLink": loopUrl });
      if (url.includes(secondId)) return okJson({ value: [{ Id: "g1", Title: "Title", InternalName: "Title", StaticName: "Title", TypeAsString: "Text", FieldTypeKind: 2 }] });
      throw new Error(`Unexpected URL: ${url}`);
    });

    const result = await inspector.inspectHoTroKyThuatAllSchema({ fetchImpl, saveToFile: false, consoleImpl: { log: jest.fn(), warn: jest.fn(), error: jest.fn(), table: jest.fn() } });

    expect(result.complete).toBe(false);
    expect(result.errors).toEqual(expect.arrayContaining([expect.objectContaining({ listTitle: "Broken", message: expect.stringMatching(/Continuation lặp/i) })]));
    expect(result.listRows.map((row: any) => row.displayTitle)).toEqual(["Broken", "Good"]);
    expect(result.fieldRows).toEqual([expect.objectContaining({ listTitle: "Good", internalName: "Title" })]);
  });

  test("uses an explicitly provided site URL for registry, fields and result", async () => {
    const inspector = loadInspector();
    const testSiteUrl = "https://ctinhn.sharepoint.com/sites/TestSite/";
    const listId = "11111111-1111-1111-1111-111111111111";
    const fetchedUrls: string[] = [];
    const fetchImpl = jest.fn(async (url: string) => {
      fetchedUrls.push(url);
      if (url.includes("/_api/web/lists?")) return okJson({ value: [makeList(listId, "TestOnly")] });
      if (url.includes(listId)) return okJson({ value: [] });
      throw new Error(`Unexpected URL: ${url}`);
    });

    const result = await inspector.inspectHoTroKyThuatAllSchema({
      siteUrl: testSiteUrl,
      fetchImpl,
      saveToFile: false,
      consoleImpl: { log: jest.fn(), warn: jest.fn(), error: jest.fn(), table: jest.fn() }
    });

    expect(result.siteUrl).toBe("https://ctinhn.sharepoint.com/sites/TestSite");
    expect(fetchedUrls).toHaveLength(2);
    expect(fetchedUrls.every((url) => url.startsWith(`${result.siteUrl}/_api/`))).toBe(true);
    expect(fetchedUrls.every((url) => !url.includes("/sites/ho-tro-ky-thuat/"))).toBe(true);
  });

  test("rejects a non-HTTPS or non-site URL before making a request", async () => {
    const inspector = loadInspector();
    const fetchImpl = jest.fn();

    await expect(inspector.inspectHoTroKyThuatAllSchema({
      siteUrl: "TestSite",
      fetchImpl,
      saveToFile: false
    })).rejects.toThrow(/siteUrl/i);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  test("keeps successful lists when another list GET fails", async () => {
    const inspector = loadInspector();
    const failedId = "11111111-1111-1111-1111-111111111111";
    const goodId = "22222222-2222-2222-2222-222222222222";
    const fetchImpl = jest.fn(async (url: string) => {
      if (url.includes("/_api/web/lists?")) return okJson({ value: [makeList(failedId, "Failed"), makeList(goodId, "Good")] });
      if (url.includes(failedId)) return errorJson(500, { error: "Server failure" });
      if (url.includes(goodId)) return okJson({ value: [{ Id: "g1", Title: "Visible", InternalName: "Visible", StaticName: "Visible", TypeAsString: "Text", FieldTypeKind: 2 }] });
      throw new Error(`Unexpected URL: ${url}`);
    });

    const result = await inspector.inspectHoTroKyThuatAllSchema({ fetchImpl, saveToFile: false, consoleImpl: { log: jest.fn(), warn: jest.fn(), error: jest.fn(), table: jest.fn() } });

    expect(result.complete).toBe(false);
    expect(result.errors).toEqual(expect.arrayContaining([expect.objectContaining({ listTitle: "Failed", message: expect.stringMatching(/500/) })]));
    expect(result.fieldRows).toEqual([expect.objectContaining({ listTitle: "Good", internalName: "Visible" })]);
  });

  test("never runs more than four list field requests at once", async () => {
    const inspector = loadInspector();
    const lists = Array.from({ length: 6 }, (_value, index) => makeList(`00000000-0000-0000-0000-00000000000${index + 1}`, `List${index + 1}`));
    let activeFieldRequests = 0;
    let peakFieldRequests = 0;
    const fetchImpl = jest.fn(async (url: string) => {
      if (url.includes("/_api/web/lists?")) return okJson({ value: lists });
      activeFieldRequests += 1;
      peakFieldRequests = Math.max(peakFieldRequests, activeFieldRequests);
      await new Promise((resolve) => setTimeout(resolve, 10));
      activeFieldRequests -= 1;
      return okJson({ value: [] });
    });

    const result = await inspector.inspectHoTroKyThuatAllSchema({
      fetchImpl,
      concurrency: 99,
      saveToFile: false,
      consoleImpl: { log: jest.fn(), warn: jest.fn(), error: jest.fn(), table: jest.fn() }
    });

    expect(result.complete).toBe(true);
    expect(peakFieldRequests).toBe(4);
  });

  test("writes a parseable full result through showSaveFilePicker", async () => {
    const inspector = loadInspector();
    const written: string[] = [];
    const createWritable = jest.fn(async () => ({ write: async (value: string) => written.push(value), close: async () => undefined }));
    const showSaveFilePicker = jest.fn(async () => ({ createWritable }));
    const fetchImpl = jest.fn(async (url: string) => {
      if (url.includes("/_api/web/lists?")) return okJson({ value: [makeList("11111111-1111-1111-1111-111111111111", "Only")] });
      return okJson({ value: [] });
    });

    const result = await inspector.inspectHoTroKyThuatAllSchema({
      fetchImpl,
      windowImpl: { showSaveFilePicker },
      saveToFile: true,
      consoleImpl: { log: jest.fn(), warn: jest.fn(), error: jest.fn(), table: jest.fn() }
    });

    expect(showSaveFilePicker).toHaveBeenCalledWith(expect.objectContaining({ suggestedName: "ho-tro-ky-thuat-sharepoint-schema-full.json" }));
    expect(createWritable).toHaveBeenCalledTimes(1);
    expect(JSON.parse(written[0])).toEqual(result);
    expect(result).toEqual(expect.objectContaining({ schemaVersion: 1, siteUrl: SITE_URL, complete: true, listRows: expect.any(Array), fieldRows: expect.any(Array), errors: [] }));
  });
});

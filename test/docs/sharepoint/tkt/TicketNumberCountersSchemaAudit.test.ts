const migration = require("../../../../.docs/knowledge/sharepoint/TKT/ticket-numbering/migrate-tss-ticket-number-counters-schema.js");
const audit = require("../../../../.docs/knowledge/sharepoint/TKT/ticket-numbering/audit-tss-ticket-number-counters-schema.js");
const fs = require("fs");

export {};

const PRODUCTION_SITE_URL = migration.PRODUCTION_SITE_URL;
const TESTSITE_SITE_URL = migration.TESTSITE_SITE_URL;

const listRegistryJson = () => JSON.stringify({
  value: [{
    Title: migration.LIST_TITLE, BaseTemplate: 100, ItemCount: 3,
    EnableVersioning: false, EnableAttachments: false,
  }],
});

const compliantFieldsJson = () => JSON.stringify({
  value: migration.CONTRACT_FIELDS.map((field: any) => ({
    InternalName: field.internalName, TypeAsString: field.typeAsString,
    Required: field.required, Indexed: field.indexed, EnforceUniqueValues: field.unique,
  })),
});

const okText = (body: string) => ({ ok: true, status: 200, text: async () => body });
const notFoundJson = () => JSON.stringify({ value: [] });

const loadBrowserScript = (scriptPath: string, browser: any) => {
  if (!browser.console) browser.console = console;
  const source = fs.readFileSync(scriptPath, "utf8");
  const execute = new Function("globalThis", "window", "module", "require", source);
  execute(browser, browser, undefined, undefined);
};

describe("TSS_TicketNumberCounters SharePoint schema audit", () => {
  it("reports exists+compliant for a site that already has the list, and not-exists for one that doesn't", async () => {
    const fetchImpl = jest.fn(async (url: string) => {
      if (url.startsWith(PRODUCTION_SITE_URL)) {
        return url.includes("/fields") ? okText(compliantFieldsJson()) : okText(listRegistryJson());
      }
      if (url.startsWith(TESTSITE_SITE_URL)) {
        return okText(notFoundJson());
      }
      throw new Error(`Unexpected URL: ${url}`);
    });

    const result = await audit.auditTssTicketNumberCountersSchema({ fetchImpl });

    expect(result.listTitle).toBe(migration.LIST_TITLE);
    expect(result.sites).toHaveLength(2);

    const production = result.sites.find((site: any) => site.siteUrl === PRODUCTION_SITE_URL);
    expect(production).toMatchObject({ exists: true, compliant: true, conflicts: [], error: null });

    const testSite = result.sites.find((site: any) => site.siteUrl === TESTSITE_SITE_URL);
    expect(testSite).toMatchObject({ exists: false, compliant: false, error: null });
  });

  it("captures a per-site request failure without failing the whole audit", async () => {
    const fetchImpl = jest.fn(async (url: string) => {
      if (url.startsWith(PRODUCTION_SITE_URL)) throw new Error("network down");
      return okText(notFoundJson());
    });

    const result = await audit.auditTssTicketNumberCountersSchema({ fetchImpl });

    const production = result.sites.find((site: any) => site.siteUrl === PRODUCTION_SITE_URL);
    expect(production).toMatchObject({ exists: false, compliant: false, error: "network down" });
  });

  it("audits an explicit list of sites instead of the two defaults", async () => {
    const otherSite = "https://ctinhn.sharepoint.com/sites/OtherSite";
    const fetchImpl = jest.fn(async () => okText(notFoundJson()));

    const result = await audit.auditTssTicketNumberCountersSchema({ siteUrls: [otherSite], fetchImpl });

    expect(result.sites.map((site: any) => site.siteUrl)).toEqual([otherSite]);
  });

  it("runs in a browser after the migration script is loaded", async () => {
    const browser: any = {};
    loadBrowserScript(require.resolve("../../../../.docs/knowledge/sharepoint/TKT/ticket-numbering/migrate-tss-ticket-number-counters-schema.js"), browser);
    loadBrowserScript(require.resolve("../../../../.docs/knowledge/sharepoint/TKT/ticket-numbering/audit-tss-ticket-number-counters-schema.js"), browser);

    const fetchImpl = jest.fn(async () => okText(notFoundJson()));
    const result = await browser.auditTssTicketNumberCountersSchema({ fetchImpl });

    expect(result.auditId).toBe(`${migration.MIGRATION_ID}-audit`);
    expect(result.sites.map((site: any) => site.siteUrl)).toEqual([PRODUCTION_SITE_URL, TESTSITE_SITE_URL]);
  });
});

const migration = require("../../../../.docs/knowledge/sharepoint/ADM/capabilities/migrate-adm-capability-granularity-schema.js");
export {};

const clone = (value: any): any => JSON.parse(JSON.stringify(value));
const id = (n: number): string => `00000000-0000-0000-0000-${String(n).padStart(12, "0")}`;
function fixture(offset = 0): any {
  return { lists: [
    { id: id(offset + 1), title: "TSS_EmployeeCapabilities", baseTemplate: 100, fields: [
      { internalName: "Title", type: "Text", required: false, indexed: false },
      { internalName: "SpecializationId", type: "Lookup", lookupList: id(offset + 4), lookupField: "Title", required: true, indexed: true },
    ] },
    { id: id(offset + 2), title: "TSS_Domains", baseTemplate: 100, fields: [] },
    { id: id(offset + 3), title: "TSS_Technologies", baseTemplate: 100, fields: [] },
    { id: id(offset + 4), title: "TSS_Specializations", baseTemplate: 100, fields: [] },
  ] };
}
function clientFor(schema: any): any {
  return {
    readSchema: jest.fn(async () => clone(schema)),
    apply: jest.fn(async (operation: any) => {
      const fields = schema.lists[0].fields;
      if (operation.action === "create") fields.push({ internalName: operation.name, type: "Lookup",
        lookupList: operation.targetId, lookupField: "Title", required: false, indexed: true });
      else {
        const field = fields.find((entry: any) => entry.internalName === operation.name);
        if (operation.updates.Required !== undefined) field.required = operation.updates.Required;
        if (operation.updates.Indexed !== undefined) field.indexed = operation.updates.Indexed;
      }
    }),
  };
}
function both(): any {
  const schemas = [fixture(), fixture(100)];
  const clients = schemas.map(clientFor);
  const options = { origin: migration.TENANT_ORIGIN,
    clientFactory: (site: string) => clients[migration.SITE_URLS.indexOf(site)] };
  return { schemas, clients, options, apply: { ...options, apply: true, confirm: migration.BOTH_SITES_CONFIRMATION } };
}

function browserMigration(): any {
  const blobs: any[] = [];
  const link = { style: {}, click: jest.fn(), remove: jest.fn() };
  const browser: any = {
    Blob: require("buffer").Blob,
    document: { body: { appendChild: jest.fn() }, createElement: () => link },
    URL: { createObjectURL: (blob: any) => { blobs.push(blob); return "blob:report"; }, revokeObjectURL: jest.fn() },
    setTimeout: (callback: () => void) => callback(),
  };
  const scriptPath = require.resolve("../../../../.docs/knowledge/sharepoint/ADM/capabilities/migrate-adm-capability-granularity-schema.js");
  require("vm").runInNewContext(require("fs").readFileSync(scriptPath, "utf8"), browser);
  return { browser, blobs, link };
}

describe("Capability granularity migration for both sites", () => {
  it("previews both configured sites with site-local lookup IDs and performs no writes", async () => {
    const { clients, options } = both();
    const result = await migration.migrateAdmCapabilityGranularityBothSites(options);
    expect(result).toMatchObject({ dryRun: true, applied: false });
    expect(result.sites.map((site: any) => site.siteUrl)).toEqual([
      "https://ctinhn.sharepoint.com/sites/ho-tro-ky-thuat", "https://ctinhn.sharepoint.com/sites/TestSite",
    ]);
    expect(result.sites[0].operations[0]).toMatchObject({ name: "DomainId", targetId: id(2) });
    expect(result.sites[1].operations[0]).toMatchObject({ name: "DomainId", targetId: id(102) });
    clients.forEach((client: any) => expect(client.apply).not.toHaveBeenCalled());
  });

  it("creates two optional indexed lookups on each site, makes Specialization optional and reruns without writes", async () => {
    const { clients, apply, schemas } = both();
    expect(await migration.migrateAdmCapabilityGranularityBothSites(apply)).toMatchObject({ complete: true, applied: true });
    clients.forEach((client: any) => expect(client.apply).toHaveBeenCalledTimes(3));
    schemas.forEach((schema: any) => {
      expect(schema.lists[0].fields[0]).toEqual(fixture().lists[0].fields[0]);
      expect(schema.lists[0].fields.find((field: any) => field.internalName === "SpecializationId").required).toBe(false);
    });
    expect(await migration.migrateAdmCapabilityGranularityBothSites(apply)).toMatchObject({ complete: true, applied: false });
    clients.forEach((client: any) => expect(client.apply).toHaveBeenCalledTimes(3));
  });

  it("checks both sites before writing and blocks all writes if either prerequisite is missing", async () => {
    const { schemas, clients, apply } = both();
    schemas[1].lists = schemas[1].lists.filter((list: any) => list.title !== "TSS_Technologies");
    expect(await migration.migrateAdmCapabilityGranularityBothSites(apply)).toMatchObject({ blocked: true, applied: false });
    clients.forEach((client: any) => expect(client.apply).not.toHaveBeenCalled());
  });

  it.each(["type", "lookupList", "lookupField"])("blocks conflicting existing lookup %s", async (property) => {
    const { schemas, clients, apply } = both();
    schemas[0].lists[0].fields[1][property] = "wrong";
    expect(await migration.migrateAdmCapabilityGranularityBothSites(apply)).toMatchObject({ blocked: true });
    clients.forEach((client: any) => expect(client.apply).not.toHaveBeenCalled());
  });

  it("rejects malformed target IDs instead of putting them in XML", () => {
    const schema = fixture();
    schema.lists[1].id = 'bad" /><Field';
    expect(migration.buildPlan(schema).conflicts).not.toHaveLength(0);
  });

  it("blocks writes to both sites when one site cannot be read", async () => {
    const { clients, apply } = both();
    clients[1].readSchema.mockRejectedValue(new Error("403 Forbidden"));
    const result = await migration.migrateAdmCapabilityGranularityBothSites(apply);
    expect(result).toMatchObject({ blocked: true, applied: false });
    expect(result.sites[1].conflicts).toEqual(["403 Forbidden"]);
    clients.forEach((client: any) => expect(client.apply).not.toHaveBeenCalled());
  });

  it("requires the correct tenant and explicit two-site confirmation before reading", async () => {
    const { clients, apply } = both();
    await expect(migration.migrateAdmCapabilityGranularityBothSites({ ...apply, origin: "https://other.example" })).rejects.toThrow("tenant");
    await expect(migration.migrateAdmCapabilityGranularityBothSites({ ...apply, confirm: migration.APPLY_CONFIRMATION })).rejects.toThrow("xác nhận");
    clients.forEach((client: any) => expect(client.readSchema).not.toHaveBeenCalled());
    expect(() => migration.createClient(jest.fn(), "https://ctinhn.sharepoint.com/sites/other")).toThrow("Site");
  });

  it("reports partial completion precisely and allows safe rerun after the second site fails", async () => {
    const { clients, apply } = both();
    clients[1].apply.mockRejectedValueOnce(new Error("503 unavailable"));
    const result = await migration.migrateAdmCapabilityGranularityBothSites(apply);
    expect(result).toMatchObject({ complete: false, mayHaveChanges: true,
      sites: [{ status: "complete", verified: true }, { status: "failed", error: "503 unavailable" }] });
    expect(await migration.migrateAdmCapabilityGranularityBothSites(apply)).toMatchObject({ complete: true });
    expect(clients[0].apply).toHaveBeenCalledTimes(3);
  });

  it("stops before the second site if first-site post-verification fails", async () => {
    const { clients, apply } = both();
    clients[0].apply.mockResolvedValue(undefined);
    const result = await migration.migrateAdmCapabilityGranularityBothSites(apply);
    expect(result.sites.map((site: any) => site.status)).toEqual(["failed", "not-run"]);
    expect(clients[1].apply).not.toHaveBeenCalled();
  });

  it("detects changes outside the allowed fields during post-verification", async () => {
    const { schemas, clients, apply } = both();
    const compliant = clone(schemas[0]);
    const simulated = clientFor(compliant);
    for (const operation of migration.buildPlan(compliant).operations) await simulated.apply(operation);
    compliant.lists[0].fields[0].required = true;
    clients[0].readSchema.mockResolvedValueOnce(clone(schemas[0])).mockResolvedValueOnce(clone(schemas[0])).mockResolvedValueOnce(compliant);
    const result = await migration.migrateAdmCapabilityGranularityBothSites(apply);
    expect(result.sites[0].error).toContain("ngoài phạm vi");
  });

  it.each(migration.SITE_URLS)("uses the correct site digest and lookup XML at %s", async (site: string) => {
    const fetchImpl = jest.fn(async (url: string, _options: any) => url.endsWith("contextinfo")
      ? { ok: true, status: 200, json: async () => ({ FormDigestValue: "site-specific-digest" }) }
      : { ok: true, status: 204 });
    const client = migration.createClient(fetchImpl, site);
    await client.apply({ action: "create", name: "DomainId", targetId: id(2) });
    await client.apply({ action: "create", name: "TechnologyId", targetId: id(3) });
    expect(fetchImpl.mock.calls[0][0]).toBe(`${site}/_api/contextinfo`);
    expect(fetchImpl.mock.calls.filter(([url]) => url.endsWith("contextinfo"))).toHaveLength(1);
    const [url, request] = fetchImpl.mock.calls[1];
    expect(url).toBe(`${site}/_api/web/lists/getbytitle('TSS_EmployeeCapabilities')/fields/createFieldAsXml`);
    expect(request.headers["X-RequestDigest"]).toBe("site-specific-digest");
    const payload = JSON.parse(request.body);
    expect(payload.parameters.Options).toBe(8);
    expect(payload.parameters.SchemaXml).toContain(`List="{${id(2)}}"`);
    expect(payload.parameters.SchemaXml).toContain('Required="FALSE" Indexed="TRUE"');
    expect(fetchImpl.mock.calls.some(([endpoint]) => endpoint.includes("/items"))).toBe(false);
  });

  it("downloads the actual result as UTF-8 JSON and can download it again without repeating the migration", async () => {
    const { browser, blobs, link } = browserMigration();
    const { clients, apply } = both();
    const result = await browser.migrateAdmCapabilityGranularityBothSites({ ...apply, download: true });
    expect(JSON.parse(await blobs[0].text())).toEqual(result);
    expect(result).toMatchObject({ complete: true, listTitle: "TSS_EmployeeCapabilities", mode: "apply",
      startedAt: expect.any(String), finishedAt: expect.any(String) });
    expect(blobs[0].type).toBe("application/json;charset=utf-8");
    expect(link.download).toMatch(/^adm-capability-granularity-.*\.json$/);
    expect(browser.downloadAdmCapabilityGranularityReport()).toMatch(/\.json$/);
    expect(JSON.parse(await blobs[1].text())).toEqual(result);
    clients.forEach((client: any) => expect(client.apply).toHaveBeenCalledTimes(3));
    expect(link.click).toHaveBeenCalledTimes(2);
  });

  it("downloads a dry-run report without writing to SharePoint", async () => {
    const { browser, blobs } = browserMigration();
    const { clients, options } = both();
    const result = await browser.migrateAdmCapabilityGranularityBothSites({ ...options, download: true });
    expect(JSON.parse(await blobs[0].text())).toMatchObject({ mode: "dry-run", dryRun: true, applied: false, sites: result.sites });
    clients.forEach((client: any) => expect(client.apply).not.toHaveBeenCalled());
  });

  it("includes partial failure details in the downloaded report", async () => {
    const { browser, blobs } = browserMigration();
    const { clients, apply } = both();
    clients[1].apply.mockRejectedValueOnce(new Error("Không đủ quyền ghi"));
    await browser.migrateAdmCapabilityGranularityBothSites({ ...apply, download: true });
    expect(JSON.parse(await blobs[0].text())).toMatchObject({ complete: false, mayHaveChanges: true,
      sites: [{ status: "complete" }, { status: "failed", error: "Không đủ quyền ghi" }] });
  });

  it("preserves a successful migration if downloading fails and allows retrying only the download", async () => {
    const { browser, blobs, link } = browserMigration();
    const { clients, apply } = both();
    link.click.mockImplementationOnce(() => { throw new Error("Download blocked"); });
    const result = await browser.migrateAdmCapabilityGranularityBothSites({ ...apply, download: true });
    expect(result).toMatchObject({ complete: true, applied: true, downloadError: "Download blocked" });
    expect(browser.admCapabilityGranularityLastReport).toBe(result);
    expect(link.remove).toHaveBeenCalled();
    expect(browser.URL.revokeObjectURL).toHaveBeenCalledWith("blob:report");
    browser.downloadAdmCapabilityGranularityReport();
    expect(JSON.parse(await blobs[1].text())).toEqual(result);
    clients.forEach((client: any) => expect(client.apply).toHaveBeenCalledTimes(3));
  });
});

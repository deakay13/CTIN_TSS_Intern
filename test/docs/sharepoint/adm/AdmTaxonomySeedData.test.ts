// eslint-disable-next-line @typescript-eslint/no-var-requires
const seeder = require("../../../../.docs/knowledge/sharepoint/ADM/taxonomy/seed-adm-domain-specialization-data.js");
// eslint-disable-next-line @typescript-eslint/no-var-requires
const candidate = require("../../../../.docs/analysis/2026-08-24-adm-domain-specialization-seed-candidate.json");

export {};

const listIds: Record<string, string> = {
  TSS_Domains: "00000000-0000-0000-0000-000000000001",
  TSS_Specializations: "00000000-0000-0000-0000-000000000002",
  TSS_Technologies: "00000000-0000-0000-0000-000000000003",
};

const jsonResponse = (value: unknown) => ({
  ok: true,
  status: 200,
  text: async () => JSON.stringify(value),
});

const emptyState = (): { domains: any[]; specializations: any[]; technologies: any[] } => ({
  domains: [], specializations: [], technologies: [],
});

const schemaFields = (relaxConstraints = false): Map<string, any[]> => new Map(seeder.SCHEMA_CONTRACT.lists.map((list: any) => [
  list.title,
  list.fields.map((field: any) => ({
    InternalName: field.internalName,
    TypeAsString: field.typeAsString,
    Required: relaxConstraints ? false : field.required,
    Indexed: relaxConstraints ? false : field.indexed,
    EnforceUniqueValues: relaxConstraints ? false : field.unique,
    ...(field.lookupListTitle ? { LookupList: listIds[field.lookupListTitle], LookupField: field.lookupField } : {}),
  })),
]));

const createSchemaFetch = (fieldsByList: Map<string, any[]>, itemsByList = new Map<string, any[]>()): jest.Mock => jest.fn(async (url: string) => {
  const title = /getbytitle\('([^']+)'\)/i.exec(url)?.[1];
  if (!title) throw new Error(`Unexpected URL: ${url}`);
  if (url.includes("/fields?")) return jsonResponse({ value: fieldsByList.get(title) });
  if (url.includes("/items?")) return jsonResponse({ value: itemsByList.get(title) || [] });
  return jsonResponse({ Id: listIds[title], Title: title, BaseTemplate: 100 });
});

describe("ADM taxonomy Phase 1B seed helper", () => {
  test("flattens only the BA-approved candidate into the expected hierarchy", () => {
    const flattened = seeder.flattenApprovedSeed(candidate);

    expect(flattened.domains).toHaveLength(6);
    expect(flattened.specializations).toHaveLength(43);
    expect(flattened.technologies).toHaveLength(216);
    expect(flattened.aliases.length).toBeGreaterThan(0);
    expect(() => seeder.flattenApprovedSeed({ ...candidate, status: "candidate-requires-ba-owner-approval" }))
      .toThrow("ADM_TAXONOMY_SEED_NOT_APPROVED");
  });

  test("plans missing taxonomy rows in parent-to-child order without conflicts", () => {
    const plan = seeder.buildSeedPlan(candidate, emptyState());

    expect(plan.conflicts).toEqual([]);
    expect(plan.create.filter((item: any) => item.listTitle === "TSS_Domains")).toHaveLength(6);
    expect(plan.create.filter((item: any) => item.listTitle === "TSS_Specializations")).toHaveLength(43);
    expect(plan.create.filter((item: any) => item.listTitle === "TSS_Technologies")).toHaveLength(216);
    expect(seeder.summarizePlan(plan)).toMatchObject({
      create: { domains: 6, specializations: 43, technologies: 216 },
      present: 0,
      conflicts: [],
    });
  });

  test("stops instead of overwriting a row that already uses a candidate code", () => {
    const firstDomain = seeder.flattenApprovedSeed(candidate).domains[0];
    const plan = seeder.buildSeedPlan(candidate, {
      domains: [{ ...firstDomain, id: 1, title: "Tên khác" }],
      specializations: [],
      technologies: [],
    });

    expect(plan.conflicts).toContainEqual(expect.objectContaining({
      listTitle: "TSS_Domains", code: firstDomain.code, reason: "existing-item-differs",
    }));
  });

  test("builds numeric lookup payloads for child rows", () => {
    const flattened = seeder.flattenApprovedSeed(candidate);

    expect(seeder.createSpecializationPayload(flattened.specializations[0], 41)).toMatchObject({ DomainIdId: 41 });
    expect(seeder.createTechnologyPayload(flattened.technologies[0], 73)).toMatchObject({ SpecializationIdId: 73 });
  });

  test("keeps dry-run read-only after schema preflight", async () => {
    const fetchImpl = createSchemaFetch(schemaFields());

    const result = await seeder.seedAdmDomainSpecializationData({
      seedData: candidate,
      fetchImpl,
      origin: "https://ctinhn.sharepoint.com",
    });

    expect(result).toMatchObject({ applied: false, dryRun: true, stopped: false });
    const calls = fetchImpl.mock.calls as unknown as Array<[string, RequestInit | undefined]>;
    expect(calls.every(([, init]) => !init || !init.method || init.method === "GET")).toBe(true);
    expect(calls.some(([url]) => url.includes("contextinfo"))).toBe(false);
  });

  test("uses the explicitly selected TestSite target", async () => {
    const fetchImpl = createSchemaFetch(schemaFields());

    const result = await seeder.seedAdmDomainSpecializationData({
      seedData: candidate,
      target: "test",
      fetchImpl,
      origin: "https://ctinhn.sharepoint.com",
    });

    expect(result).toMatchObject({ target: "test", siteUrl: "https://ctinhn.sharepoint.com/sites/TestSite", dryRun: true, stopped: false });
    expect(fetchImpl.mock.calls.some(([url]) => String(url).startsWith("https://ctinhn.sharepoint.com/sites/TestSite/_api/"))).toBe(true);
    expect(() => seeder.resolveTarget("other")).toThrow("ADM_TAXONOMY_SEED_TARGET_INVALID");
  });

  test("reports missing hardening settings as warnings without blocking an approved dry-run", async () => {
    const result = await seeder.seedAdmDomainSpecializationData({
      seedData: candidate,
      fetchImpl: createSchemaFetch(schemaFields(true)),
      origin: "https://ctinhn.sharepoint.com",
    });

    expect(result).toMatchObject({ applied: false, dryRun: true, stopped: false });
    expect(result.schemaWarnings).toContainEqual(expect.objectContaining({
      listTitle: "TSS_Domains", fieldName: "DomainCode", property: "unique", expected: true, actual: false,
    }));
  });

  test("still blocks a field with an incompatible SharePoint type", async () => {
    const fieldsByList = schemaFields(true);
    fieldsByList.get("TSS_Technologies")![0].TypeAsString = "Note";

    await expect(seeder.seedAdmDomainSpecializationData({
      seedData: candidate,
      fetchImpl: createSchemaFetch(fieldsByList),
      origin: "https://ctinhn.sharepoint.com",
    })).rejects.toThrow("ADM_TAXONOMY_SEED_SCHEMA_INVALID");
  });

  test("reads lookup IDs and comparison values for existing child rows", async () => {
    const fetchImpl = createSchemaFetch(schemaFields(), new Map([
      ["TSS_Domains", [{ Id: 41, Title: "Hạ tầng Hệ thống", DomainCode: "SYS", EnglishName: "System Infrastructure", SortOrder: 1, IsActive: true }]],
      ["TSS_Specializations", [{ Id: 73, Title: "Máy chủ & Hệ điều hành", SpecializationCode: "SYS-SRV-OS", DomainId: 41, SortOrder: 1, IsActive: true }]],
      ["TSS_Technologies", [{ Id: 99, Title: "Linux", TechnologyCode: "SYS-SRV-OS-LINUX", SpecializationId: 73, SortOrder: 1, IsActive: true }]],
    ]));
    const client = seeder.createSharePointClient({
      fetchImpl,
    });

    const state = await client.readState();

    expect(state.specializations[0].domainId).toBe(41);
    expect(state.specializations[0]).toMatchObject({ sortOrder: 1, isActive: true });
    expect(state.technologies[0].specializationId).toBe(73);
    expect(state.technologies[0]).toMatchObject({ sortOrder: 1, isActive: true });
    const itemUrls = (fetchImpl.mock.calls as Array<[string]>).map(([url]) => url);
    expect(itemUrls).toContainEqual(expect.stringContaining("TSS_Specializations')/items?$select=Id,Title,SpecializationCode,DomainId/Id,SortOrder,IsActive&$expand=DomainId"));
    expect(itemUrls).toContainEqual(expect.stringContaining("TSS_Technologies')/items?$select=Id,Title,TechnologyCode,SpecializationId/Id,SortOrder,IsActive&$expand=SpecializationId"));
  });

  test("requires the exact confirmation before any SharePoint request", async () => {
    const fetchImpl = jest.fn();

    await expect(seeder.seedAdmDomainSpecializationData({
      seedData: candidate,
      apply: true,
      confirm: "WRONG",
      fetchImpl,
      origin: "https://ctinhn.sharepoint.com",
    })).rejects.toThrow("ADM_TAXONOMY_SEED_CONFIRMATION_REQUIRED");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  test("requires a TestSite-specific confirmation before any TestSite write", async () => {
    const fetchImpl = jest.fn();

    await expect(seeder.seedAdmDomainSpecializationData({
      seedData: candidate,
      target: "test",
      apply: true,
      confirm: seeder.APPLY_CONFIRMATION,
      fetchImpl,
      origin: "https://ctinhn.sharepoint.com",
    })).rejects.toThrow("SEED_20260824_ADM_DOMAIN_SPECIALIZATION_TESTSITE_V1");
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  test("creates parent rows first and writes numeric lookup IDs for child rows", async () => {
    const flattened = seeder.flattenApprovedSeed(candidate);
    const domains = flattened.domains.map((item: any, index: number) => ({ ...item, id: index + 1 }));
    const domainIds = new Map(domains.map((item: any) => [item.code, item.id]));
    const specializations = flattened.specializations.map((item: any, index: number) => ({
      ...item, id: index + 101, domainId: domainIds.get(item.domainCode),
    }));
    const specializationIds = new Map(specializations.map((item: any) => [item.code, item.id]));
    const technologies = flattened.technologies.map((item: any, index: number) => ({
      ...item, id: index + 201, specializationId: specializationIds.get(item.specializationCode),
    }));
    const client = {
      readState: jest.fn()
        .mockResolvedValueOnce(emptyState())
        .mockResolvedValueOnce({ domains, specializations: [], technologies: [] })
        .mockResolvedValueOnce({ domains, specializations, technologies: [] })
        .mockResolvedValueOnce({ domains, specializations, technologies }),
      addItem: jest.fn(async () => undefined),
    };

    const result = await seeder.seedAdmDomainSpecializationData({
      seedData: candidate,
      apply: true,
      confirm: seeder.APPLY_CONFIRMATION,
      origin: "https://ctinhn.sharepoint.com",
      client,
    });

    expect(result).toMatchObject({ applied: true, verification: { compliant: true } });
    expect(client.addItem).toHaveBeenCalledTimes(265);
    expect(client.addItem.mock.calls[0]).toEqual(["TSS_Domains", expect.objectContaining({ DomainCode: domains[0].code })]);
    expect(client.addItem.mock.calls[6]).toEqual(["TSS_Specializations", expect.objectContaining({ DomainIdId: domains[0].id })]);
    expect(client.addItem.mock.calls[49]).toEqual(["TSS_Technologies", expect.objectContaining({ SpecializationIdId: specializations[0].id })]);
  });
});

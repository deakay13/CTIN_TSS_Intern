import { readFileSync } from "fs";
import { resolve } from "path";
import { SharePointEmployeeCapabilityRepository } from "@features/supportOrganization/repositories/SharePointEmployeeCapabilityRepository";

const exportedSchema = JSON.parse(readFileSync(resolve(process.cwd(),
  ".docs/knowledge/sharepoint/full-schema/ho-tro-ky-thuat-sharepoint-schema-full.json"), "utf8"));
const legacyFields = exportedSchema.fieldRows
  .filter((field: any) => field.listTitle === "TSS_EmployeeCapabilities")
  .map((field: any) => ({ InternalName: field.internalName, TypeAsString: field.sharePointType, Required: field.required }));
const lookup = (InternalName: string) => ({ InternalName, TypeAsString: "Lookup", Required: false });
const expandedFields = [...legacyFields, lookup("DomainId"), lookup("TechnologyId")];
const storageFields = (fields: any[]) => fields.filter((field) => ["DomainId", "TechnologyId", "SpecializationId"].includes(field.InternalName));
const draft = { employeeId: 12, domainId: 3, specializationId: 22, region: "Miền Bắc" as const,
  maxSupportLevel: "L1" as const, effectiveFrom: "2026-08-25T00:00:00.000Z", isActive: true };
const legacyItem = { Id: 40, CapabilityKey: "EMP:12|SP:NET|RG:Miền Bắc", EmployeeId: { Id: 12, Title: "Nguyễn Văn An" },
  SpecializationId: { Id: 22, Title: "Mạng" }, Region: "Miền Bắc", MaxSupportLevel: "L1",
  EffectiveFrom: draft.effectiveFrom, IsActive: true };

function setup(fields = legacyFields, items: any[] = [legacyItem]) {
  const repository = new SharePointEmployeeCapabilityRepository({} as any);
  const metadata = jest.spyOn(repository, "getItemsByUrl").mockResolvedValue({ items: storageFields(fields) });
  const getAllItems = jest.spyOn(repository as any, "getAllItems").mockImplementation(async (list: string, options: any) => {
    if (list === "TSS_EmployeeCapabilities") {
      // Reproduce SharePoint's missing-column 400 against the actual exported schema.
      for (const field of options.expand) {
        if (!fields.some((entry: any) => entry.InternalName === field)) throw new Error(`400: field '${field}' does not exist`);
      }
      return items;
    }
    if (list === "TSS_Employees") return [{ Id: 12, Title: "Nguyễn Văn An", IsTssActive: true }];
    if (list === "TSS_Domains") return [{ Id: 3, Title: "Hạ tầng", IsActive: true }];
    if (list === "TSS_Specializations") return [{ Id: 22, Title: "Mạng", SpecializationCode: "NET", DomainId: { Id: 3 }, IsActive: true }];
    if (list === "TSS_Technologies") return [{ Id: 50, Title: "Cisco", TechnologyCode: "CISCO", SpecializationId: { Id: 22 }, IsActive: true }];
    return [];
  });
  const addItem = jest.spyOn(repository as any, "addItem").mockResolvedValue({ Id: 41 });
  return { repository, metadata, getAllItems, addItem };
}

describe("Employee capability schema compatibility", () => {
  afterEach(() => jest.restoreAllMocks());

  it("loads the current SharePoint schema and derives Domain from Specialization", async () => {
    const { repository, metadata, getAllItems } = setup();
    await expect(repository.getSnapshot()).resolves.toMatchObject({
      capabilities: [{ id: 40, domainId: 3, domainTitle: "Hạ tầng", specializationId: 22 }],
    });
    const url = new URL(metadata.mock.calls[0][0]);
    expect(url.pathname).toContain("TSS_EmployeeCapabilities')/fields");
    expect(Number(url.searchParams.get("$top"))).toBeLessThan(5000);
    expect(url.searchParams.get("$select")).toContain("InternalName");
    const options = getAllItems.mock.calls.find(([list]) => list === "TSS_EmployeeCapabilities")![1] as any;
    expect(options.expand).toEqual(["EmployeeId", "SpecializationId", "ProjectId"]);
    expect(options.select.some((field: string) => /^(DomainId|TechnologyId)\//.test(field))).toBe(false);
  });

  it("keeps ordinary specialization writes compatible with the current schema", async () => {
    const { repository, addItem } = setup(legacyFields, []);
    await expect(repository.create(draft, legacyItem.CapabilityKey)).resolves.toMatchObject({ domainId: 3, specializationId: 22 });
    const payload = addItem.mock.calls[0][1];
    expect(payload).toMatchObject({ SpecializationIdId: 22 });
    expect(payload).not.toHaveProperty("DomainIdId");
    expect(payload).not.toHaveProperty("TechnologyIdId");
  });

  it.each([
    [{ ...draft, specializationId: undefined }, "Lĩnh vực"],
    [{ ...draft, technologyId: 50 }, "Công nghệ"],
  ])("rejects an unsupported new scope before any batch item is written", async (unsupported, label) => {
    const { repository, addItem } = setup(legacyFields, []);
    await expect(repository.createMany([
      { draft, capabilityKey: "ordinary" }, { draft: unsupported, capabilityKey: "new-scope" },
    ])).rejects.toThrow(label);
    expect(addItem).not.toHaveBeenCalled();
  });

  it("uses Domain when only that new lookup has been provisioned", async () => {
    const { repository, addItem } = setup([...legacyFields, lookup("DomainId")], []);
    await expect(repository.create({ ...draft, specializationId: undefined }, "domain")).resolves.toMatchObject({ domainId: 3 });
    expect(addItem.mock.calls[0][1]).toMatchObject({ DomainIdId: 3, SpecializationIdId: null });
    expect(addItem.mock.calls[0][1]).not.toHaveProperty("TechnologyIdId");
  });

  it("requires optional Specialization before saving a domain-only capability", async () => {
    const fields = expandedFields.map((field: any) => field.InternalName === "SpecializationId" ? { ...field, Required: true } : field);
    const { repository, addItem } = setup(fields, []);
    await expect(repository.create({ ...draft, specializationId: undefined }, "domain")).rejects.toThrow("Chuyên môn");
    expect(addItem).not.toHaveBeenCalled();
  });

  it("reads legacy, Domain-only and Technology rows after schema upgrade", async () => {
    const { repository } = setup(expandedFields, [legacyItem,
      { ...legacyItem, Id: 41, DomainId: { Id: 3 }, SpecializationId: null },
      { ...legacyItem, Id: 42, DomainId: { Id: 3 }, TechnologyId: { Id: 50 } },
    ]);
    const { capabilities } = await repository.getSnapshot();
    expect(capabilities.map((item) => [item.domainId, item.specializationId, item.technologyId]))
      .toEqual([[3, 22, undefined], [3, undefined, undefined], [3, 22, 50]]);
  });

  it("persists each new lookup after the schema upgrade", async () => {
    const { repository, addItem } = setup(expandedFields, []);
    await repository.create({ ...draft, technologyId: 50 }, "technology");
    expect(addItem.mock.calls[0][1]).toMatchObject({ DomainIdId: 3, SpecializationIdId: 22, TechnologyIdId: 50 });
  });

  it("does not silently treat metadata failures as an old schema and permits retry", async () => {
    const { repository, metadata, getAllItems } = setup();
    metadata.mockRejectedValueOnce(new Error("403 metadata denied"));
    await expect(repository.getSnapshot()).rejects.toThrow("403 metadata denied");
    expect(getAllItems).not.toHaveBeenCalled();
    await expect(repository.getSnapshot()).resolves.toMatchObject({ capabilities: [{ id: 40 }] });
  });

  it("refreshes the detected schema when the repository cache is cleared", async () => {
    const fields = [...legacyFields];
    const { repository, metadata } = setup(fields, []);
    await repository.getSnapshot();
    await repository.getSnapshot();
    expect(metadata).toHaveBeenCalledTimes(1);
    fields.push(lookup("DomainId"), lookup("TechnologyId"));
    metadata.mockResolvedValue({ items: storageFields(fields) });
    repository.clearCache();
    await expect(repository.create({ ...draft, specializationId: undefined }, "domain")).resolves.toMatchObject({ domainId: 3 });
    expect(metadata).toHaveBeenCalledTimes(2);
  });
});

import { SharePointEmployeeCapabilityRepository } from "@features/supportOrganization/repositories/SharePointEmployeeCapabilityRepository";

const capabilityItem = {
  Id: 40,
  Title: "Nguyễn Văn An — Định tuyến mạng",
  CapabilityKey: "EMP:12|SP:NETWORK-ROUTING|RG:Miền Bắc|ROLE:Engineer|PRJ:PRJ-CRM",
  EmployeeId: { Id: 12, Title: "Nguyễn Văn An" },
  SpecializationId: { Id: 22, Title: "Định tuyến mạng" },
  ProjectId: { Id: 35, Title: "CRM" },
  Region: "Miền Bắc",
  MaxSupportLevel: "L2",
  CapabilityRole: "Engineer",
  IsActive: true,
  EffectiveFrom: "2026-08-25T00:00:00.000Z",
  EffectiveTo: "2026-12-31T00:00:00.000Z",
};

const draft = {
  employeeId: 12,
  specializationId: 22,
  region: "Miền Bắc" as const,
  maxSupportLevel: "L2" as const,
  effectiveFrom: "2026-08-25T00:00:00.000Z",
  effectiveTo: "2026-12-31T00:00:00.000Z",
  isActive: true,
};

describe("SharePointEmployeeCapabilityRepository", () => {
  beforeEach(() => jest.spyOn(SharePointEmployeeCapabilityRepository.prototype, "getItemsByUrl").mockResolvedValue({
    items: ["DomainId", "TechnologyId", "SpecializationId"].map((InternalName) => ({
      InternalName, TypeAsString: "Lookup", Required: false,
    })),
  }));
  afterEach(() => jest.restoreAllMocks());

  it("reads capability and reference lists with all lookup child properties expanded", async () => {
    const repository = new SharePointEmployeeCapabilityRepository({} as any);
    const getAllItems = jest.spyOn(repository as any, "getAllItems").mockImplementation(async (listTitle: string) => {
      switch (listTitle) {
        case "TSS_EmployeeCapabilities": return [capabilityItem];
        case "TSS_Employees": return [{ Id: 12, Title: "Nguyễn Văn An", EmployeeKey: "EMP-12", IsTssActive: true }];
        case "TSS_Domains": return [{ Id: 3, Title: "Hạ tầng", IsActive: true }];
        case "TSS_Specializations": return [{ Id: 22, Title: "Định tuyến mạng", SpecializationCode: "NETWORK-ROUTING", DomainId: { Id: 3, Title: "Hạ tầng" }, IsActive: true }];
        case "TSS_Projects": return [{ Id: 35, Title: "CRM", ProjectCode: "PRJ-CRM", ProjectName: "CRM", IsActive: true }];
        default: return [];
      }
    });

    const snapshot = await repository.getSnapshot();

    expect(snapshot.capabilities[0]).toMatchObject({
      id: 40,
      employeeTitle: "Nguyễn Văn An",
      specializationCode: "NETWORK-ROUTING",
      domainTitle: "Hạ tầng",
      projectCode: "PRJ-CRM",
    });
    expect(getAllItems).toHaveBeenCalledWith("TSS_EmployeeCapabilities", expect.objectContaining({
      select: expect.arrayContaining([
        "Id", "Title", "CapabilityKey", "EmployeeId/Id", "EmployeeId/Title",
        "SpecializationId/Id", "SpecializationId/Title", "ProjectId/Id", "ProjectId/Title",
        "Region", "MaxSupportLevel", "CapabilityRole", "IsActive", "EffectiveFrom", "EffectiveTo",
      ]),
      expand: ["EmployeeId", "SpecializationId", "ProjectId", "DomainId", "TechnologyId"],
    }));
    expect(getAllItems).toHaveBeenCalledWith("TSS_Employees", expect.objectContaining({
      select: expect.arrayContaining(["Id", "Title", "IsTssActive"]),
    }));
    expect(getAllItems).toHaveBeenCalledWith("TSS_Specializations", expect.objectContaining({
      select: expect.arrayContaining(["DomainId/Id", "DomainId/Title"]),
      expand: ["DomainId"],
    }));
    expect(getAllItems).toHaveBeenCalledWith("TSS_Projects", expect.objectContaining({
      filter: "(Id eq 35)",
    }));
  });

  it("does not persist removed role or project fields for a new capability", async () => {
    const repository = new SharePointEmployeeCapabilityRepository({} as any);
    const addItem = jest.spyOn(repository as any, "addItem").mockResolvedValue({ Id: 41 });
    jest.spyOn(repository, "getSnapshot").mockResolvedValue({
      capabilities: [],
      employees: [{ id: 12, title: "Nguyễn Văn An", employeeCode: "EMP-12", isActive: true }],
      domains: [{ id: 3, title: "Hạ tầng", isActive: true }],
      specializations: [{ id: 22, code: "NETWORK-ROUTING", title: "Định tuyến mạng", domainId: 3, isActive: true }],
      projects: [{ id: 35, code: "PRJ-CRM", title: "CRM", isActive: true }],
    });

    await repository.create(draft, "EMP:12|SP:NETWORK-ROUTING|RG:Miền Bắc");

    expect(addItem).toHaveBeenCalledWith("TSS_EmployeeCapabilities", expect.objectContaining({
      EmployeeIdId: 12,
      SpecializationIdId: 22,
      CapabilityKey: "EMP:12|SP:NETWORK-ROUTING|RG:Miền Bắc",
      Title: "Nguyễn Văn An — Định tuyến mạng",
    }));
    expect(addItem.mock.calls[0][1]).not.toHaveProperty("ProjectIdId");
    expect(addItem.mock.calls[0][1]).not.toHaveProperty("CapabilityRole");
  });

  it("creates each batch specialization as its own SharePoint item", async () => {
    const repository = new SharePointEmployeeCapabilityRepository({} as any);
    const addItem = jest.spyOn(repository as any, "addItem")
      .mockResolvedValueOnce({ Id: 41 })
      .mockResolvedValueOnce({ Id: 42 });
    jest.spyOn(repository, "getSnapshot").mockResolvedValue({
      capabilities: [],
      employees: [{ id: 12, title: "Nguyễn Văn An", employeeCode: "EMP-12", isActive: true }],
      domains: [{ id: 3, title: "Hạ tầng", isActive: true }],
      specializations: [
        { id: 22, code: "NETWORK-ROUTING", title: "Định tuyến mạng", domainId: 3, isActive: true },
        { id: 23, code: "DATABASE", title: "Cơ sở dữ liệu", domainId: 3, isActive: true },
      ],
      projects: [{ id: 35, code: "PRJ-CRM", title: "CRM", isActive: true }],
    });

    await repository.createMany([
      { draft, capabilityKey: "EMP:12|SP:NETWORK-ROUTING|RG:Miền Bắc" },
      {
        draft: { ...draft, specializationId: 23 },
        capabilityKey: "EMP:12|SP:DATABASE|RG:Miền Bắc",
      },
    ]);

    expect(addItem).toHaveBeenCalledTimes(2);
    expect(addItem.mock.calls[0][1]).toEqual(expect.objectContaining({ SpecializationIdId: 22 }));
    expect(addItem.mock.calls[1][1]).toEqual(expect.objectContaining({ SpecializationIdId: 23 }));
  });

  it("rolls back previously created items when a later batch write fails", async () => {
    const repository = new SharePointEmployeeCapabilityRepository({} as any);
    const addItem = jest.spyOn(repository as any, "addItem")
      .mockResolvedValueOnce({ Id: 41 })
      .mockRejectedValueOnce(new Error("second item failed"));
    const deleteItem = jest.spyOn(repository as any, "deleteItem").mockResolvedValue(undefined);
    jest.spyOn(repository, "getSnapshot").mockResolvedValue({
      capabilities: [],
      employees: [{ id: 12, title: "Nguyễn Văn An", employeeCode: "EMP-12", isActive: true }],
      domains: [{ id: 3, title: "Hạ tầng", isActive: true }],
      specializations: [
        { id: 22, code: "NETWORK-ROUTING", title: "Định tuyến mạng", domainId: 3, isActive: true },
        { id: 23, code: "DATABASE", title: "Cơ sở dữ liệu", domainId: 3, isActive: true },
      ],
      projects: [{ id: 35, code: "PRJ-CRM", title: "CRM", isActive: true }],
    });

    await expect(repository.createMany([
      { draft, capabilityKey: "EMP:12|SP:NETWORK-ROUTING|RG:Miền Bắc" },
      {
        draft: { ...draft, specializationId: 23 },
        capabilityKey: "EMP:12|SP:DATABASE|RG:Miền Bắc",
      },
    ])).rejects.toThrow("second item failed");

    expect(deleteItem).toHaveBeenCalledWith("TSS_EmployeeCapabilities", 41);
  });

  it("updates only mutable capability fields", async () => {
    const repository = new SharePointEmployeeCapabilityRepository({} as any);
    const updateItem = jest.spyOn(repository as any, "updateItem").mockResolvedValue({ Id: 40 });
    jest.spyOn(repository, "getSnapshot").mockResolvedValue({
      capabilities: [{
        id: 40,
        ...draft,
        capabilityKey: capabilityItem.CapabilityKey,
        employeeTitle: "Nguyễn Văn An",
        specializationTitle: "Định tuyến mạng",
        specializationCode: "NETWORK-ROUTING",
        domainId: 3,
        domainTitle: "Hạ tầng",
        capabilityRole: "Engineer",
        projectId: 35,
        projectTitle: "CRM",
        projectCode: "PRJ-CRM",
      }],
      employees: [], domains: [], specializations: [], projects: [],
    });

    const updated = await repository.update(40, {
      maxSupportLevel: "L3",
      effectiveFrom: "2026-08-26T00:00:00.000Z",
      effectiveTo: undefined,
      isActive: false,
    });

    expect(updateItem).toHaveBeenCalledWith("TSS_EmployeeCapabilities", 40, {
      MaxSupportLevel: "L3",
      EffectiveFrom: "2026-08-26T00:00:00.000Z",
      EffectiveTo: null,
      IsActive: false,
    });
    expect(updated).toMatchObject({ capabilityRole: "Engineer", projectId: 35 });
  });
});

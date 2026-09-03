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
  capabilityRole: "Engineer" as const,
  projectId: 35,
  effectiveFrom: "2026-08-25T00:00:00.000Z",
  effectiveTo: "2026-12-31T00:00:00.000Z",
  isActive: true,
};

describe("SharePointEmployeeCapabilityRepository", () => {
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
      expand: ["EmployeeId", "SpecializationId", "ProjectId"],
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

  it("loads project options one SharePoint page at a time and keeps the continuation link", async () => {
    const repository = new SharePointEmployeeCapabilityRepository({} as any);
    const getItems = jest.spyOn(repository as any, "getItems").mockResolvedValue({
      items: [{ Id: 35, Title: "CRM", ProjectCode: "PRJ-CRM", ProjectName: "CRM" }],
      nextLink: "next-page",
    });
    const getItemsByUrl = jest.spyOn(repository as any, "getItemsByUrl").mockResolvedValue({
      items: [{ Id: 36, Title: "ERP", ProjectCode: "PRJ-ERP", ProjectName: "ERP" }],
    });

    await expect(repository.getProjectPage("CRM")).resolves.toEqual({
      items: [{ id: 35, code: "PRJ-CRM", title: "CRM", isActive: true }],
      nextLink: "next-page",
    });
    expect(getItems).toHaveBeenCalledWith("TSS_Projects", expect.objectContaining({
      filter: "(substringof('CRM', ProjectCode) or substringof('CRM', ProjectName) or substringof('CRM', Title))",
      top: 50,
    }));

    await expect(repository.getProjectPage("CRM", "next-page")).resolves.toMatchObject({
      items: [{ id: 36, code: "PRJ-ERP", title: "ERP" }],
    });
    expect(getItemsByUrl).toHaveBeenCalledWith("next-page");
  });

  it("writes numeric lookup IDs and does not persist a project lookup when the project is omitted", async () => {
    const repository = new SharePointEmployeeCapabilityRepository({} as any);
    const addItem = jest.spyOn(repository as any, "addItem").mockResolvedValue({ Id: 41 });
    jest.spyOn(repository, "getSnapshot").mockResolvedValue({
      capabilities: [],
      employees: [{ id: 12, title: "Nguyễn Văn An", employeeCode: "EMP-12", isActive: true }],
      domains: [{ id: 3, title: "Hạ tầng", isActive: true }],
      specializations: [{ id: 22, code: "NETWORK-ROUTING", title: "Định tuyến mạng", domainId: 3, isActive: true }],
      projects: [{ id: 35, code: "PRJ-CRM", title: "CRM", isActive: true }],
    });

    await repository.create(draft, capabilityItem.CapabilityKey);
    await repository.create({ ...draft, projectId: undefined }, "EMP:12|SP:NETWORK-ROUTING|RG:Miền Bắc|ROLE:Engineer|PRJ:ALL");

    expect(addItem).toHaveBeenCalledWith("TSS_EmployeeCapabilities", expect.objectContaining({
      EmployeeIdId: 12,
      SpecializationIdId: 22,
      ProjectIdId: 35,
      CapabilityKey: capabilityItem.CapabilityKey,
      Title: "Nguyễn Văn An — Định tuyến mạng",
    }));
    expect(addItem.mock.calls[1][1]).not.toHaveProperty("ProjectIdId");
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
      { draft, capabilityKey: capabilityItem.CapabilityKey },
      {
        draft: { ...draft, specializationId: 23, capabilityRole: "Support" },
        capabilityKey: "EMP:12|SP:DATABASE|RG:Miền Bắc|ROLE:Support|PRJ:PRJ-CRM",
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
      { draft, capabilityKey: capabilityItem.CapabilityKey },
      {
        draft: { ...draft, specializationId: 23, capabilityRole: "Support" },
        capabilityKey: "EMP:12|SP:DATABASE|RG:Miền Bắc|ROLE:Support|PRJ:PRJ-CRM",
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
        projectTitle: "CRM",
        projectCode: "PRJ-CRM",
      }],
      employees: [], domains: [], specializations: [], projects: [],
    });

    await repository.update(40, {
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
  });
});

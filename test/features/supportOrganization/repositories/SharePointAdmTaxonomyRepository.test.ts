import { SharePointAdmTaxonomyRepository } from "@features/supportOrganization/repositories/SharePointAdmTaxonomyRepository";

describe("SharePointAdmTaxonomyRepository", () => {
  afterEach(() => jest.restoreAllMocks());

  it("reads the three lists with expanded parent lookups and maps their hierarchy", async () => {
    const repository = new SharePointAdmTaxonomyRepository({} as any);
    const getAllItems = jest.spyOn(repository as any, "getAllItems");
    getAllItems.mockImplementation(async (listTitle: string) => {
      if (listTitle === "TSS_Domains") {
        return [{ Id: 1, Title: "Hạ tầng", DomainCode: "SYS", EnglishName: "Infrastructure", Description: "Mô tả", SortOrder: 2, IsActive: true }];
      }
      if (listTitle === "TSS_Specializations") {
        return [{ Id: 11, Title: "Máy chủ", SpecializationCode: "SYS-SRV", DomainId: { Id: 1, Title: "Hạ tầng" }, Description: "", SortOrder: 3, IsActive: "1" }];
      }
      return [{ Id: 21, Title: "Linux", TechnologyCode: "SYS-SRV-LINUX", SpecializationId: { Id: 11, Title: "Máy chủ" }, Description: "", SortOrder: 4, IsActive: 0 }];
    });

    const snapshot = await repository.getSnapshot();

    expect(snapshot).toEqual({
      domains: [expect.objectContaining({ id: 1, code: "SYS", isActive: true })],
      specializations: [expect.objectContaining({ id: 11, domainId: 1, domainTitle: "Hạ tầng", isActive: true })],
      technologies: [expect.objectContaining({ id: 21, specializationId: 11, specializationTitle: "Máy chủ", isActive: false })],
    });
    expect(getAllItems).toHaveBeenCalledWith("TSS_Specializations", expect.objectContaining({
      select: expect.arrayContaining(["DomainId/Id", "DomainId/Title"]),
      expand: ["DomainId"],
    }));
    expect(getAllItems).toHaveBeenCalledWith("TSS_Technologies", expect.objectContaining({
      select: expect.arrayContaining(["SpecializationId/Id", "SpecializationId/Title"]),
      expand: ["SpecializationId"],
    }));
  });

  it("writes parent lookups through numeric Id fields and never updates a code", async () => {
    const repository = new SharePointAdmTaxonomyRepository({} as any);
    const addItem = jest.spyOn(repository as any, "addItem").mockResolvedValue({ Id: 11, Title: "Máy chủ", SpecializationCode: "SYS-SRV", DomainId: { Id: 1, Title: "Hạ tầng" }, IsActive: true });
    const updateItem = jest.spyOn(repository as any, "updateItem").mockResolvedValue({ Id: 11 });
    jest.spyOn(repository as any, "getSpecializationById").mockResolvedValue({ id: 11, code: "SYS-SRV", title: "Máy chủ", domainId: 1, sortOrder: 3, isActive: true });

    await repository.createSpecialization({ code: "SYS-SRV", title: "Máy chủ", domainId: 1, description: "", sortOrder: 3, isActive: true });
    await repository.updateSpecialization(11, { title: "Máy chủ Linux", domainId: 1, description: "Đã cập nhật", sortOrder: 4, isActive: false });

    expect(addItem).toHaveBeenCalledWith("TSS_Specializations", expect.objectContaining({
      Title: "Máy chủ",
      SpecializationCode: "SYS-SRV",
      DomainIdId: 1,
    }));
    expect(updateItem).toHaveBeenCalledWith("TSS_Specializations", 11, expect.objectContaining({
      Title: "Máy chủ Linux",
      DomainIdId: 1,
      IsActive: false,
    }));
    expect(updateItem.mock.calls[0][2]).not.toHaveProperty("SpecializationCode");
  });
});

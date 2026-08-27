import { AdmTaxonomyViewModel } from "@features/supportOrganization/ui/viewModels/AdmTaxonomyViewModel";

const snapshot = {
  domains: [{ id: 1, code: "SYS", title: "Hạ tầng", sortOrder: 1, isActive: true }],
  specializations: [{ id: 11, code: "SYS-SRV", title: "Máy chủ", domainId: 1, sortOrder: 1, isActive: true }],
  technologies: [{ id: 21, code: "SYS-SRV-LINUX", title: "Linux", specializationId: 11, sortOrder: 1, isActive: false }],
};

describe("AdmTaxonomyViewModel", () => {
  it("loads the taxonomy and filters by search and status", async () => {
    const service = { getSnapshot: jest.fn().mockResolvedValue(snapshot) } as any;
    const viewModel = new AdmTaxonomyViewModel(service);

    await viewModel.load();
    viewModel.setSearchQuery("linux");
    viewModel.setStatusFilter("Inactive");

    expect(viewModel.isLoading).toBe(false);
    expect(viewModel.filteredTechnologies).toEqual([expect.objectContaining({ code: "SYS-SRV-LINUX" })]);
  });

  it("keeps a load error and allows a later retry", async () => {
    const service = {
      getSnapshot: jest.fn()
        .mockRejectedValueOnce(new Error("Không thể tải taxonomy"))
        .mockResolvedValueOnce(snapshot),
    } as any;
    const viewModel = new AdmTaxonomyViewModel(service);

    await viewModel.load();
    expect(viewModel.errorMessage).toBe("Không thể tải taxonomy");
    await viewModel.load();
    expect(viewModel.errorMessage).toBeUndefined();
    expect(viewModel.domains).toHaveLength(1);
  });

  it("reloads after a successful status mutation and exposes mutation failures", async () => {
    const service = {
      getSnapshot: jest.fn().mockResolvedValue(snapshot),
      setTechnologyActive: jest.fn().mockResolvedValue({ ...snapshot.technologies[0], isActive: true }),
    } as any;
    const viewModel = new AdmTaxonomyViewModel(service);
    await viewModel.load();

    await viewModel.setTechnologyActive(21, true);

    expect(service.setTechnologyActive).toHaveBeenCalledWith(21, true);
    expect(service.getSnapshot).toHaveBeenCalledTimes(2);

    service.setTechnologyActive.mockRejectedValueOnce(new Error("Không thể cập nhật"));
    await viewModel.setTechnologyActive(21, false);
    expect(viewModel.errorMessage).toBe("Không thể cập nhật");
  });
});

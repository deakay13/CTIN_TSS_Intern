import type { IEmployeeCapabilityDraft, IEmployeeCapabilitySnapshot } from "@features/supportOrganization/domain/models/EmployeeCapability";
import { EmployeeCapabilityViewModel } from "@features/supportOrganization/ui/viewModels/EmployeeCapabilityViewModel";

const snapshot: IEmployeeCapabilitySnapshot = {
  capabilities: [],
  employees: [],
  domains: [],
  specializations: [],
  projects: [],
};

const draft: IEmployeeCapabilityDraft = {
  employeeId: 12,
  specializationId: 22,
  region: "Miền Bắc",
  maxSupportLevel: "L2",
  capabilityRole: "Engineer",
  effectiveFrom: "2026-08-25T00:00:00.000Z",
  isActive: true,
};

describe("EmployeeCapabilityViewModel", () => {
  test("loads an empty snapshot without leaving a loading state", async () => {
    const service = { getSnapshot: jest.fn().mockResolvedValue(snapshot) } as any;
    const viewModel = new EmployeeCapabilityViewModel(service);

    await viewModel.load();

    expect(viewModel.isLoading).toBe(false);
    expect(viewModel.snapshot.capabilities).toEqual([]);
    expect(viewModel.errorMessage).toBeUndefined();
  });

  test("preserves an error and retry reloads the data", async () => {
    const service = {
      getSnapshot: jest.fn()
        .mockRejectedValueOnce(new Error("Không thể tải dữ liệu"))
        .mockResolvedValueOnce(snapshot),
    } as any;
    const viewModel = new EmployeeCapabilityViewModel(service);

    await viewModel.load();
    expect(viewModel.errorMessage).toBe("Không thể tải dữ liệu");
    await viewModel.retry();

    expect(viewModel.errorMessage).toBeUndefined();
  });

  test("forwards project paging requests without adding them to the snapshot", async () => {
    const service = {
      getProjectPage: jest.fn().mockResolvedValue({ items: [{ id: 35, code: "PRJ-CRM", title: "CRM", isActive: true }], nextLink: "next-page" }),
    } as any;
    const viewModel = new EmployeeCapabilityViewModel(service);

    await expect(viewModel.getProjectPage("CRM", "current-page")).resolves.toMatchObject({ nextLink: "next-page" });
    expect(service.getProjectPage).toHaveBeenCalledWith("CRM", "current-page");
    expect(viewModel.snapshot.projects).toEqual([]);
  });

  test("saves a new record and reloads on success", async () => {
    const service = {
      getSnapshot: jest.fn().mockResolvedValue(snapshot),
      create: jest.fn().mockResolvedValue({ id: 1 }),
      update: jest.fn(),
    } as any;
    const viewModel = new EmployeeCapabilityViewModel(service);

    const saved = await viewModel.save(draft);

    expect(saved).toBe(true);
    expect(service.create).toHaveBeenCalledWith(draft);
    expect(service.getSnapshot).toHaveBeenCalledTimes(1);
    expect(viewModel.isSaving).toBe(false);
  });

  test("saves an existing record through update", async () => {
    const service = {
      getSnapshot: jest.fn().mockResolvedValue(snapshot),
      create: jest.fn(),
      update: jest.fn().mockResolvedValue({ id: 10 }),
    } as any;
    const viewModel = new EmployeeCapabilityViewModel(service);

    await viewModel.save(draft, 10);

    expect(service.update).toHaveBeenCalledWith(10, draft);
    expect(service.create).not.toHaveBeenCalled();
  });
});

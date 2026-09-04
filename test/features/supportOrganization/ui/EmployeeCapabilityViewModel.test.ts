import type {
  IEmployeeCapabilityBatchDraft,
  IEmployeeCapabilityDraft,
  IEmployeeCapabilitySnapshot,
} from "@features/supportOrganization/domain/models/EmployeeCapability";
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

const batchDraft: IEmployeeCapabilityBatchDraft = {
  employeeId: 12,
  rows: [{ domainId: 3, specializationId: 22, maxSupportLevel: "L2", capabilityRole: "Engineer" }],
  region: draft.region,
  effectiveFrom: draft.effectiveFrom,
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

  test("saves a capability batch and reloads the matrix", async () => {
    const service = {
      getSnapshot: jest.fn().mockResolvedValue(snapshot),
      createMany: jest.fn().mockResolvedValue([{ id: 1 }]),
    } as any;
    const viewModel = new EmployeeCapabilityViewModel(service);

    const saved = await viewModel.saveBatch(batchDraft);

    expect(saved).toBe(true);
    expect(service.createMany).toHaveBeenCalledWith(batchDraft);
    expect(service.getSnapshot).toHaveBeenCalledTimes(1);
    expect(viewModel.isSaving).toBe(false);
  });

  test("returns success when create succeeds but the refresh fails", async () => {
    const service = {
      create: jest.fn().mockResolvedValue({ id: 1 }),
      getSnapshot: jest.fn().mockRejectedValue(new Error("Mất kết nối")),
    } as any;
    const viewModel = new EmployeeCapabilityViewModel(service);

    await expect(viewModel.save(draft)).resolves.toBe(true);

    expect(viewModel.errorMessage).toBeUndefined();
    expect(viewModel.refreshErrorMessage).toContain("Đã lưu năng lực");
  });

  test("keeps mutation errors separate and does not attempt refresh", async () => {
    const service = {
      create: jest.fn().mockRejectedValue(new Error("Trùng năng lực")),
      getSnapshot: jest.fn(),
    } as any;
    const viewModel = new EmployeeCapabilityViewModel(service);

    await expect(viewModel.save(draft)).resolves.toBe(false);

    expect(viewModel.errorMessage).toBe("Trùng năng lực");
    expect(viewModel.refreshErrorMessage).toBeUndefined();
    expect(service.getSnapshot).not.toHaveBeenCalled();
  });

  test("retries only the failed refresh", async () => {
    const service = {
      create: jest.fn().mockResolvedValue({ id: 1 }),
      getSnapshot: jest.fn()
        .mockRejectedValueOnce(new Error("Mất kết nối"))
        .mockResolvedValueOnce(snapshot),
    } as any;
    const viewModel = new EmployeeCapabilityViewModel(service);

    await viewModel.save(draft);
    await expect(viewModel.retryRefresh()).resolves.toBe(true);

    expect(service.create).toHaveBeenCalledTimes(1);
    expect(viewModel.refreshErrorMessage).toBeUndefined();
    expect(viewModel.isRefreshing).toBe(false);
  });

  test("keeps batch creation successful when only its refresh fails", async () => {
    const service = {
      createMany: jest.fn().mockResolvedValue([{ id: 1 }]),
      getSnapshot: jest.fn().mockRejectedValue(new Error("Mất kết nối")),
    } as any;
    const viewModel = new EmployeeCapabilityViewModel(service);

    await expect(viewModel.saveBatch(batchDraft)).resolves.toBe(true);
    expect(viewModel.refreshErrorMessage).toContain("Đã lưu năng lực");
  });

  test("keeps a status mutation successful when only its refresh fails", async () => {
    const service = {
      setActive: jest.fn().mockResolvedValue(undefined),
      getSnapshot: jest.fn().mockRejectedValue(new Error("Mất kết nối")),
    } as any;
    const viewModel = new EmployeeCapabilityViewModel(service);

    await expect(viewModel.setActive(1, false)).resolves.toBe(true);
    expect(viewModel.refreshErrorMessage).toContain("Đã lưu năng lực");
  });
});

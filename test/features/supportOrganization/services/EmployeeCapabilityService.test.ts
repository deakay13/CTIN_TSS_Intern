import type { IAdmActionAuthorizer } from "@features/supportAccess/services/AdmAccessService";
import type {
  IEmployeeCapability,
  IEmployeeCapabilityBatchDraft,
  IEmployeeCapabilityDraft,
  IEmployeeCapabilitySnapshot,
} from "@features/supportOrganization/domain/models/EmployeeCapability";
import type { IEmployeeCapabilityRepository } from "@features/supportOrganization/repositories/IEmployeeCapabilityRepository";
import { EmployeeCapabilityService } from "@features/supportOrganization/services/EmployeeCapabilityService";

const draft: IEmployeeCapabilityDraft = {
  employeeId: 12,
  specializationId: 22,
  region: "Miền Bắc",
  maxSupportLevel: "L2",
  effectiveFrom: "2026-08-25T00:00:00.000Z",
  effectiveTo: "2026-12-31T00:00:00.000Z",
  isActive: true,
};

const batchDraft: IEmployeeCapabilityBatchDraft = {
  employeeId: draft.employeeId,
  rows: [
    { domainId: 3, specializationId: 22, maxSupportLevel: "L2" },
    { domainId: 3, specializationId: 23, maxSupportLevel: "L3" },
  ],
  region: draft.region,
  effectiveFrom: draft.effectiveFrom,
  effectiveTo: draft.effectiveTo,
  isActive: draft.isActive,
};

const existing: IEmployeeCapability = {
  id: 10,
  capabilityKey: "EMP:12|SP:NETWORK-ROUTING|RG:Miền Bắc|ROLE:Engineer|PRJ:PRJ-CRM",
  employeeTitle: "Nguyễn Văn An",
  specializationTitle: "Định tuyến mạng",
  specializationCode: "NETWORK-ROUTING",
  domainId: 3,
  domainTitle: "Hạ tầng",
  capabilityRole: "Engineer",
  projectId: 35,
  projectTitle: "CRM",
  projectCode: "PRJ-CRM",
  ...draft,
};

const snapshot = (capabilities: readonly IEmployeeCapability[] = []): IEmployeeCapabilitySnapshot => ({
  capabilities,
  employees: [{ id: 12, title: "Nguyễn Văn An", isActive: true }],
  domains: [{ id: 3, title: "Hạ tầng", isActive: true }],
  specializations: [{ id: 22, code: "NETWORK-ROUTING", title: "Định tuyến mạng", domainId: 3, isActive: true }],
  projects: [{ id: 35, code: "PRJ-CRM", title: "CRM", isActive: true }],
});

const repositoryFake = (currentSnapshot = snapshot()): jest.Mocked<IEmployeeCapabilityRepository> => ({
  getSnapshot: jest.fn().mockResolvedValue(currentSnapshot),
  getByCapabilityKey: jest.fn(),
  create: jest.fn().mockResolvedValue(existing),
  createMany: jest.fn().mockResolvedValue([existing]),
  update: jest.fn().mockResolvedValue(existing),
});

const authorizer = (): jest.Mocked<IAdmActionAuthorizer> => ({ require: jest.fn() });

describe("EmployeeCapabilityService", () => {
  test("requires adm.team.manage before reading or changing capability data", async () => {
    const repository = repositoryFake();
    const access = authorizer();
    const service = new EmployeeCapabilityService(repository, access);

    await service.getSnapshot();
    await service.create(draft);

    expect(access.require).toHaveBeenCalledWith("adm.team.manage");
    expect(access.require).toHaveBeenCalledTimes(2);
  });

  test("validates a batch once and sends one persistence item per specialization", async () => {
    const baseSnapshot = snapshot();
    const repository = repositoryFake({
      ...baseSnapshot,
      specializations: [
        ...baseSnapshot.specializations,
        { id: 23, code: "DATABASE", title: "Cơ sở dữ liệu", domainId: 3, isActive: true },
      ],
    });
    const service = new EmployeeCapabilityService(repository, authorizer());

    await service.createMany(batchDraft);

    expect(repository.getSnapshot).toHaveBeenCalledTimes(1);
    expect(repository.createMany).toHaveBeenCalledWith([
      expect.objectContaining({
        draft: expect.objectContaining({ specializationId: 22, maxSupportLevel: "L2" }),
        capabilityKey: expect.stringContaining("SP:NETWORK-ROUTING"),
      }),
      expect.objectContaining({
        draft: expect.objectContaining({ specializationId: 23, maxSupportLevel: "L3" }),
        capabilityKey: expect.stringContaining("SP:DATABASE"),
      }),
    ]);
    expect(repository.create).not.toHaveBeenCalled();
  });

  test("rejects the complete batch when one generated capability key already exists", async () => {
    const baseSnapshot = snapshot();
    const repository = repositoryFake({
      ...baseSnapshot,
      capabilities: [existing],
      specializations: [
        ...baseSnapshot.specializations,
        { id: 23, code: "DATABASE", title: "Cơ sở dữ liệu", domainId: 3, isActive: true },
      ],
    });
    const service = new EmployeeCapabilityService(repository, authorizer());

    await expect(service.createMany(batchDraft)).rejects.toThrow("Capability đã tồn tại");
    expect(repository.createMany).not.toHaveBeenCalled();
  });

  test("rejects an inactive employee before persistence", async () => {
    const invalidSnapshot = snapshot();
    const repository = repositoryFake({
      ...invalidSnapshot,
      employees: [{ ...invalidSnapshot.employees[0], isActive: false }],
    });
    const service = new EmployeeCapabilityService(repository, authorizer());

    await expect(service.create(draft)).rejects.toThrow("Nhân sự được chọn không còn hoạt động.");
    expect(repository.create).not.toHaveBeenCalled();
  });

  test("rejects duplicate capabilities, including inactive records with the same identity", async () => {
    const repository = repositoryFake(snapshot([{ ...existing, isActive: false }]));
    const service = new EmployeeCapabilityService(repository, authorizer());

    await expect(service.create(draft)).rejects.toThrow("Capability đã tồn tại.");
    expect(repository.getSnapshot).toHaveBeenCalledTimes(1);
    expect(repository.create).not.toHaveBeenCalled();
  });

  test("turns a SharePoint uniqueness failure into the same business message", async () => {
    const repository = repositoryFake();
    repository.create.mockRejectedValue(new Error("The duplicate values are not allowed."));
    const service = new EmployeeCapabilityService(repository, authorizer());

    await expect(service.create(draft)).rejects.toThrow("Capability đã tồn tại.");
  });

  test("uses one snapshot to validate an update and preserves immutable identity", async () => {
    const repository = repositoryFake(snapshot([existing]));
    const service = new EmployeeCapabilityService(repository, authorizer());

    await expect(service.update(10, { ...draft, region: "Miền Nam" })).rejects.toThrow(
      "Không thể thay đổi Nhân sự, Lĩnh vực, Chuyên môn, Công nghệ hoặc Khu vực của bản ghi đã tạo.",
    );
    expect(repository.getSnapshot).toHaveBeenCalledTimes(1);
    expect(repository.update).not.toHaveBeenCalled();
  });

  test("updates status with the current mutable level and effective period", async () => {
    const repository = repositoryFake(snapshot([existing]));
    const service = new EmployeeCapabilityService(repository, authorizer());

    await service.setActive(10, false);

    expect(repository.update).toHaveBeenCalledWith(10, {
      maxSupportLevel: "L2",
      effectiveFrom: "2026-08-25T00:00:00.000Z",
      effectiveTo: "2026-12-31T00:00:00.000Z",
      isActive: false,
    });
  });

  test("imports valid new rows in one repository call and skips duplicates", async () => {
    const repository = repositoryFake(snapshot([existing]));
    const service = new EmployeeCapabilityService(repository, authorizer());
    const newDraft: IEmployeeCapabilityDraft = { ...draft, region: "Miền Nam" };

    const created = await service.importMany([draft, newDraft, newDraft]);

    expect(created).toEqual([existing]);
    expect(repository.getSnapshot).toHaveBeenCalledTimes(1);
    expect(repository.createMany).toHaveBeenCalledTimes(1);
    expect(repository.createMany).toHaveBeenCalledWith([
      expect.objectContaining({ draft: expect.objectContaining({ region: "Miền Nam", domainId: 3 }) }),
    ]);
  });
});

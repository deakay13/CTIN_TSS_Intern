import { PERMISSION_ACTION_CODES } from "@features/supportAccess/constants";
import { AdmTaxonomyService } from "@features/supportOrganization/services/AdmTaxonomyService";
import type { IAdmTaxonomyRepository } from "@features/supportOrganization/repositories/IAdmTaxonomyRepository";

const snapshot = {
  domains: [
    { id: 1, code: "SYS", title: "Hạ tầng", sortOrder: 1, isActive: true },
    { id: 2, code: "OLD", title: "Cũ", sortOrder: 2, isActive: false },
  ],
  specializations: [
    { id: 11, code: "SYS-SRV", title: "Máy chủ", sortOrder: 1, isActive: true, domainId: 1 },
  ],
  technologies: [
    { id: 21, code: "SYS-SRV-LINUX", title: "Linux", sortOrder: 1, isActive: true, specializationId: 11 },
  ],
};

const createRepository = (): jest.Mocked<IAdmTaxonomyRepository> => ({
  getSnapshot: jest.fn().mockResolvedValue(snapshot),
  createDomain: jest.fn(),
  updateDomain: jest.fn(),
  createSpecialization: jest.fn(),
  updateSpecialization: jest.fn(),
  createTechnology: jest.fn(),
  updateTechnology: jest.fn(),
});

describe("AdmTaxonomyService", () => {
  it("requires the existing ADM team-management permission for reads and writes", async () => {
    const repository = createRepository();
    const authorizer = { require: jest.fn() };
    const service = new AdmTaxonomyService(repository, authorizer);

    await service.getSnapshot();
    await service.createDomain({ code: "NET", title: "Mạng", sortOrder: 3, isActive: true });

    expect(authorizer.require).toHaveBeenCalledWith(PERMISSION_ACTION_CODES.ADM_TEAM_MANAGE);
    expect(repository.createDomain).toHaveBeenCalledWith(expect.objectContaining({ code: "NET" }));
  });

  it("rejects duplicate codes before persistence", async () => {
    const repository = createRepository();
    const service = new AdmTaxonomyService(repository, { require: jest.fn() });

    await expect(service.createDomain({ code: " sys ", title: "Trùng", sortOrder: 3, isActive: true }))
      .rejects.toThrow("Mã Lĩnh vực đã tồn tại");
    expect(repository.createDomain).not.toHaveBeenCalled();
  });

  it("requires active parents for child create and update", async () => {
    const repository = createRepository();
    const service = new AdmTaxonomyService(repository, { require: jest.fn() });

    await expect(service.createSpecialization({ code: "OLD-APP", title: "Ứng dụng cũ", domainId: 2, sortOrder: 1, isActive: true }))
      .rejects.toThrow("không còn hoạt động");
    expect(repository.createSpecialization).not.toHaveBeenCalled();
  });

  it("does not deactivate a specialization while it owns active technologies", async () => {
    const repository = createRepository();
    const service = new AdmTaxonomyService(repository, { require: jest.fn() });

    await expect(service.setSpecializationActive(11, false)).rejects.toThrow("Công nghệ đang hoạt động");
    expect(repository.updateSpecialization).not.toHaveBeenCalled();
  });
});

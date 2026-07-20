jest.mock("@core/repositories/DepartmentRepository", () => ({
  __esModule: true,
  SRMRole: {
    Manager: "Manager",
    UnitManager: "UnitManager",
    Employee: "Employee",
  },
  default: jest.fn(),
}));

jest.mock("@features/categories", () => ({
  __esModule: true,
  CategoryRepository: jest.fn(),
}));

import { SRMRole } from "@core/repositories/DepartmentRepository";
import type { IProject } from "../../../../src/features/projects/models/IProject";
import ProjectRepository from "../../../../src/features/projects/repositories/ProjectRepository";
import ProjectService from "../../../../src/features/projects/services/ProjectService";

const CREATOR_EMAIL = "unit.manager@ctin.vn";
const OWN_DEPARTMENT_EMAILS = [CREATOR_EMAIL, "own.leader@ctin.vn"];

function createProject(overrides: Partial<IProject> = {}): IProject {
  return {
    id: 1,
    internalCode: "BU1AM26001",
    title: "Dự án kiểm thử",
    description: "",
    customer: "Khách hàng",
    businessUnitCode: "BU1",
    am: "am@ctin.vn",
    technologyIds: [1],
    leaderEmail: "other.leader@ctin.vn",
    memberIds: [],
    memberEmails: [],
    isSyncedFromPMS: false,
    isDeleted: false,
    histories: [],
    createdAt: "2026-07-20T00:00:00Z",
    modifiedAt: "2026-07-20T00:00:00Z",
    authorEmail: CREATOR_EMAIL,
    ...overrides,
  };
}

interface ICreateServiceOptions {
  role?: SRMRole;
  departmentEmails?: string[];
  categories?: Array<{ id: number; isFinish: boolean }>;
}

function createService(
  project: IProject,
  options: ICreateServiceOptions = {},
) {
  const role = options.role ?? SRMRole.UnitManager;
  const departmentEmails = options.departmentEmails ?? OWN_DEPARTMENT_EMAILS;
  const projectRepository = {
    context: {},
    getById: jest.fn().mockResolvedValue(project),
    delete: jest.fn().mockResolvedValue(undefined),
  };
  const departmentRepository = {
    getUserSRMRole: jest.fn().mockResolvedValue(role),
    getEmployeeProfile: jest.fn().mockResolvedValue({ deptCode: "BU1" }),
    getEmailsByDeptCode: jest.fn().mockResolvedValue(departmentEmails),
  };
  const service = new ProjectService(
    projectRepository as never,
    departmentRepository as never,
  );

  (service as unknown as { categoriesCache: unknown[] }).categoriesCache =
    options.categories ?? [];

  return { service, projectRepository, departmentRepository };
}

describe("ProjectService UnitManager creator permissions", () => {
  it("allows the creator to edit when the Leader belongs to another department", () => {
    const project = createProject();
    const { service } = createService(project);

    expect(
      service.canEdit(
        SRMRole.UnitManager,
        project,
        CREATOR_EMAIL,
        OWN_DEPARTMENT_EMAILS,
      ),
    ).toBe(true);
  });

  it("does not allow another UnitManager to edit a cross-department project", () => {
    const project = createProject({ authorEmail: "another.creator@ctin.vn" });
    const { service } = createService(project);

    expect(
      service.canEdit(
        SRMRole.UnitManager,
        project,
        CREATOR_EMAIL,
        OWN_DEPARTMENT_EMAILS,
      ),
    ).toBe(false);
  });

  it("keeps a project created by the UnitManager in department scope", async () => {
    const project = createProject();
    const repository = Object.create(ProjectRepository.prototype) as ProjectRepository;
    jest.spyOn(repository, "getAll").mockResolvedValue([project]);

    const result = await repository.getProjectsByScope(
      "department",
      CREATOR_EMAIL,
      [],
    );

    expect(result).toEqual([project]);
  });

  it("allows the creator to open project details when the Leader is cross-department", async () => {
    const project = createProject();
    const { service } = createService(project);

    const result = await service.getById(project.id, CREATOR_EMAIL, {
      role: SRMRole.UnitManager,
      scope: "department",
      departmentCode: "BU1",
    });

    expect(result).toEqual(project);
  });

  it("does not unlock a finished project for its UnitManager creator", () => {
    const project = createProject({ milestoneId: 99 });
    const { service } = createService(project);
    (service as unknown as { categoriesCache: unknown[] }).categoriesCache = [
      { id: 99, isFinish: true },
    ];

    expect(
      service.canEdit(
        SRMRole.UnitManager,
        project,
        CREATOR_EMAIL,
        OWN_DEPARTMENT_EMAILS,
      ),
    ).toBe(false);
  });

  it("allows the creator to delete when there are no cross-department members", async () => {
    const project = createProject();
    const { service, projectRepository } = createService(project);

    await service.delete(project.id, CREATOR_EMAIL);

    expect(projectRepository.delete).toHaveBeenCalledWith(project.id);
  });

  it("allows the creator to delete with a cross-department member", async () => {
    const project = createProject({ memberEmails: ["outside.member@ctin.vn"] });
    const { service, projectRepository } = createService(project);

    await service.delete(project.id, CREATOR_EMAIL);

    expect(projectRepository.delete).toHaveBeenCalledWith(project.id);
  });

  it("blocks a non-creator UnitManager when a member is cross-department", async () => {
    const project = createProject({
      authorEmail: "another.creator@ctin.vn",
      leaderEmail: "own.leader@ctin.vn",
      memberEmails: ["outside.member@ctin.vn"],
    });
    const { service, projectRepository } = createService(project);

    await expect(service.delete(project.id, CREATOR_EMAIL)).rejects.toThrow(
      "Bạn không có quyền xóa dự án này.",
    );
    expect(projectRepository.delete).not.toHaveBeenCalled();
  });

  it("blocks the UnitManager creator when the project is finished", async () => {
    const project = createProject({ milestoneId: 99 });
    const { service, projectRepository } = createService(project, {
      categories: [{ id: 99, isFinish: true }],
    });

    await expect(service.delete(project.id, CREATOR_EMAIL)).rejects.toThrow(
      "Bạn không có quyền xóa dự án này.",
    );
    expect(projectRepository.delete).not.toHaveBeenCalled();
  });

  it("does not allow an Employee leader to delete", async () => {
    const project = createProject({ leaderEmail: CREATOR_EMAIL });
    const { service, projectRepository } = createService(project, {
      role: SRMRole.Employee,
    });

    await expect(service.delete(project.id, CREATOR_EMAIL)).rejects.toThrow(
      "Bạn không có quyền xóa dự án này.",
    );
    expect(projectRepository.delete).not.toHaveBeenCalled();
  });

  it("keeps Manager delete permission for finished cross-department projects", async () => {
    const project = createProject({
      milestoneId: 99,
      memberEmails: ["outside.member@ctin.vn"],
    });
    const { service, projectRepository } = createService(project, {
      role: SRMRole.Manager,
      categories: [{ id: 99, isFinish: true }],
    });

    await service.delete(project.id, CREATOR_EMAIL);

    expect(projectRepository.delete).toHaveBeenCalledWith(project.id);
  });
});

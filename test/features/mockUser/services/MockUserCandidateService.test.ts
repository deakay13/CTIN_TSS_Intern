import { MockUserCandidateService } from "../../../../src/features/mockUser/services/MockUserCandidateService";
import { TEAM_MEMBER_ROLES, TSS_ROLES } from "../../../../src/features/supportOrganization/constants";
import type {
  ISupportTeam,
  ITeamMember,
  ITssEmployee,
} from "../../../../src/features/supportOrganization/domain/models";
import type { ISupportTeamRepository } from "../../../../src/features/supportOrganization/repositories/ISupportTeamRepository";
import type { ITssEmployeeRepository } from "../../../../src/features/supportOrganization/repositories/ITssEmployeeRepository";

const team = (overrides: Partial<ISupportTeam> = {}): ISupportTeam => ({
  id: "team-1",
  teamCode: "HTKT-MB",
  teamName: "Nhóm HTKT miền Bắc",
  status: "Active",
  createdDate: "2026-01-01",
  modifiedDate: "2026-01-01",
  ...overrides,
});

const member = (overrides: Partial<ITeamMember> = {}): ITeamMember => ({
  id: "member-1",
  teamId: "team-1",
  employeeId: "NV001",
  roleInTeam: TEAM_MEMBER_ROLES.PRIMARY_LEADER,
  status: "Active",
  joinedDate: "2026-01-01",
  ...overrides,
});

const employee = (overrides: Partial<ITssEmployee> = {}): ITssEmployee => ({
  id: "employee-1",
  employeeId: "NV001",
  upn: "leader@ctin.vn",
  displayName: "Nguyễn Văn A",
  email: "leader@ctin.vn",
  jobTitle: "Trưởng nhóm",
  departmentId: "HTKT",
  departmentName: "Hỗ trợ kỹ thuật",
  isTssAllocated: true,
  tssRole: TSS_ROLES.MANAGER,
  status: "Active",
  createdDate: "2026-01-01",
  modifiedDate: "2026-01-01",
  ...overrides,
});

describe("MockUserCandidateService", () => {
  it("loads each source once and returns unique system administrators and primary leaders", async () => {
    const teams = [team()];
    const members = [member()];
    const employees = [
      employee({
        id: "admin-1",
        employeeId: "ADMIN001",
        email: "ADMIN@ctin.vn",
        upn: "ADMIN@ctin.vn",
        displayName: "Quản trị viên",
        tssRole: TSS_ROLES.SYSTEM_ADMIN,
      }),
      employee(),
      employee({
        id: "duplicate-admin",
        employeeId: "ADMIN002",
        email: " admin@ctin.vn ",
        upn: "admin@ctin.vn",
        tssRole: TSS_ROLES.SYSTEM_ADMIN,
      }),
    ];
    const teamRepository = {
      getAllTeams: jest.fn().mockResolvedValue(teams),
      getAllMembers: jest.fn().mockResolvedValue(members),
    } as Pick<ISupportTeamRepository, "getAllTeams" | "getAllMembers">;
    const employeeRepository = {
      getAllForSynchronization: jest.fn().mockResolvedValue(employees),
    } as Pick<ITssEmployeeRepository, "getAllForSynchronization">;

    const result = await new MockUserCandidateService(teamRepository, employeeRepository).listCandidates();

    expect(teamRepository.getAllTeams).toHaveBeenCalledTimes(1);
    expect(teamRepository.getAllMembers).toHaveBeenCalledTimes(1);
    expect(employeeRepository.getAllForSynchronization).toHaveBeenCalledTimes(1);
    expect(result).toEqual([
      {
        email: "admin@ctin.vn",
        displayName: "Quản trị viên (Quản trị hệ thống)",
        description: "Toàn quyền quản trị TSS",
        role: "SystemAdmin",
      },
      {
        email: "leader@ctin.vn",
        displayName: "Nguyễn Văn A (HTKT-MB)",
        description: "Trưởng nhóm: Nhóm HTKT miền Bắc",
        role: "TeamLeader",
      },
    ]);
  });

  it("ignores inactive teams and members that are not active primary leaders", async () => {
    const teamRepository = {
      getAllTeams: jest.fn().mockResolvedValue([
        team(),
        team({ id: "team-2", teamCode: "HTKT-MN", status: "Inactive" }),
      ]),
      getAllMembers: jest.fn().mockResolvedValue([
        member({ id: "inactive", status: "Inactive" }),
        member({ id: "regular", roleInTeam: TEAM_MEMBER_ROLES.MEMBER }),
        member({ id: "inactive-team", teamId: "team-2" }),
      ]),
    } as Pick<ISupportTeamRepository, "getAllTeams" | "getAllMembers">;
    const employeeRepository = {
      getAllForSynchronization: jest.fn().mockResolvedValue([employee()]),
    } as Pick<ITssEmployeeRepository, "getAllForSynchronization">;

    const result = await new MockUserCandidateService(teamRepository, employeeRepository).listCandidates();

    expect(result).toEqual([]);
  });

  it("propagates source failures so the UI can offer a retry", async () => {
    const teamRepository = {
      getAllTeams: jest.fn().mockRejectedValue(new Error("SharePoint unavailable")),
      getAllMembers: jest.fn().mockResolvedValue([]),
    } as Pick<ISupportTeamRepository, "getAllTeams" | "getAllMembers">;
    const employeeRepository = {
      getAllForSynchronization: jest.fn().mockResolvedValue([]),
    } as Pick<ITssEmployeeRepository, "getAllForSynchronization">;

    await expect(
      new MockUserCandidateService(teamRepository, employeeRepository).listCandidates(),
    ).rejects.toThrow("SharePoint unavailable");
  });
});

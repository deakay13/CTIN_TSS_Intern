import { TEAM_MEMBER_ROLES, TSS_ROLES } from "@features/supportOrganization/constants";
import type {
  ISupportTeamRepository,
  ITssEmployeeRepository,
} from "@features/supportOrganization/repositories";
import type { ITeamMember } from "@features/supportOrganization/domain/models";
import type { IMockUserOption } from "../types";

type MockUserTeamRepository = Pick<ISupportTeamRepository, "getAllTeams" | "getAllMembers">;
type MockUserEmployeeRepository = Pick<ITssEmployeeRepository, "getAllForSynchronization">;

export class MockUserCandidateService {
  public constructor(
    private readonly teamRepository: MockUserTeamRepository,
    private readonly employeeRepository: MockUserEmployeeRepository,
  ) {}

  public async listCandidates(): Promise<IMockUserOption[]> {
    const [teams, members, employees] = await Promise.all([
      this.teamRepository.getAllTeams(),
      this.teamRepository.getAllMembers(),
      this.employeeRepository.getAllForSynchronization(),
    ]);
    const options: IMockUserOption[] = [];
    const seenEmails = new Set<string>();

    employees.forEach((employee) => {
      if (employee.tssRole !== TSS_ROLES.SYSTEM_ADMIN) return;
      this.addOption(options, seenEmails, employee.email, {
        displayName: `${employee.displayName} (Quản trị hệ thống)`,
        description: "Toàn quyền quản trị TSS",
        role: "SystemAdmin",
      });
    });

    const employeeByIdentity = new Map<string, typeof employees[number]>();
    employees.forEach((employee) => {
      [employee.employeeId, employee.email, employee.upn].forEach((identity) => {
        const normalizedIdentity = this.normalize(identity);
        if (normalizedIdentity) employeeByIdentity.set(normalizedIdentity, employee);
      });
    });
    const activePrimaryLeadersByTeam = new Map<string, ITeamMember[]>();
    members.forEach((member) => {
      if (
        member.status !== "Active" ||
        member.roleInTeam !== TEAM_MEMBER_ROLES.PRIMARY_LEADER
      ) return;
      const current = activePrimaryLeadersByTeam.get(member.teamId) || [];
      activePrimaryLeadersByTeam.set(member.teamId, current.concat(member));
    });

    teams.forEach((team) => {
      if (team.status !== "Active") return;
      const leaders = activePrimaryLeadersByTeam.get(team.id) || [];
      leaders.forEach((leader) => {
        const employee = employeeByIdentity.get(this.normalize(leader.employeeId));
        if (!employee) return;
        this.addOption(options, seenEmails, employee.email, {
          displayName: `${employee.displayName} (${team.teamCode})`,
          description: `Trưởng nhóm: ${team.teamName}`,
          role: "TeamLeader",
        });
      });
    });

    return options;
  }

  private addOption(
    options: IMockUserOption[],
    seenEmails: Set<string>,
    email: string,
    option: Omit<IMockUserOption, "email">,
  ): void {
    const normalizedEmail = this.normalize(email);
    if (!normalizedEmail || seenEmails.has(normalizedEmail)) return;
    seenEmails.add(normalizedEmail);
    options.push({ email: normalizedEmail, ...option });
  }

  private normalize(value: string): string {
    return value.trim().toLowerCase();
  }
}

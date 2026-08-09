import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";
import ListRepository from "@core/repositories/ListRepository";
import { ISupportTeam, ITeamMember, ITssEmployee } from "../domain/models";
import { getEmployeeIdentityCandidates, normalizeEmployeeIdentity } from "../domain/EmployeeIdentity";
import { ISupportTeamRepository } from "./ISupportTeamRepository";
import { SharePointTssEmployeeRepository } from "./SharePointTssEmployeeRepository";
import {
  SUPPORT_TEAM_FIELDS,
  SUPPORT_TEAM_SELECT_FIELDS,
  TEAM_MEMBER_FIELDS,
  TEAM_MEMBER_SELECT_FIELDS,
  TEAM_MEMBER_EXPAND_FIELDS,
} from "../config/supportOrganizationSharePointSchema";

type SharePointListItem = Record<string, unknown>;

export class SharePointSupportTeamRepository
  extends ListRepository
  implements ISupportTeamRepository
{
  public constructor(
    context: WebPartContext,
    private readonly teamsListTitle: string = "TSS_SupportTeams",
    private readonly membersListTitle: string = "TSS_TeamMembers"
  ) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getAllTeams(): Promise<ISupportTeam[]> {
    const items = await this.getAllItems<SharePointListItem>(this.teamsListTitle, {
      select: [...SUPPORT_TEAM_SELECT_FIELDS],
    });
    return items.map((item) => this.mapTeam(item));
  }

  public async getTeamById(id: string): Promise<ISupportTeam | null> {
    try {
      const item = await this.getItemById<SharePointListItem>(this.teamsListTitle, Number(id), {
        select: [...SUPPORT_TEAM_SELECT_FIELDS],
      });
      return item ? this.mapTeam(item) : null;
    } catch {
      return null;
    }
  }

  public async getTeamByCode(teamCode: string): Promise<ISupportTeam | null> {
    const teams = await this.getAllTeams();
    return teams.find((t) => t.teamCode.toLowerCase() === teamCode.toLowerCase()) || null;
  }

  public async addTeam(team: Omit<ISupportTeam, "id" | "createdDate" | "modifiedDate">): Promise<ISupportTeam> {
    const payload = {
      [SUPPORT_TEAM_FIELDS.teamCode]: team.teamCode,
      [SUPPORT_TEAM_FIELDS.teamName]: team.teamName,
      [SUPPORT_TEAM_FIELDS.region]: team.region,
      [SUPPORT_TEAM_FIELDS.isActive]: team.status === "Active",
      [SUPPORT_TEAM_FIELDS.description]: team.description || "",
    };

    console.log(
      "[SHAREPOINT_ADD_TEAM_PAYLOAD]",
      JSON.stringify(
        {
          listTitle: this.teamsListTitle,
          payload,
          timestamp: new Date().toISOString(),
        },
        null,
        2
      )
    );

    const created = await this.addItem<SharePointListItem>(this.teamsListTitle, payload);
    const mapped = this.mapTeam(created);

    console.log(
      "[SHAREPOINT_ADD_TEAM_RESPONSE]",
      JSON.stringify(
        {
          listTitle: this.teamsListTitle,
          createdRawItem: created,
          mappedTeam: mapped,
          timestamp: new Date().toISOString(),
        },
        null,
        2
      )
    );

    return mapped;
  }

  public async updateTeam(id: string, updates: Partial<ISupportTeam>): Promise<ISupportTeam> {
    const payload: Record<string, unknown> = {};
    if (updates.teamCode !== undefined) payload[SUPPORT_TEAM_FIELDS.teamCode] = updates.teamCode;
    if (updates.teamName !== undefined) payload[SUPPORT_TEAM_FIELDS.teamName] = updates.teamName;
    if (updates.region !== undefined) payload[SUPPORT_TEAM_FIELDS.region] = updates.region;
    if (updates.status !== undefined) payload[SUPPORT_TEAM_FIELDS.isActive] = updates.status === "Active";
    if (updates.description !== undefined) payload[SUPPORT_TEAM_FIELDS.description] = updates.description;

    await this.updateItem(this.teamsListTitle, Number(id), payload);
    const updated = await this.getTeamById(id);
    if (!updated) throw new Error(`Không tìm thấy nhóm hỗ trợ id=${id} sau khi cập nhật.`);
    return updated;
  }

  public async getTeamMembers(teamId: string): Promise<ITeamMember[]> {
    const items = await this.getAllItems<SharePointListItem>(this.membersListTitle, {
      select: [...TEAM_MEMBER_SELECT_FIELDS],
      expand: [...TEAM_MEMBER_EXPAND_FIELDS],
    });
    return (await this.mapMembers(items))
      .filter((member) => member.teamId === teamId);
  }

  public async getAllMembers(): Promise<ITeamMember[]> {
    const items = await this.getAllItems<SharePointListItem>(this.membersListTitle, {
      select: [...TEAM_MEMBER_SELECT_FIELDS],
      expand: [...TEAM_MEMBER_EXPAND_FIELDS],
    });
    return this.mapMembers(items);
  }

  public async getActiveTeamsByMemberEmail(email: string): Promise<ISupportTeam[]> {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail) {
      return [];
    }

    const escapedEmail = normalizedEmail.replace(/'/g, "''");
    const members = await this.getAllItems<SharePointListItem>(this.membersListTitle, {
      filter: `EmployeeId/EMail eq '${escapedEmail}'`,
      select: [...TEAM_MEMBER_SELECT_FIELDS],
      expand: [...TEAM_MEMBER_EXPAND_FIELDS],
    });
    const teamIds = Array.from(new Set(members.map((item) => this.extractLookupId(item[TEAM_MEMBER_FIELDS.teamId]))));
    const teams = await Promise.all(teamIds.filter(Boolean).map((teamId) => this.getTeamById(teamId)));
    return teams.filter((team): team is ISupportTeam => Boolean(team && team.status === 'Active'));
  }

  public async updateTeamMembers(teamId: string, members: ITeamMember[]): Promise<ITeamMember[]> {
    console.log(
      "[SHAREPOINT_UPDATE_MEMBERS_START]",
      JSON.stringify(
        {
          listTitle: this.membersListTitle,
          teamId,
          membersCount: members.length,
          members,
          timestamp: new Date().toISOString(),
        },
        null,
        2
      )
    );

    const existing = await this.getTeamMembers(teamId);
    await Promise.all(existing.map((m) => this.deleteItem(this.membersListTitle, Number(m.id))));

    const tssEmpRepo = new SharePointTssEmployeeRepository(this.context);
    const allTssEmp = await tssEmpRepo.getAll();
    const employeeKeyByIdentity = this.buildEmployeeKeyByIdentity(allTssEmp);

    const createdMembers: ITeamMember[] = [];
    for (const m of members) {
      const parsedTeamId = Number(teamId);
      let parsedEmployeeId = Number(m.employeeId);

      const found = allTssEmp.find(
        (e) =>
          e.employeeId.toLowerCase() === m.employeeId.toLowerCase() ||
          e.upn.toLowerCase() === m.employeeId.toLowerCase() ||
          e.email.toLowerCase() === m.employeeId.toLowerCase() ||
          e.id === m.employeeId
      );

      const userEmailOrUpn = found?.email || found?.upn || (m.employeeId.includes('@') ? m.employeeId : '');
      if (userEmailOrUpn) {
        try {
          const siteUserId = await this.ensureUser(userEmailOrUpn);
          if (siteUserId && !isNaN(siteUserId)) {
            parsedEmployeeId = siteUserId;
          }
        } catch (error) {
          console.warn(`[SharePointSupportTeamRepository] ensureUser failed for ${userEmailOrUpn}:`, error);
        }
      }

      if (isNaN(parsedEmployeeId) && found && !isNaN(Number(found.id))) {
        parsedEmployeeId = Number(found.id);
      }

      const payload: Record<string, unknown> = {
        [TEAM_MEMBER_FIELDS.memberRole]: m.roleInTeam,
      };

      if (!isNaN(parsedTeamId)) {
        payload.TeamIdId = parsedTeamId;
      } else {
        payload.TeamId = teamId;
      }

      if (!isNaN(parsedEmployeeId)) {
        payload.EmployeeIdId = parsedEmployeeId;
      } else {
        payload.EmployeeIdId = m.employeeId;
      }

      const item = await this.addItem<SharePointListItem>(this.membersListTitle, payload);
      createdMembers.push(this.mapMember(item, employeeKeyByIdentity));
    }

    console.log(
      "[SHAREPOINT_UPDATE_MEMBERS_SUCCESS]",
      JSON.stringify(
        {
          listTitle: this.membersListTitle,
          teamId,
          createdMembersCount: createdMembers.length,
          createdMembers,
          timestamp: new Date().toISOString(),
        },
        null,
        2
      )
    );

    return createdMembers;
  }

  private mapTeam(item: SharePointListItem): ISupportTeam {
    const isActive = Boolean(item[SUPPORT_TEAM_FIELDS.isActive]);
    const createdStr = item.Created ? String(item.Created) : new Date().toISOString();
    const modifiedStr = item.Modified ? String(item.Modified) : createdStr;
    return {
      id: String(item[SUPPORT_TEAM_FIELDS.id]),
      teamCode: String(item[SUPPORT_TEAM_FIELDS.teamCode] || item[SUPPORT_TEAM_FIELDS.title] || ""),
      teamName: String(item[SUPPORT_TEAM_FIELDS.teamName] || ""),
      region: (item[SUPPORT_TEAM_FIELDS.region] as any) || "Miền Bắc",
      description: String(item[SUPPORT_TEAM_FIELDS.description] || ""),
      status: isActive ? "Active" : "Inactive",
      createdDate: createdStr,
      modifiedDate: modifiedStr,
    };
  }

  private extractLookupId(raw: unknown): string {
    if (raw && typeof raw === "object" && "Id" in raw) {
      return String((raw as { Id: unknown }).Id);
    }
    return String(raw || "");
  }

  private async mapMembers(items: SharePointListItem[]): Promise<ITeamMember[]> {
    if (items.length === 0) {
      return [];
    }

    const tssEmpRepo = new SharePointTssEmployeeRepository(this.context);
    const employees = await tssEmpRepo.getAll();
    const employeeKeyByIdentity = this.buildEmployeeKeyByIdentity(employees);

    return items.map((item) => this.mapMember(item, employeeKeyByIdentity));
  }

  private buildEmployeeKeyByIdentity(employees: ITssEmployee[]): Map<string, string> {
    const employeeKeyByIdentity = new Map<string, string>();

    employees.forEach((employee) => {
      const employeeKey = employee.employeeId.trim();
      if (!employeeKey) {
        return;
      }

      getEmployeeIdentityCandidates(employee).forEach((identity) => {
        employeeKeyByIdentity.set(identity, employeeKey);
      });
    });

    return employeeKeyByIdentity;
  }

  private mapMember(item: SharePointListItem, employeeKeyByIdentity: ReadonlyMap<string, string>): ITeamMember {
    const rawTeamId = item[TEAM_MEMBER_FIELDS.teamId] || item.TeamIdId;
    const rawEmployee = item[TEAM_MEMBER_FIELDS.employeeId] || item.EmployeeIdId;
    const rawEmployeeIdentity =
      rawEmployee && typeof rawEmployee === "object"
        ? (rawEmployee as any).EmployeeKey || (rawEmployee as any).EMail || (rawEmployee as any).Title || String((rawEmployee as any).Id || "")
        : String(rawEmployee || "");
    const employeeIdStr =
      employeeKeyByIdentity.get(normalizeEmployeeIdentity(rawEmployeeIdentity)) || rawEmployeeIdentity;

    return {
      id: String(item[TEAM_MEMBER_FIELDS.id]),
      teamId: this.extractLookupId(rawTeamId),
      employeeId: employeeIdStr,
      roleInTeam: (item[TEAM_MEMBER_FIELDS.memberRole] as any) || "Member",
      status: "Active",
      joinedDate: new Date().toISOString(),
    };
  }
}

export default SharePointSupportTeamRepository;

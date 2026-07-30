import { ISupportTeam, ITeamMember } from '../../domain/models';
import { ISupportTeamRepository } from '../ISupportTeamRepository';
import { TEAM_REGIONS, TEAM_MEMBER_ROLES } from '../../constants';

export class SupportTeamRepositoryMock implements ISupportTeamRepository {
  private _teams: ISupportTeam[] = [
    {
      id: 'team-net-hn',
      teamCode: 'TEAM_NET_HN',
      teamName: 'Đội Hạ tầng Mạng Hà Nội',
      region: TEAM_REGIONS.NORTH,
      description: 'Đội hỗ trợ kỹ thuật mạng khu vực Hà Nội',
      status: 'Active',
      createdDate: '2026-01-01T00:00:00Z',
      modifiedDate: '2026-01-01T00:00:00Z',
    },
  ];

  private _members: ITeamMember[] = [
    {
      id: 'tm-1',
      teamId: 'team-net-hn',
      employeeId: 'NV002',
      roleInTeam: TEAM_MEMBER_ROLES.PRIMARY_LEADER,
      status: 'Active',
      joinedDate: '2026-01-01T00:00:00Z',
    },
    {
      id: 'tm-2',
      teamId: 'team-net-hn',
      employeeId: 'NV003',
      roleInTeam: TEAM_MEMBER_ROLES.MEMBER,
      status: 'Active',
      joinedDate: '2026-01-01T00:00:00Z',
    },
  ];

  public async getAllTeams(): Promise<ISupportTeam[]> {
    return this._teams.map(t => ({ ...t }));
  }

  public async getTeamById(id: string): Promise<ISupportTeam | null> {
    const found = this._teams.find(t => t.id === id);
    return found ? { ...found } : null;
  }

  public async getTeamByCode(teamCode: string): Promise<ISupportTeam | null> {
    const found = this._teams.find(
      t => t.teamCode.toLowerCase() === teamCode.toLowerCase()
    );
    return found ? { ...found } : null;
  }

  public async addTeam(
    team: Omit<ISupportTeam, 'id' | 'createdDate' | 'modifiedDate'>
  ): Promise<ISupportTeam> {
    const now = new Date().toISOString();
    const newTeam: ISupportTeam = {
      ...team,
      id: `team-${Date.now()}`,
      createdDate: now,
      modifiedDate: now,
    };
    this._teams.push(newTeam);
    return { ...newTeam };
  }

  public async updateTeam(
    id: string,
    updates: Partial<ISupportTeam>
  ): Promise<ISupportTeam> {
    const index = this._teams.findIndex(t => t.id === id);
    if (index === -1) {
      throw new Error(`Team with ID ${id} not found.`);
    }
    const updated: ISupportTeam = {
      ...this._teams[index],
      ...updates,
      modifiedDate: new Date().toISOString(),
    };
    this._teams[index] = updated;
    return { ...updated };
  }

  public async getTeamMembers(teamId: string): Promise<ITeamMember[]> {
    return this._members
      .filter(m => m.teamId === teamId)
      .map(m => ({ ...m }));
  }

  public async getAllMembers(): Promise<ITeamMember[]> {
    return this._members.map(m => ({ ...m }));
  }

  public async updateTeamMembers(
    teamId: string,
    members: ITeamMember[]
  ): Promise<ITeamMember[]> {
    this._members = this._members.filter(m => m.teamId !== teamId);
    const updatedMembers = members.map((m, idx) => ({
      ...m,
      teamId,
      id: m.id || `tm-${Date.now()}-${idx}`,
    }));
    this._members.push(...updatedMembers);
    return updatedMembers.map(m => ({ ...m }));
  }
}

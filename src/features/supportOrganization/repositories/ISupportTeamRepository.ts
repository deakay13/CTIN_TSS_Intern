import { ISupportTeam, ITeamMember } from '../domain/models';

export interface ISupportTeamRepository {
  getAllTeams(): Promise<ISupportTeam[]>;
  getTeamById(id: string): Promise<ISupportTeam | null>;
  getTeamByCode(teamCode: string): Promise<ISupportTeam | null>;
  addTeam(team: Omit<ISupportTeam, 'id' | 'createdDate' | 'modifiedDate'>): Promise<ISupportTeam>;
  updateTeam(id: string, updates: Partial<ISupportTeam>): Promise<ISupportTeam>;
  getTeamMembers(teamId: string): Promise<ITeamMember[]>;
  getAllMembers(): Promise<ITeamMember[]>;
  getActiveTeamsByMemberEmail(email: string): Promise<ISupportTeam[]>;
  updateTeamMembers(teamId: string, members: ITeamMember[]): Promise<ITeamMember[]>;
}

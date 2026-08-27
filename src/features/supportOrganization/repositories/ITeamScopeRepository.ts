import { ITeamScope } from '../domain/models/TeamScope';

export interface ITeamScopeRepository {
  getActiveTeamScopes(): Promise<ITeamScope[]>;
  getScopesByTeamId(teamId: string): Promise<ITeamScope[]>;
  getScopeById(id: string): Promise<ITeamScope | null>;
  addScope(scope: Omit<ITeamScope, 'id'> | ITeamScope): Promise<ITeamScope>;
  updateScope(id: string, scope: Partial<ITeamScope>): Promise<ITeamScope>;
  deleteScope(id: string): Promise<boolean>;
}

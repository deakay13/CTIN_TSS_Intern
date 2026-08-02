import { ITeamScope } from '../domain/models/TeamScope';
import { ITeamScopeRepository } from './ITeamScopeRepository';

export class MockTeamScopeRepository implements ITeamScopeRepository {
  private _scopes: ITeamScope[] = [
    {
      id: 'scope-1',
      teamId: 'team-north',
      teamCode: 'TEAM_NORTH_TSS',
      scopeType: 'Region',
      scopeValueKey: 'North',
      priority: 10,
      isActive: true,
    },
    {
      id: 'scope-2',
      teamId: 'team-south',
      teamCode: 'TEAM_SOUTH_IPRAN',
      scopeType: 'Technology',
      scopeValueKey: 'IPRAN',
      priority: 20,
      isActive: true,
    },
    {
      id: 'scope-3',
      teamId: 'team-helpdesk',
      teamCode: 'TEAM_HELPDESK',
      scopeType: 'Default',
      priority: 999,
      isActive: true,
    },
  ];

  public async getActiveTeamScopes(): Promise<ITeamScope[]> {
    return this._scopes.filter(s => s.isActive);
  }

  public async getScopesByTeamId(teamId: string): Promise<ITeamScope[]> {
    return this._scopes.filter(s => s.teamId === teamId);
  }

  public async addScope(scope: Omit<ITeamScope, 'id'> | ITeamScope): Promise<ITeamScope> {
    const newScope: ITeamScope = {
      ...scope,
      id: 'id' in scope && scope.id ? scope.id : `scope-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      modifiedDate: new Date().toISOString(),
    };
    this._scopes.unshift(newScope);
    return newScope;
  }

  public async updateScope(id: string, scopeUpdates: Partial<ITeamScope>): Promise<ITeamScope> {
    const index = this._scopes.findIndex(s => s.id === id);
    if (index === -1) {
      throw new Error(`TeamScope with id '${id}' not found`);
    }
    const updatedScope: ITeamScope = {
      ...this._scopes[index],
      ...scopeUpdates,
      modifiedDate: new Date().toISOString(),
    };
    this._scopes[index] = updatedScope;
    return updatedScope;
  }

  public async deleteScope(id: string): Promise<boolean> {
    const index = this._scopes.findIndex(s => s.id === id);
    if (index === -1) {
      return false;
    }
    this._scopes.splice(index, 1);
    return true;
  }
}

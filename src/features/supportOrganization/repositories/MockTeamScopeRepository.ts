import { ITeamScope } from '../domain/models/TeamScope';
import { ITeamScopeRepository } from './ITeamScopeRepository';

export class MockTeamScopeRepository implements ITeamScopeRepository {
  private _scopes: ITeamScope[] = [
    {
      id: 'scope-t001',
      teamId: '1',
      teamCode: 'T001',
      scopeType: 'Technology',
      scopeValueKey: 'Network',
      priority: 10,
      isActive: true,
    },
    {
      id: 'scope-t004',
      teamId: '4',
      teamCode: 'T004',
      scopeType: 'Technology',
      scopeValueKey: 'Network',
      priority: 15,
      isActive: true,
    },
    {
      id: 'scope-t005',
      teamId: '5',
      teamCode: 'T005',
      scopeType: 'Technology',
      scopeValueKey: 'Security',
      priority: 5,
      isActive: true,
    },
    {
      id: 'scope-t006',
      teamId: '6',
      teamCode: 'T006',
      scopeType: 'Technology',
      scopeValueKey: 'Hardware',
      priority: 10,
      isActive: true,
    },
    {
      id: 'scope-t007',
      teamId: '7',
      teamCode: 'T007',
      scopeType: 'Technology',
      scopeValueKey: 'System',
      priority: 10,
      isActive: true,
    },
    {
      id: 'scope-default',
      teamId: '1',
      teamCode: 'T001',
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

  public async getScopeById(id: string): Promise<ITeamScope | null> {
    return this._scopes.find((scope) => scope.id === id) || null;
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

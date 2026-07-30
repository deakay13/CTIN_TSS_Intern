import { MockTeamScopeRepository } from '../../../../src/features/supportOrganization/repositories/MockTeamScopeRepository';
import { ITeamScope } from '../../../../src/features/supportOrganization/domain/models/TeamScope';

describe('MockTeamScopeRepository', () => {
  let repository: MockTeamScopeRepository;

  beforeEach(() => {
    repository = new MockTeamScopeRepository();
  });

  describe('initialization and getActiveTeamScopes', () => {
    it('should return initial active team scopes', async () => {
      const activeScopes = await repository.getActiveTeamScopes();
      expect(activeScopes.length).toBeGreaterThan(0);
      expect(activeScopes.every(s => s.isActive)).toBe(true);
    });
  });

  describe('getScopesByTeamId', () => {
    it('should return scopes belonging to a specific teamId', async () => {
      const teamId = 'team-north';
      const scopes = await repository.getScopesByTeamId(teamId);
      expect(scopes.length).toBeGreaterThan(0);
      expect(scopes.every(s => s.teamId === teamId)).toBe(true);
    });

    it('should return empty array for non-existent teamId', async () => {
      const scopes = await repository.getScopesByTeamId('non-existent-team');
      expect(scopes).toEqual([]);
    });
  });

  describe('addScope', () => {
    it('should add a new scope with generated id if id is not provided', async () => {
      const newScopeData: Omit<ITeamScope, 'id'> = {
        teamId: 'team-north',
        teamCode: 'TEAM_NORTH_TSS',
        scopeType: 'Customer',
        scopeValueKey: 'CUST_VNPT',
        priority: 10,
        isActive: true,
      };

      const added = await repository.addScope(newScopeData);
      expect(added.id).toBeDefined();
      expect(added.teamId).toBe(newScopeData.teamId);
      expect(added.scopeType).toBe('Customer');

      const teamScopes = await repository.getScopesByTeamId('team-north');
      expect(teamScopes).toContainEqual(added);
    });

    it('should add a scope with provided id if id is given', async () => {
      const newScopeData: ITeamScope = {
        id: 'custom-scope-id-123',
        teamId: 'team-south',
        teamCode: 'TEAM_SOUTH_IPRAN',
        scopeType: 'Technology',
        scopeValueKey: 'TECH_IPRAN',
        priority: 20,
        isActive: true,
      };

      const added = await repository.addScope(newScopeData);
      expect(added.id).toBe('custom-scope-id-123');

      const teamScopes = await repository.getScopesByTeamId('team-south');
      expect(teamScopes).toContainEqual(added);
    });
  });

  describe('updateScope', () => {
    it('should update an existing scope correctly', async () => {
      const activeScopes = await repository.getActiveTeamScopes();
      const targetScope = activeScopes[0];

      const updated = await repository.updateScope(targetScope.id, {
        priority: 99,
        isActive: false,
      });

      expect(updated.priority).toBe(99);
      expect(updated.isActive).toBe(false);

      const scopesAfterUpdate = await repository.getScopesByTeamId(targetScope.teamId);
      const found = scopesAfterUpdate.find(s => s.id === targetScope.id);
      expect(found?.priority).toBe(99);
      expect(found?.isActive).toBe(false);
    });

    it('should throw an error when updating non-existent scope', async () => {
      await expect(repository.updateScope('invalid-id', { priority: 50 })).rejects.toThrow();
    });
  });

  describe('deleteScope', () => {
    it('should delete existing scope and return true', async () => {
      const activeScopes = await repository.getActiveTeamScopes();
      const targetScope = activeScopes[0];

      const result = await repository.deleteScope(targetScope.id);
      expect(result).toBe(true);

      const scopesAfterDelete = await repository.getScopesByTeamId(targetScope.teamId);
      const found = scopesAfterDelete.find(s => s.id === targetScope.id);
      expect(found).toBeUndefined();
    });

    it('should return false when deleting non-existent scope', async () => {
      const result = await repository.deleteScope('non-existent-id');
      expect(result).toBe(false);
    });
  });
});

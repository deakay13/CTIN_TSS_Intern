import { DataScopeEvaluator } from '../../../../src/features/supportAccess/domain/evaluators/DataScopeEvaluator';
import { PermissionAssignment } from '../../../../src/features/supportAccess/domain/models';

describe('DataScopeEvaluator Union/OR Engine', () => {
  const evaluator = new DataScopeEvaluator();

  it('should return empty scope when assignments list is empty', () => {
    const result = evaluator.evaluateScope([]);
    expect(result.all).toBe(false);
    expect(result.isSystemAdmin).toBe(false);
    expect(result.sources).toEqual([]);
  });

  it('should short-circuit to All when any assignment has ScopeType All', () => {
    const assignments: PermissionAssignment[] = [
      { id: 1, principalKey: 'u1', principalType: 'User', permissionSetId: 1, permissionSetCode: 'S1', dataScopeJson: JSON.stringify({ scopeType: 'Region', keys: ['MB'] }), isActive: true },
      { id: 2, principalKey: 'u1', principalType: 'User', permissionSetId: 1, permissionSetCode: 'S1', dataScopeJson: JSON.stringify({ scopeType: 'All' }), isActive: true }
    ];

    const result = evaluator.evaluateScope(assignments);
    expect(result.all).toBe(true);
    expect(result.sources.length).toBe(2);
  });

  it('should union keyed scopes and deduplicate keys across assignments', () => {
    const assignments: PermissionAssignment[] = [
      { id: 1, principalKey: 'u1', principalType: 'User', permissionSetId: 1, permissionSetCode: 'S1', dataScopeJson: JSON.stringify({ scopeType: 'Region', keys: ['MB', 'MT'] }), isActive: true },
      { id: 2, principalKey: 'g1', principalType: 'M365Group', permissionSetId: 2, permissionSetCode: 'S2', dataScopeJson: JSON.stringify({ scopeType: 'Region', keys: ['MT', 'MN'] }), isActive: true },
      { id: 3, principalKey: 'u1', principalType: 'User', permissionSetId: 1, permissionSetCode: 'S1', dataScopeJson: JSON.stringify({ scopeType: 'Project', keys: ['P01'] }), isActive: true }
    ];

    const result = evaluator.evaluateScope(assignments);
    expect(result.all).toBe(false);
    expect(result.keyedScopes.Region).toEqual(['MB', 'MT', 'MN']);
    expect(result.keyedScopes.Project).toEqual(['P01']);
    expect(result.sources.length).toBe(3);
  });

  it('should collect dynamic scopes (Own, Assigned, Participating)', () => {
    const assignments: PermissionAssignment[] = [
      { id: 1, principalKey: 'u1', principalType: 'User', permissionSetId: 1, permissionSetCode: 'S1', dataScopeJson: JSON.stringify({ scopeType: 'Assigned' }), isActive: true },
      { id: 2, principalKey: 'u1', principalType: 'User', permissionSetId: 1, permissionSetCode: 'S1', dataScopeJson: JSON.stringify({ scopeType: 'Participating' }), isActive: true }
    ];

    const result = evaluator.evaluateScope(assignments);
    expect(result.dynamicScopes).toEqual(['Assigned', 'Participating']);
  });

  it('should skip inactive assignments', () => {
    const assignments: PermissionAssignment[] = [
      { id: 1, principalKey: 'u1', principalType: 'User', permissionSetId: 1, permissionSetCode: 'S1', dataScopeJson: JSON.stringify({ scopeType: 'All' }), isActive: false }
    ];
    const result = evaluator.evaluateScope(assignments);
    expect(result.all).toBe(false);
    expect(result.sources.length).toBe(0);
  });

  it('should skip assignments with invalid JSON dataScopeJson', () => {
    const assignments: PermissionAssignment[] = [
      { id: 1, principalKey: 'u1', principalType: 'User', permissionSetId: 1, permissionSetCode: 'S1', dataScopeJson: 'INVALID_JSON', isActive: true }
    ];
    const result = evaluator.evaluateScope(assignments);
    expect(result.all).toBe(false);
    expect(result.sources.length).toBe(0);
  });
});

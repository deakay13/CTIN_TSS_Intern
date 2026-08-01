import { DataScopeEvaluator } from '../../../../src/features/supportAccess/domain/evaluators/DataScopeEvaluator';
import { PermissionAssignment, RawDataScopeConfig } from '../../../../src/features/supportAccess/domain/models';

describe('DataScopeEvaluator Union/OR Engine', () => {
  const evaluator = new DataScopeEvaluator();
  const assignment = (id: number, config: RawDataScopeConfig): PermissionAssignment => ({
    id,
    principalKey: 'u1',
    principalType: 'User',
    permissionSetId: 1,
    permissionSetCode: 'S1',
    dataScopeJson: JSON.stringify(config),
    isActive: true,
  });

  it('should return empty scope when assignments list is empty', () => {
    const result = evaluator.evaluateScope([]);
    expect(result.all).toBe(false);
    expect(result.isSystemAdmin).toBe(false);
    expect(result.sources).toEqual([]);
    expect(result.issues).toEqual([]);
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
    expect(result.issues).toEqual([
      expect.objectContaining({ assignmentId: 1, code: 'INVALID_JSON' }),
    ]);
  });

  it('unions all four keyed scope types and records no issues', () => {
    const assignments = [
      assignment(1, { scopeType: 'Region', keys: ['MB'] }),
      assignment(2, { scopeType: 'Team', keys: ['TEAM_A'] }),
      assignment(3, { scopeType: 'Project', keys: ['P01'] }),
      assignment(4, { scopeType: 'Customer', keys: ['C01'] }),
    ];
    const result = evaluator.evaluateScope(assignments);
    expect(result.keyedScopes).toEqual({
      Region: ['MB'], Team: ['TEAM_A'], Project: ['P01'], Customer: ['C01'],
    });
    expect(result.issues).toEqual([]);
  });

  it('fails closed and emits diagnostics for invalid assignments', () => {
    const result = evaluator.evaluateScope([
      assignment(10, { scopeType: 'All' }),
      { ...assignment(11, { scopeType: 'Own' }), dataScopeJson: '{"all":true}' },
      { ...assignment(12, { scopeType: 'Own' }), dataScopeJson: 'INVALID_JSON' },
    ]);
    expect(result.all).toBe(true);
    expect(result.sources.map((source) => source.assignmentId)).toEqual([10]);
    expect(result.issues).toEqual([
      expect.objectContaining({ assignmentId: 11, code: 'UNKNOWN_SCOPE_TYPE' }),
      expect.objectContaining({ assignmentId: 12, code: 'INVALID_JSON' }),
    ]);
  });
});

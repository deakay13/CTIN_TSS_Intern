import { DataScopeManagerViewModel } from '../../../../src/features/supportAccess/ui/viewmodels/DataScopeManagerViewModel';
import { PermissionAssignment, RawDataScopeConfig } from '../../../../src/features/supportAccess/domain/models';

const assignment = (
  id: number,
  config: RawDataScopeConfig,
  overrides: Partial<PermissionAssignment> = {},
): PermissionAssignment => ({
  id,
  principalKey: 'user1@ctin.vn',
  principalType: 'User',
  permissionSetId: 1,
  permissionSetCode: 'TKT_AGENT',
  dataScopeJson: JSON.stringify(config),
  isActive: true,
  ...overrides,
});

describe('DataScopeManagerViewModel', () => {
  it('returns every simulation ticket for one selected All assignment', () => {
    const vm = new DataScopeManagerViewModel(
      assignment(1, { scopeType: 'All' }),
      'user1@ctin.vn',
    );

    expect(vm.getFilteredTickets()).toHaveLength(3);
    expect(vm.getLogicalFilterDescription()).toBe('ALL');
  });

  it.each([
    ['Region', 'regionKey', 'North'],
    ['Team', 'assignedTeamKey', 'TEAM_NORTH_L1'],
    ['Project', 'projectKey', 'PRJ_TSS_01'],
    ['Customer', 'customerKey', 'CTIN'],
  ] as const)('creates one matching scenario for %s', (scopeType, property, expectedValue) => {
    const vm = new DataScopeManagerViewModel(
      assignment(1, { scopeType, keys: [expectedValue] }),
      'user1@ctin.vn',
    );

    expect(vm.getFilteredTickets()).toHaveLength(1);
    expect(vm.getFilteredTickets()[0][property]).toBe(expectedValue);
    expect(vm.mockTickets).toHaveLength(2);
  });

  it.each([
    ['Own', 'createdByEmail'],
    ['Assigned', 'primaryAssigneeEmail'],
    ['Participating', 'participantEmails'],
  ] as const)('creates one matching scenario for dynamic scope %s', (scopeType, property) => {
    const vm = new DataScopeManagerViewModel(
      assignment(1, { scopeType }),
      'user1@ctin.vn',
    );

    expect(vm.getFilteredTickets()).toHaveLength(1);
    const matchingTicket = vm.getFilteredTickets()[0];
    if (property === 'participantEmails') {
      expect(matchingTicket.participantEmails).toEqual(['user1@ctin.vn']);
    } else if (property === 'createdByEmail') {
      expect(matchingTicket.createdByEmail).toBe('user1@ctin.vn');
    } else {
      expect(matchingTicket.primaryAssigneeEmail).toBe('user1@ctin.vn');
    }
  });

  it('evaluates only the selected assignment and never unions unrelated assignments', () => {
    const selected = assignment(1, { scopeType: 'Region', keys: ['North'] });
    const unrelated = assignment(2, { scopeType: 'All' }, { principalKey: 'other@ctin.vn' });
    const vm = new DataScopeManagerViewModel(selected, 'user1@ctin.vn');

    expect(vm.getEffectiveScope().sources.map((source) => source.assignmentId)).toEqual([selected.id]);
    expect(vm.getFilteredTickets()).toHaveLength(1);
    expect(unrelated.permissionSetCode).toBe('TKT_AGENT');
  });

  it('fails closed for invalid JSON and inactive assignments', () => {
    const invalid = new DataScopeManagerViewModel(
      { ...assignment(1, { scopeType: 'All' }), dataScopeJson: '{"all":true}' },
      'user1@ctin.vn',
    );
    const inactive = new DataScopeManagerViewModel(
      assignment(2, { scopeType: 'All' }, { isActive: false }),
      'user1@ctin.vn',
    );

    expect(invalid.getIssues()).toEqual([expect.objectContaining({ assignmentId: 1, code: 'UNKNOWN_SCOPE_TYPE' })]);
    expect(invalid.getLogicalFilterDescription()).toBe('DENY');
    expect(invalid.getFilteredTickets()).toEqual([]);
    expect(inactive.getLogicalFilterDescription()).toBe('DENY');
    expect(inactive.getFilteredTickets()).toEqual([]);
  });

  it('limits keyed scope simulations to ten matching keys plus one control ticket', () => {
    const keys = Array.from({ length: 12 }, (_, index) => `PRJ_${index + 1}`);
    const vm = new DataScopeManagerViewModel(
      assignment(1, { scopeType: 'Project', keys }),
      'user1@ctin.vn',
    );

    expect(vm.mockTickets).toHaveLength(11);
    expect(vm.getFilteredTickets()).toHaveLength(10);
  });

  it('requires a valid test account for a dynamic group or team assignment', () => {
    const groupAssignment = assignment(1, { scopeType: 'Assigned' }, {
      principalType: 'M365Group',
      principalKey: 'group-a',
    });
    const missingAccount = new DataScopeManagerViewModel(groupAssignment, '');
    const validAccount = new DataScopeManagerViewModel(groupAssignment, 'member@ctin.vn');

    expect(missingAccount.isTestUserEmailRequired()).toBe(true);
    expect(missingAccount.getLogicalFilterDescription()).toBe('CẦN TÀI KHOẢN KIỂM THỬ');
    expect(missingAccount.getFilteredTickets()).toEqual([]);
    expect(validAccount.getFilteredTickets()).toHaveLength(1);
  });
});

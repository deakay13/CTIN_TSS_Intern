import { DataScopeManagerViewModel } from '../../../../src/features/supportAccess/ui/viewmodels/DataScopeManagerViewModel';
import { IDataScopePreviewTicket } from '../../../../src/features/supportAccess/domain/evaluators/TicketDataScopeFilterEngine';
import { PermissionAssignment, RawDataScopeConfig } from '../../../../src/features/supportAccess/domain/models';

describe('DataScopeManagerViewModel', () => {
  const assignment = (id: number, config: RawDataScopeConfig): PermissionAssignment => ({
    id,
    principalKey: 'user1@ctin.vn',
    principalType: 'User',
    permissionSetId: 1,
    permissionSetCode: 'TKT_AGENT',
    dataScopeJson: JSON.stringify(config),
    isActive: true,
  });

  it('returns all tickets when an All assignment is supplied', () => {
    const vm = new DataScopeManagerViewModel([
      assignment(1, { scopeType: 'All' }),
    ]);
    expect(vm.getFilteredTickets().length).toBe(3);
  });

  it('evaluates the assignments supplied by ADM', () => {
    const vm = new DataScopeManagerViewModel([
      assignment(1, { scopeType: 'Region', keys: ['North'] }),
    ]);
    expect(vm.getFilteredTickets().every((ticket: IDataScopePreviewTicket) => ticket.regionKey === 'North')).toBe(true);
    expect(vm.getLogicalFilterDescription()).toBe('Region=North');
  });

  it('exposes invalid assignment diagnostics', () => {
    const vm = new DataScopeManagerViewModel([
      { ...assignment(2, { scopeType: 'All' }), dataScopeJson: '{"all":true}' },
    ]);
    expect(vm.getIssues()).toEqual([
      expect.objectContaining({ assignmentId: 2, code: 'UNKNOWN_SCOPE_TYPE' }),
    ]);
    expect(vm.getLogicalFilterDescription()).toBe('DENY');
  });
});

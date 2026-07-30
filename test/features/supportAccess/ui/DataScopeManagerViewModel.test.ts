import { DataScopeManagerViewModel } from '../../../../src/features/supportAccess/ui/viewmodels/DataScopeManagerViewModel';
import { ITicketSimple } from '../../../../src/features/supportAccess/domain/evaluators/TicketDataScopeFilterEngine';

describe('DataScopeManagerViewModel', () => {
  let vm: DataScopeManagerViewModel;

  beforeEach(() => {
    vm = new DataScopeManagerViewModel();
  });

  it('should return all tickets when no assignments (default all)', () => {
    vm.assignments = [
      {
        id: 1,
        principalKey: 'user1@ctin.vn',
        principalType: 'User',
        permissionSetId: 1,
        permissionSetCode: 'ADMIN',
        dataScopeJson: JSON.stringify({ scopeType: 'All' }),
        isActive: true
      }
    ];
    expect(vm.getFilteredTickets().length).toBe(3);
  });

  it('should filter tickets based on assigned Region', () => {
    vm.assignments = [
      {
        id: 2,
        principalKey: 'user1@ctin.vn',
        principalType: 'User',
        permissionSetId: 2,
        permissionSetCode: 'AGENT',
        dataScopeJson: JSON.stringify({ scopeType: 'Region', keys: ['North'] }),
        isActive: true
      }
    ];
    const tickets = vm.getFilteredTickets();
    expect(tickets.length).toBe(2);
    expect(tickets.every((t: ITicketSimple) => t.region === 'North')).toBe(true);
  });
});

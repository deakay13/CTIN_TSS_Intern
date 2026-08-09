import { ActiveMemberPolicy } from '../../../../src/features/supportOrganization/domain/policies/ActiveMemberPolicy';
import { ITeamMember, ITssEmployee } from '../../../../src/features/supportOrganization/domain/models';

describe('ActiveMemberPolicy', () => {
  const activeEmployee: ITssEmployee = {
    id: 'emp-id-1',
    employeeId: 'emp-1',
    upn: 'emp1@ctin.vn',
    displayName: 'Nguyen Van A',
    email: 'emp1@ctin.vn',
    jobTitle: 'Engineer',
    departmentId: 'dept-1',
    departmentName: 'IT',
    isTssAllocated: true,
    tssRole: 'SupportAgent',
    status: 'Active',
    createdDate: '2026-01-01',
    modifiedDate: '2026-01-01',
  };

  it('should pass validation when all members are active and allocated in TSS', () => {
    const members: ITeamMember[] = [
      {
        id: 'tm-1',
        teamId: 'team-1',
        employeeId: 'emp-1',
        roleInTeam: 'Member',
        status: 'Active',
        joinedDate: '2026-01-01',
      },
    ];
    const employees: ITssEmployee[] = [activeEmployee];

    const result = ActiveMemberPolicy.validate(members, employees);
    expect(result.isValid).toBe(true);
    expect(result.errorMessage).toBeUndefined();
  });

  it('should pass validation when a Person field provides the employee email instead of EmployeeKey', () => {
    const members: ITeamMember[] = [
      {
        id: 'tm-1',
        teamId: 'team-1',
        employeeId: activeEmployee.email,
        roleInTeam: 'Member',
        status: 'Active',
        joinedDate: '2026-01-01',
      },
    ];

    const result = ActiveMemberPolicy.validate(members, [activeEmployee]);

    expect(result.isValid).toBe(true);
    expect(result.errorMessage).toBeUndefined();
  });

  it('should fail validation when employee does not exist in TSS', () => {
    const members: ITeamMember[] = [
      {
        id: 'tm-1',
        teamId: 'team-1',
        employeeId: 'emp-99',
        roleInTeam: 'Member',
        status: 'Active',
        joinedDate: '2026-01-01',
      },
    ];

    const result = ActiveMemberPolicy.validate(members, []);
    expect(result.isValid).toBe(false);
    expect(result.errorMessage).toBe('Thành viên [Mã NV: emp-99] không tồn tại hoặc không ở trạng thái Active trong TSS.');
  });

  it('should fail validation when employee is inactive in TSS', () => {
    const members: ITeamMember[] = [
      {
        id: 'tm-1',
        teamId: 'team-1',
        employeeId: 'emp-1',
        roleInTeam: 'Member',
        status: 'Active',
        joinedDate: '2026-01-01',
      },
    ];
    const inactiveEmp: ITssEmployee = { ...activeEmployee, status: 'Inactive' };

    const result = ActiveMemberPolicy.validate(members, [inactiveEmp]);
    expect(result.isValid).toBe(false);
    expect(result.errorMessage).toBe('Thành viên [Mã NV: emp-1] không tồn tại hoặc không ở trạng thái Active trong TSS.');
  });

  it('should fail validation when employee is not allocated in TSS', () => {
    const members: ITeamMember[] = [
      {
        id: 'tm-1',
        teamId: 'team-1',
        employeeId: 'emp-1',
        roleInTeam: 'Member',
        status: 'Active',
        joinedDate: '2026-01-01',
      },
    ];
    const unallocatedEmp: ITssEmployee = { ...activeEmployee, isTssAllocated: false };

    const result = ActiveMemberPolicy.validate(members, [unallocatedEmp]);
    expect(result.isValid).toBe(false);
    expect(result.errorMessage).toBe('Thành viên [Mã NV: emp-1] không tồn tại hoặc không ở trạng thái Active trong TSS.');
  });
});

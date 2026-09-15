import { HrmPrimaryDepartmentPolicy } from '../../../../../src/features/supportOrganization/domain/policies/HrmPrimaryDepartmentPolicy';

const department = (id: number, code: string) => ({
  id,
  code,
  name: `Phòng ${code}`,
});

describe('HrmPrimaryDepartmentPolicy', () => {
  const center = department(1, 'TK');
  const level2 = department(2, 'TK-02');
  const level3 = department(3, 'TK-03');

  it('prefers DepartmentL3 over DepartmentL2 and the center department', () => {
    expect(HrmPrimaryDepartmentPolicy.resolve({
      center,
      departmentL2: [level2],
      departmentL3: [level3],
    })).toEqual({ status: 'Resolved', department: level3 });
  });

  it('falls back from DepartmentL3 to DepartmentL2 and then the center department', () => {
    expect(HrmPrimaryDepartmentPolicy.resolve({
      center,
      departmentL2: [level2],
      departmentL3: [],
    })).toEqual({ status: 'Resolved', department: level2 });

    expect(HrmPrimaryDepartmentPolicy.resolve({
      center,
      departmentL2: [],
      departmentL3: [],
    })).toEqual({ status: 'Resolved', department: center });
  });

  it('marks the department as ambiguous when the preferred level has multiple departments', () => {
    expect(HrmPrimaryDepartmentPolicy.resolve({
      center,
      departmentL2: [level2],
      departmentL3: [level3, department(4, 'TK-04')],
    })).toEqual({
      status: 'Ambiguous',
      department: center,
      message: 'Có nhiều phòng ban cấp 3 trên hồ sơ HRM: TK-03, TK-04.',
    });
  });
});

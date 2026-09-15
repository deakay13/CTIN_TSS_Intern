import ListRepository from '@core/repositories/ListRepository';
import { SharePointHrmReadRepository } from '../../../../src/features/supportOrganization/repositories/SharePointHrmReadRepository';

const departments = [
  {
    Id: 1,
    Code: 'TTTK',
    Title: 'Trung tâm TK',
    Members: { results: [{ EMail: 'nv100@ctin.vn', Title: 'Tên từ phòng ban' }] },
  },
];

const employees = [
  {
    Id: 10,
    Code: 'NV100',
    Title: 'Nguyễn Văn Có Dấu',
    Account: { EMail: 'nv100@ctin.vn', Title: 'Nguyen Van Khong Dau' },
    Phone: '0901000000',
    JobTitle: { JobTitle: 'Kỹ sư' },
    WorkLocation: 'Hà Nội',
    EmploymentStatus: 'Thử việc',
  },
];

describe('SharePointHrmReadRepository', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('reads both HRM lists freshly on every synchronization snapshot', async () => {
    const getAllItems = jest
      .spyOn(ListRepository.prototype as any, 'getAllItems')
      .mockImplementation(async (listTitle: string) => (
        listTitle === 'LST_Departments' ? departments : employees
      ));
    const repository = new SharePointHrmReadRepository({} as any, 'TTTK');

    const first = await repository.getAllTssScopeEmployees();
    const second = await repository.getAllTssScopeEmployees();

    expect(first).toEqual([
      expect.objectContaining({
        employeeId: 'NV100',
        displayName: 'Nguyễn Văn Có Dấu',
        phone: '0901000000',
        employmentStatus: 'Probation',
        region: 'Bắc',
      }),
    ]);
    expect(second).toHaveLength(1);
    expect(getAllItems).toHaveBeenCalledTimes(4);
    expect(getAllItems).toHaveBeenCalledWith('LST_Employees', expect.objectContaining({
      select: expect.arrayContaining(['Phone', 'DepartmentL2/Id', 'DepartmentL3/Id']),
      expand: expect.arrayContaining(['DepartmentL2', 'DepartmentL3']),
    }));
  });

  it('uses DepartmentL3 as the primary department when the employee also appears at higher levels', async () => {
    const hierarchy = [
      departments[0],
      {
        Id: 2,
        Code: 'TTTK-L2',
        Title: 'Phòng cấp 2',
        ParentDepartment: { Id: 1 },
      },
      {
        Id: 3,
        Code: 'TTTK-L3',
        Title: 'Phòng cấp 3',
        ParentDepartment: { Id: 2 },
        Members: { results: [{ EMail: 'nv100@ctin.vn', Title: 'Tên từ phòng cấp 3' }] },
      },
    ];
    jest
      .spyOn(ListRepository.prototype as any, 'getAllItems')
      .mockImplementation(async (listTitle: string) => (
        listTitle === 'LST_Departments'
          ? hierarchy
          : [{ ...employees[0], DepartmentL2: { Id: 2 }, DepartmentL3: { Id: 3 } }]
      ));
    const repository = new SharePointHrmReadRepository({} as any, 'TTTK');

    const snapshot = await repository.getAllTssScopeEmployees();

    expect(snapshot[0]).toEqual(expect.objectContaining({
      departmentId: 'TTTK-L3',
      departmentName: 'Phòng cấp 3',
      departmentResolution: 'Resolved',
    }));
  });

  it('falls back to the center and marks an ambiguous DepartmentL3 assignment', async () => {
    const hierarchy = [
      departments[0],
      { Id: 3, Code: 'TTTK-L3-A', Title: 'Phòng cấp 3 A', ParentDepartment: { Id: 1 } },
      { Id: 4, Code: 'TTTK-L3-B', Title: 'Phòng cấp 3 B', ParentDepartment: { Id: 1 } },
    ];
    jest
      .spyOn(ListRepository.prototype as any, 'getAllItems')
      .mockImplementation(async (listTitle: string) => (
        listTitle === 'LST_Departments'
          ? hierarchy
          : [{ ...employees[0], DepartmentL3: { results: [{ Id: 3 }, { Id: 4 }] } }]
      ));
    const repository = new SharePointHrmReadRepository({} as any, 'TTTK');

    const snapshot = await repository.getAllTssScopeEmployees();

    expect(snapshot[0]).toEqual(expect.objectContaining({
      departmentId: 'TTTK',
      departmentName: 'Trung tâm TK',
      departmentResolution: 'Ambiguous',
      departmentResolutionMessage: 'Có nhiều phòng ban cấp 3 trên hồ sơ HRM: TTTK-L3-A, TTTK-L3-B.',
    }));
  });

  it('does not synthesize an employee code when the HRM detail has no Code', async () => {
    jest
      .spyOn(ListRepository.prototype as any, 'getAllItems')
      .mockImplementation(async (listTitle: string) => (
        listTitle === 'LST_Departments' ? departments : [{ ...employees[0], Code: '' }]
      ));
    const repository = new SharePointHrmReadRepository({} as any, 'TTTK');

    const snapshot = await repository.getAllTssScopeEmployees();

    expect(snapshot[0].employeeId).toBe('');
  });

  it('logs the HRM cause when a center employee has no source phone', async () => {
    jest
      .spyOn(ListRepository.prototype as any, 'getAllItems')
      .mockImplementation(async (listTitle: string) => (
        listTitle === 'LST_Departments' ? departments : [{ ...employees[0], Phone: '   ' }]
      ));
    const log = jest.spyOn(console, 'info').mockImplementation();
    const repository = new SharePointHrmReadRepository({} as any, 'TTTK');

    await repository.getAllTssScopeEmployees();

    const payload = JSON.parse(
      log.mock.calls.find(([event]) => event === '[TSS_EMPLOYEE_PHONE_HRM_SOURCE]')![1] as string,
    );
    expect(payload).toEqual(expect.objectContaining({
      event: 'TSS_EMPLOYEE_PHONE_HRM_SOURCE',
      missingPhoneCount: 1,
      missingPhoneEmployees: [expect.objectContaining({
        employeeId: 'NV100',
        displayName: 'Nguyễn Văn Có Dấu',
        hrmEmployeeRecordFound: true,
        sourcePhonePresent: false,
        reason: 'LST_EMPLOYEES_PHONE_EMPTY',
      })],
    }));
    expect(JSON.stringify(payload)).not.toContain('0901000000');
  });
});

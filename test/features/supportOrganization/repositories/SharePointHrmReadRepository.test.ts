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

  it('reads both TestSite lists freshly on every synchronization snapshot', async () => {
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
      select: expect.arrayContaining(['Phone']),
    }));
  });

  it('does not synthesize an employee code when the TestSite detail has no Code', async () => {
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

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
        employmentStatus: 'Probation',
        region: 'Bắc',
      }),
    ]);
    expect(second).toHaveLength(1);
    expect(getAllItems).toHaveBeenCalledTimes(4);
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
});

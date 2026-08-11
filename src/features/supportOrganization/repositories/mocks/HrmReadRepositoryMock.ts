import { IHrmEmployeeSnapshot } from '../../domain/models';
import { IHrmReadRepository } from '../IHrmReadRepository';

export class HrmReadRepositoryMock implements IHrmReadRepository {
  private _employees: IHrmEmployeeSnapshot[] = [
    {
      employeeId: 'NV001',
      upn: 'admin@ctin.vn',
      displayName: 'Admin CTIN',
      email: 'admin@ctin.vn',
      jobTitle: 'System Administrator',
      departmentId: 'TK',
      departmentName: 'Trung tâm Thử nghiệm & Kiểm định (TK)',
      employmentStatus: 'Active',
    },
    {
      employeeId: 'NV002',
      upn: 'lead.hn@ctin.vn',
      displayName: 'Trưởng nhóm Hà Nội',
      email: 'lead.hn@ctin.vn',
      jobTitle: 'Team Leader',
      departmentId: 'TK-101',
      departmentName: 'Phòng Hạ tầng Mạng (TK-101)',
      employmentStatus: 'Active',
    },
    {
      employeeId: 'NV003',
      upn: 'agent.hn@ctin.vn',
      displayName: 'Kỹ thuật viên Hà Nội',
      email: 'agent.hn@ctin.vn',
      jobTitle: 'Support Engineer',
      departmentId: 'TK-102',
      departmentName: 'Phòng Kỹ thuật Điện tử (TK-102)',
      employmentStatus: 'Active',
    },
    {
      employeeId: 'NV004',
      upn: 'user.test@ctin.vn',
      displayName: 'Chuyên viên Kiểm thử',
      email: 'user.test@ctin.vn',
      jobTitle: 'Software Tester',
      departmentId: 'TK-BO',
      departmentName: 'Phòng Vận hành & Hỗ trợ (TK-BO)',
      employmentStatus: 'Active',
    },
    {
      employeeId: 'NV005',
      upn: 'tester.tk201@ctin.vn',
      displayName: 'Chuyên viên Đo kiểm',
      email: 'tester.tk201@ctin.vn',
      jobTitle: 'Testing Specialist',
      departmentId: 'TK-201',
      departmentName: 'Phòng Đo kiểm Thiết bị (TK-201)',
      employmentStatus: 'Active',
    },
    {
      employeeId: 'NV006',
      upn: 'engineer.tk301@ctin.vn',
      displayName: 'Kỹ sư Dịch vụ Kỹ thuật',
      email: 'engineer.tk301@ctin.vn',
      jobTitle: 'Field Service Engineer',
      departmentId: 'TK-301',
      departmentName: 'Phòng Dịch vụ Kỹ thuật (TK-301)',
      employmentStatus: 'Active',
    },
  ];

  public async getAllTssScopeEmployees(): Promise<IHrmEmployeeSnapshot[]> {
    return this._employees.map((employee) => ({ ...employee }));
  }

  public async searchHrmEmployees(
    query: string,
    departmentId?: string
  ): Promise<IHrmEmployeeSnapshot[]> {
    const q = query ? query.toLowerCase().trim() : '';
    return this._employees
      .filter(emp => {
        const matchesDept = !departmentId || emp.departmentId === departmentId;
        if (!matchesDept) return false;
        if (!q) return true;
        return (
          emp.employeeId.toLowerCase().includes(q) ||
          emp.displayName.toLowerCase().includes(q) ||
          emp.upn.toLowerCase().includes(q) ||
          emp.email.toLowerCase().includes(q) ||
          emp.departmentId.toLowerCase().includes(q) ||
          emp.departmentName.toLowerCase().includes(q)
        );
      })
      .map(emp => ({ ...emp }));
  }

  public async getHrmEmployeeById(
    employeeId: string
  ): Promise<IHrmEmployeeSnapshot | null> {
    const found = this._employees.find(
      e => e.employeeId.toLowerCase() === employeeId.toLowerCase()
    );
    return found ? { ...found } : null;
  }
}

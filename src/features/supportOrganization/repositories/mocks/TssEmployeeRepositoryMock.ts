import { ITssEmployee } from '../../domain/models';
import { ITssEmployeeRepository } from '../ITssEmployeeRepository';
import { TSS_ROLES } from '../../constants';

export class TssEmployeeRepositoryMock implements ITssEmployeeRepository {
  private _employees: ITssEmployee[] = [
    {
      id: 'tss-emp-1',
      employeeId: 'NV001',
      upn: 'admin@ctin.vn',
      displayName: 'Admin CTIN',
      email: 'admin@ctin.vn',
      jobTitle: 'System Administrator',
      departmentId: 'DEPT_IT',
      departmentName: 'Phòng Công nghệ thông tin',
      isTssAllocated: true,
      tssRole: TSS_ROLES.SYSTEM_ADMIN,
      status: 'Active',
      createdDate: '2026-01-01T00:00:00Z',
      modifiedDate: '2026-01-01T00:00:00Z',
    },
    {
      id: 'tss-emp-2',
      employeeId: 'NV002',
      upn: 'lead.hn@ctin.vn',
      displayName: 'Trưởng nhóm Hà Nội',
      email: 'lead.hn@ctin.vn',
      jobTitle: 'Team Leader',
      departmentId: 'DEPT_NET',
      departmentName: 'Trung tâm Hạ tầng Mạng',
      isTssAllocated: true,
      tssRole: TSS_ROLES.MANAGER,
      status: 'Active',
      createdDate: '2026-01-01T00:00:00Z',
      modifiedDate: '2026-01-01T00:00:00Z',
    },
    {
      id: 'tss-emp-3',
      employeeId: 'NV003',
      upn: 'agent.hn@ctin.vn',
      displayName: 'Kỹ thuật viên Hà Nội',
      email: 'agent.hn@ctin.vn',
      jobTitle: 'Support Engineer',
      departmentId: 'DEPT_NET',
      departmentName: 'Trung tâm Hạ tầng Mạng',
      isTssAllocated: true,
      tssRole: TSS_ROLES.SUPPORT_AGENT,
      status: 'Active',
      createdDate: '2026-01-01T00:00:00Z',
      modifiedDate: '2026-01-01T00:00:00Z',
    },
  ];

  public async getAll(): Promise<ITssEmployee[]> {
    return this._employees.map(e => ({ ...e }));
  }

  public async getAllForSynchronization(): Promise<ITssEmployee[]> {
    return this.getAll();
  }

  public async getByEmployeeId(employeeId: string): Promise<ITssEmployee | null> {
    const found = this._employees.find(
      e => e.employeeId.toLowerCase() === employeeId.toLowerCase()
    );
    return found ? { ...found } : null;
  }

  public async getByUpn(upn: string): Promise<ITssEmployee | null> {
    const found = this._employees.find(
      e => e.upn.toLowerCase() === upn.toLowerCase()
    );
    return found ? { ...found } : null;
  }

  public async add(
    employee: Omit<ITssEmployee, 'id' | 'createdDate' | 'modifiedDate'>
  ): Promise<ITssEmployee> {
    const now = new Date().toISOString();
    const newEmp: ITssEmployee = {
      ...employee,
      id: `tss-emp-${Date.now()}`,
      createdDate: now,
      modifiedDate: now,
    };
    this._employees.push(newEmp);
    return { ...newEmp };
  }

  public async update(id: string, updates: Partial<ITssEmployee>): Promise<ITssEmployee> {
    const index = this._employees.findIndex(e => e.id === id);
    if (index === -1) {
      throw new Error(`Employee with ID ${id} not found.`);
    }
    const updated: ITssEmployee = {
      ...this._employees[index],
      ...updates,
      modifiedDate: new Date().toISOString(),
    };
    this._employees[index] = updated;
    return { ...updated };
  }
}

import { ITssEmployee } from '../domain/models';

export interface ITssEmployeeRepository {
  getAll(): Promise<ITssEmployee[]>;
  getByEmployeeId(employeeId: string): Promise<ITssEmployee | null>;
  getByUpn(upn: string): Promise<ITssEmployee | null>;
  add(employee: Omit<ITssEmployee, 'id' | 'createdDate' | 'modifiedDate'>): Promise<ITssEmployee>;
  update(id: string, updates: Partial<ITssEmployee>): Promise<ITssEmployee>;
}

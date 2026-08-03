import { IHrmEmployeeSnapshot } from '../domain/models';

export interface IHrmReadRepository {
  searchHrmEmployees(query: string, departmentId?: string): Promise<IHrmEmployeeSnapshot[]>;
  getHrmEmployeeById(employeeId: string): Promise<IHrmEmployeeSnapshot | null>;
}

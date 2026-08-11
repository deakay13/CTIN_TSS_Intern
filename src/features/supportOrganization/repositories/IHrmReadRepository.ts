import { IHrmEmployeeSnapshot } from '../domain/models';

export interface IHrmReadRepository {
  getAllTssScopeEmployees(): Promise<IHrmEmployeeSnapshot[]>;
  searchHrmEmployees(query: string, departmentId?: string): Promise<IHrmEmployeeSnapshot[]>;
  getHrmEmployeeById(employeeId: string): Promise<IHrmEmployeeSnapshot | null>;
}

import type { WebPartContext } from '@microsoft/sp-webpart-base';
import { ENV_TSS_TARGET_SITE_URL } from '@config/EnvConfig';
import ListRepository from '@core/repositories/ListRepository';
import { ITssEmployeeRepository } from './ITssEmployeeRepository';
import { ITssEmployee } from '../domain/models';
import { TssRole, TSS_ROLES } from '../constants';

export class SharePointTssEmployeeRepository extends ListRepository implements ITssEmployeeRepository {
  private readonly listTitle: string = 'TSS_Employees';

  constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
  }

  public async getAll(): Promise<ITssEmployee[]> {
    try {
      const items = await this.getAllItems<any>(this.listTitle);
      console.log('[SharePointTssEmployeeRepository] Loaded TSS_Employees count:', items.length);
      return items.map((item) => this.mapToTssEmployee(item));
    } catch (error) {
      console.warn(`[SharePointTssEmployeeRepository] Failed to fetch items from ${this.listTitle}:`, error);
      return [];
    }
  }

  public async getByEmployeeId(employeeId: string): Promise<ITssEmployee | null> {
    try {
      const escaped = employeeId.replace(/'/g, "''");
      const items = await this.getAllItems<any>(this.listTitle, {
        filter: `EmployeeKey eq '${escaped}' or Title eq '${escaped}'`,
        top: 1,
      });
      if (items.length > 0) {
        return this.mapToTssEmployee(items[0]);
      }
      return null;
    } catch (error) {
      console.warn(`[SharePointTssEmployeeRepository] Error fetching by employeeId ${employeeId}:`, error);
      return null;
    }
  }

  public async getByUpn(upn: string): Promise<ITssEmployee | null> {
    try {
      const escaped = upn.replace(/'/g, "''");
      const items = await this.getAllItems<any>(this.listTitle, {
        filter: `Email eq '${escaped}' or EmployeeKey eq '${escaped}'`,
        top: 1,
      });
      if (items.length > 0) {
        return this.mapToTssEmployee(items[0]);
      }
      return null;
    } catch (error) {
      console.warn(`[SharePointTssEmployeeRepository] Error fetching by upn ${upn}:`, error);
      return null;
    }
  }

  public async add(employee: Omit<ITssEmployee, 'id' | 'createdDate' | 'modifiedDate'>): Promise<ITssEmployee> {
    console.log('[SharePointTssEmployeeRepository] Adding new employee to TSS_Employees:', employee);
    const itemData: Record<string, unknown> = {
      Title: employee.displayName || employee.employeeId,
      EmployeeKey: employee.employeeId || employee.upn,
      FullName: employee.displayName,
      Email: employee.email || employee.upn,
      DepartmentCode: employee.departmentId || employee.departmentName || '',
      Region: employee.region || 'Bắc',
      IsTssActive: employee.status === 'Active' || employee.isTssAllocated,
      JobTitle: employee.jobTitle || '',
      EmploymentStatus: 'Active',
      LastSyncedAt: new Date().toISOString(),
    };

    console.log('[SharePointTssEmployeeRepository] Final itemData Region sent:', itemData.Region);
    const createdItem = await this.addItem<any>(this.listTitle, itemData);
    console.log('[SharePointTssEmployeeRepository] Successfully added item to TSS_Employees:', createdItem);
    return this.mapToTssEmployee(createdItem);
  }

  public async update(id: string, updates: Partial<ITssEmployee>): Promise<ITssEmployee> {
    console.log(`[SharePointTssEmployeeRepository] Updating employee ${id}:`, updates);
    const numericId = parseInt(id, 10);
    const itemData: Record<string, unknown> = {};

    if (updates.displayName !== undefined) itemData.FullName = updates.displayName;
    if (updates.status !== undefined) itemData.IsTssActive = updates.status === 'Active';
    if (updates.isTssAllocated !== undefined) itemData.IsTssActive = updates.isTssAllocated;
    if (updates.jobTitle !== undefined) itemData.JobTitle = updates.jobTitle;
    if (updates.region !== undefined) itemData.Region = updates.region;

    itemData.LastSyncedAt = new Date().toISOString();

    if (isNaN(numericId)) {
      const found = await this.getByEmployeeId(id);
      if (found) {
        await this.updateItem(this.listTitle, parseInt(found.id, 10), itemData);
        return { ...found, ...updates };
      }
      throw new Error(`Cannot update TSS_Employees item: Invalid numeric ID ${id}`);
    }

    await this.updateItem(this.listTitle, numericId, itemData);
    const updatedItem = await this.getItemById<any>(this.listTitle, numericId);
    return updatedItem ? this.mapToTssEmployee(updatedItem) : ({ id, ...updates } as ITssEmployee);
  }

  private mapToTssEmployee(item: any): ITssEmployee {
    const isTssActive = item.IsTssActive !== false;
    return {
      id: String(item.Id || item.ID),
      employeeId: item.EmployeeKey || item.Title || '',
      upn: item.Email || item.EmployeeKey || '',
      displayName: item.FullName || item.Title || '',
      email: item.Email || '',
      jobTitle: item.JobTitle || '',
      departmentId: item.DepartmentCode || '',
      departmentName: item.DepartmentCode || '',
      isTssAllocated: isTssActive,
      tssRole: (item.OrganizationRole as TssRole) || TSS_ROLES.SUPPORT_AGENT,
      status: isTssActive ? 'Active' : 'Inactive',
      region: item.Region || 'Bắc',
      createdDate: item.Created || new Date().toISOString(),
      modifiedDate: item.Modified || new Date().toISOString(),
    };
  }
}

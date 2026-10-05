import type { WebPartContext } from '@microsoft/sp-webpart-base';
import { ENV_TSS_TARGET_SITE_URL } from '@config/EnvConfig';
import ListRepository from '@core/repositories/ListRepository';
import { getEmployeeDisplayName } from '@core/helper/employeeHelper';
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
      return await this.getAllForSynchronization();
    } catch (error) {
      console.warn(`[SharePointTssEmployeeRepository] Failed to fetch items from ${this.listTitle}:`, error);
      return [];
    }
  }

  public async getAllForSynchronization(): Promise<ITssEmployee[]> {
    const items = await this.getAllItems<any>(this.listTitle);
    console.log('[SharePointTssEmployeeRepository] Loaded strict TSS_Employees count:', items.length);
    return items.map((item) => this.mapToTssEmployee(item));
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
    const itemData: Record<string, unknown> = {
      Title: employee.displayName || employee.employeeId,
      EmployeeKey: employee.employeeId || employee.upn,
      FullName: employee.displayName,
      Email: employee.email || employee.upn,
      Phone: employee.phone || '',
      DepartmentCode: employee.departmentId || employee.departmentName || '',
      Region: employee.region || 'Bắc',
      IsTssActive: employee.status === 'Active' || employee.isTssAllocated,
      JobTitle: employee.jobTitle || '',
      EmploymentStatus: 'Active',
      LastSyncedAt: new Date().toISOString(),
      TssRole: employee.tssRole || 'SupportAgent',
    };

    console.log(
      '[SharePointTssEmployeeRepository] add:PAYLOAD',
      JSON.stringify({
        timestamp: new Date().toISOString(),
        listTitle: this.listTitle,
        itemData: this.debugPayload(itemData),
        phonePresent: Boolean(employee.phone?.trim()),
      })
    );
    const createdItem = await this.addItem<any>(this.listTitle, itemData);
    console.log(
      '[SharePointTssEmployeeRepository] add:SUCCESS',
      JSON.stringify({
        timestamp: new Date().toISOString(),
        createdId: createdItem?.Id || createdItem?.ID,
      })
    );
    return this.mapToTssEmployee(createdItem);
  }

  public async update(id: string, updates: Partial<ITssEmployee>): Promise<ITssEmployee> {
    const numericId = parseInt(id, 10);
    const itemData: Record<string, unknown> = {};

    if (updates.employeeId !== undefined) itemData.EmployeeKey = updates.employeeId;
    if (updates.displayName !== undefined) {
      itemData.Title = updates.displayName;
      itemData.FullName = updates.displayName;
    }
    if (updates.email !== undefined || updates.upn !== undefined) {
      itemData.Email = updates.email || updates.upn || '';
    }
    if (updates.phone !== undefined) itemData.Phone = updates.phone;
    if (updates.departmentId !== undefined || updates.departmentName !== undefined) {
      itemData.DepartmentCode = updates.departmentId || updates.departmentName || '';
    }
    if (updates.status !== undefined) itemData.IsTssActive = updates.status === 'Active';
    if (updates.isTssAllocated !== undefined) itemData.IsTssActive = updates.isTssAllocated;
    if (updates.jobTitle !== undefined) itemData.JobTitle = updates.jobTitle;
    if (updates.region !== undefined) itemData.Region = updates.region;
    if (updates.tssRole !== undefined) itemData.TssRole = updates.tssRole;

    itemData.LastSyncedAt = new Date().toISOString();

    console.log(
      '[SharePointTssEmployeeRepository] update:PAYLOAD',
      JSON.stringify({
        timestamp: new Date().toISOString(),
        id,
        numericId,
        updates: this.debugPayload({ ...updates }),
        itemDataSentToSharePoint: this.debugPayload(itemData),
        phonePresent: Boolean(updates.phone?.trim()),
      })
    );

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
    console.log(
      '[SharePointTssEmployeeRepository] update:SUCCESS',
      JSON.stringify({
        timestamp: new Date().toISOString(),
        numericId,
        resultId: updatedItem?.Id || updatedItem?.ID,
      })
    );
    return updatedItem ? this.mapToTssEmployee(updatedItem) : ({ id, ...updates } as ITssEmployee);
  }

  private mapToTssEmployee(item: any): ITssEmployee {
    const isTssActive = item.IsTssActive !== false;
    let rawRole: any = item.TssRole || item.Role;
    if (typeof rawRole === 'object' && rawRole !== null && rawRole.Value) {
      rawRole = rawRole.Value;
    }
    const resolvedRole = typeof rawRole === 'string' && rawRole.trim() !== '' ? rawRole : TSS_ROLES.SUPPORT_AGENT;

    console.log(
      '[TSS_ROLE_DEBUG] SharePointTssEmployeeRepository.mapToTssEmployee:',
      JSON.stringify(
        {
          id: item.Id || item.ID,
          employeeKey: item.EmployeeKey,
          title: item.Title,
          fullName: item.FullName,
          rawItemTssRole: item.TssRole,
          rawItemRole: item.Role,
          extractedRole: rawRole,
          resolvedRole,
          rawKeysInItem: Object.keys(item),
        },
        null,
        2
      )
    );

    return {
      id: String(item.Id || item.ID),
      employeeId: item.EmployeeKey || item.Title || '',
      upn: item.Email || item.EmployeeKey || '',
      displayName: getEmployeeDisplayName(item),
      email: item.Email || '',
      phone: typeof item.Phone === 'string' && item.Phone.trim()
        ? item.Phone.trim()
        : undefined,
      jobTitle: item.JobTitle || '',
      departmentId: item.DepartmentCode || '',
      departmentName: item.DepartmentCode || '',
      isTssAllocated: isTssActive,
      tssRole: resolvedRole as TssRole,
      status: isTssActive ? 'Active' : 'Inactive',
      region: item.Region || 'Bắc',
      createdDate: item.Created || new Date().toISOString(),
      modifiedDate: item.Modified || new Date().toISOString(),
    };
  }

  private debugPayload(payload: Record<string, unknown>): Record<string, unknown> {
    const {
      Phone: _sharePointPhone,
      phone: _modelPhone,
      ...safePayload
    } = payload;
    return safePayload;
  }
}

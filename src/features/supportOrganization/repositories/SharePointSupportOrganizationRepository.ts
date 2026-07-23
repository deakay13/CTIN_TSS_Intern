import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_HRM_EMPLOYEE_DIRECTORY_LIST_TITLE,
  ENV_TSS_HRM_SUPPORT_CENTER_DEPARTMENT_CODE,
  ENV_TSS_SUPPORT_STAFF_LIST_TITLE,
  ENV_TSS_TARGET_SITE_URL,
} from "@config/EnvConfig";
import DepartmentRepository from "@core/repositories/DepartmentRepository";
import ListRepository from "@core/repositories/ListRepository";
import { SUPPORT_LEVELS, SUPPORT_REGIONS, type SupportLevel, type SupportRegion } from "@features/supportCore";

import {
  HRM_DIRECTORY_SELECT_FIELDS,
  HRM_DIRECTORY_FIELDS,
  SUPPORT_STAFF_FIELDS,
  SUPPORT_STAFF_SELECT_FIELDS,
} from "../config/supportOrganizationSharePointSchema";
import {
  HRM_DIRECTORY_SYNC_STATES,
  SUPPORT_ORGANIZATION_ROLES,
} from "../models/ISupportOrganization";
import type {
  HrmDirectorySyncState,
  HrmMembershipType,
  IHrmCenterEmployee,
  IHrmDepartmentMembership,
  IHrmDirectorySynchronizationResult,
  ISupportOrganizationRepository,
  ISupportStaff,
  ISupportStaffPersistenceDraft,
  SupportOrganizationRole,
} from "../models/ISupportOrganization";
import HrmCenterDirectoryService from "../services/HrmCenterDirectoryService";

type SharePointListItem = Record<string, unknown>;

const toIsoString = (value: Date): string => value.toISOString();
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;

/**
 * Persists the TSS-owned organization projection. HRM is only read through
 * DepartmentRepository; neither directory nor allocation writes can alter HRM.
 */
export default class SharePointSupportOrganizationRepository
  extends ListRepository
  implements ISupportOrganizationRepository
{
  private readonly departmentRepository: DepartmentRepository;

  public constructor(context: WebPartContext) {
    super(context, ENV_TSS_TARGET_SITE_URL);
    this.departmentRepository = new DepartmentRepository(context);
  }

  public async getDirectory(): Promise<readonly IHrmCenterEmployee[]> {
    const items = await this.getAllItems<SharePointListItem>(this.getDirectoryListTitle(), {
      select: [...HRM_DIRECTORY_SELECT_FIELDS],
    });
    return items.map((item) => this.mapDirectory(item));
  }

  public async synchronizeDirectory(): Promise<IHrmDirectorySynchronizationResult> {
    const synchronizedAt = new Date();
    const synchronizedEmployees = new HrmCenterDirectoryService().getCenterEmployees(
      await this.departmentRepository.getAllDepartments(),
      this.getCenterDepartmentCode(),
      synchronizedAt,
    );
    const listTitle = this.getDirectoryListTitle();
    const existingItems = await this.getAllItems<SharePointListItem>(listTitle, {
      select: [...HRM_DIRECTORY_SELECT_FIELDS],
    });
    const existingByKey = new Map(existingItems.map((item) => [this.getRequiredString(item, HRM_DIRECTORY_FIELDS.employeeKey), item]));
    const synchronizedKeys = new Set(synchronizedEmployees.map((employee) => employee.employeeKey));

    await Promise.all(synchronizedEmployees.map(async (employee) => {
      const existing = existingByKey.get(employee.employeeKey);
      const values = this.toDirectoryFields(employee);
      if (existing) {
        await this.updateItem(listTitle, this.getRequiredId(existing), values);
      } else {
        await this.addItem(listTitle, values);
      }
    }));

    const removedEmployeeKeys = existingItems
      .filter((item) => item[HRM_DIRECTORY_FIELDS.isInTttk] === true)
      .map((item) => this.getRequiredString(item, HRM_DIRECTORY_FIELDS.employeeKey))
      .filter((employeeKey) => !synchronizedKeys.has(employeeKey));
    await Promise.all(removedEmployeeKeys.map(async (employeeKey) => {
      const existing = existingByKey.get(employeeKey);
      if (!existing) return;
      await this.updateItem(listTitle, this.getRequiredId(existing), {
        [HRM_DIRECTORY_FIELDS.isInTttk]: false,
        [HRM_DIRECTORY_FIELDS.syncState]: "RemovedFromHrm",
        [HRM_DIRECTORY_FIELDS.lastSyncedAt]: toIsoString(synchronizedAt),
      });
    }));

    return { synchronizedEmployees, removedEmployeeKeys };
  }

  public async getStaff(): Promise<readonly ISupportStaff[]> {
    const items = await this.getAllItems<SharePointListItem>(this.getStaffListTitle(), {
      select: [...SUPPORT_STAFF_SELECT_FIELDS],
    });
    return items.map((item) => this.mapStaff(item));
  }

  public async saveStaff(draft: ISupportStaffPersistenceDraft, id?: number): Promise<ISupportStaff> {
    const listTitle = this.getStaffListTitle();
    const existingItems = await this.getAllItems<SharePointListItem>(listTitle, {
      select: [...SUPPORT_STAFF_SELECT_FIELDS],
    });
    const duplicate = existingItems.find((item) =>
      this.getRequiredString(item, SUPPORT_STAFF_FIELDS.employeeKey) === draft.employeeKey
      && this.getRequiredId(item) !== id,
    );
    if (duplicate) throw new Error("A support staff allocation already exists for this employee.");

    const values = this.toStaffFields(draft);
    if (id !== undefined) {
      if (!existingItems.some((item) => this.getRequiredId(item) === id)) {
        throw new Error("Support staff allocation was not found.");
      }
      await this.updateItem(listTitle, id, values);
      return { id, ...draft };
    }

    const created = await this.addItem<SharePointListItem>(listTitle, values);
    return { id: this.getRequiredId(created), ...draft };
  }

  private getDirectoryListTitle(): string {
    if (!ENV_TSS_HRM_EMPLOYEE_DIRECTORY_LIST_TITLE) {
      throw new Error("TSS_HRM_EMPLOYEE_DIRECTORY_LIST_TITLE is not configured.");
    }
    return ENV_TSS_HRM_EMPLOYEE_DIRECTORY_LIST_TITLE;
  }

  private getStaffListTitle(): string {
    if (!ENV_TSS_SUPPORT_STAFF_LIST_TITLE) {
      throw new Error("TSS_SUPPORT_STAFF_LIST_TITLE is not configured.");
    }
    return ENV_TSS_SUPPORT_STAFF_LIST_TITLE;
  }

  private getCenterDepartmentCode(): string {
    if (!ENV_TSS_HRM_SUPPORT_CENTER_DEPARTMENT_CODE) {
      throw new Error("TSS_HRM_SUPPORT_CENTER_DEPARTMENT_CODE is not configured.");
    }
    return ENV_TSS_HRM_SUPPORT_CENTER_DEPARTMENT_CODE;
  }

  private toDirectoryFields(employee: IHrmCenterEmployee): Record<string, unknown> {
    return {
      [HRM_DIRECTORY_FIELDS.title]: employee.displayName,
      [HRM_DIRECTORY_FIELDS.employeeKey]: employee.employeeKey,
      [HRM_DIRECTORY_FIELDS.email]: employee.email,
      [HRM_DIRECTORY_FIELDS.displayName]: employee.displayName,
      [HRM_DIRECTORY_FIELDS.departmentsJson]: JSON.stringify(employee.departments),
      [HRM_DIRECTORY_FIELDS.membershipTypesJson]: JSON.stringify(employee.membershipTypes),
      [HRM_DIRECTORY_FIELDS.isInTttk]: employee.isInTttk,
      [HRM_DIRECTORY_FIELDS.lastSyncedAt]: toIsoString(employee.lastSyncedAt),
      [HRM_DIRECTORY_FIELDS.syncState]: employee.syncState,
    };
  }

  private toStaffFields(staff: ISupportStaffPersistenceDraft): Record<string, unknown> {
    return {
      [SUPPORT_STAFF_FIELDS.title]: staff.displayNameSnapshot,
      [SUPPORT_STAFF_FIELDS.employeeKey]: staff.employeeKey,
      [SUPPORT_STAFF_FIELDS.emailSnapshot]: staff.emailSnapshot,
      [SUPPORT_STAFF_FIELDS.displayNameSnapshot]: staff.displayNameSnapshot,
      [SUPPORT_STAFF_FIELDS.organizationRole]: staff.organizationRole,
      [SUPPORT_STAFF_FIELDS.supportLevel]: staff.supportLevel,
      [SUPPORT_STAFF_FIELDS.supportedRegions]: { results: staff.supportedRegions },
      [SUPPORT_STAFF_FIELDS.isActive]: staff.isActive,
      [SUPPORT_STAFF_FIELDS.effectiveFrom]: toIsoString(staff.effectiveFrom),
      [SUPPORT_STAFF_FIELDS.effectiveTo]: staff.effectiveTo ? toIsoString(staff.effectiveTo) : null,
      [SUPPORT_STAFF_FIELDS.note]: staff.note || null,
      [SUPPORT_STAFF_FIELDS.configuredByEmail]: staff.configuredByEmail,
      [SUPPORT_STAFF_FIELDS.configuredAt]: toIsoString(staff.configuredAt),
    };
  }

  private mapDirectory(item: SharePointListItem): IHrmCenterEmployee {
    return {
      employeeKey: this.getRequiredString(item, HRM_DIRECTORY_FIELDS.employeeKey),
      email: this.getRequiredString(item, HRM_DIRECTORY_FIELDS.email),
      displayName: this.getRequiredString(item, HRM_DIRECTORY_FIELDS.displayName),
      departments: this.getJsonArray<IHrmDepartmentMembership>(item, HRM_DIRECTORY_FIELDS.departmentsJson),
      membershipTypes: this.getJsonArray<HrmMembershipType>(item, HRM_DIRECTORY_FIELDS.membershipTypesJson),
      isInTttk: item[HRM_DIRECTORY_FIELDS.isInTttk] === true,
      lastSyncedAt: this.getRequiredDate(item, HRM_DIRECTORY_FIELDS.lastSyncedAt),
      syncState: this.getHrmSyncState(this.getRequiredString(item, HRM_DIRECTORY_FIELDS.syncState)),
    };
  }

  private mapStaff(item: SharePointListItem): ISupportStaff {
    return {
      id: this.getRequiredId(item),
      employeeKey: this.getRequiredString(item, SUPPORT_STAFF_FIELDS.employeeKey),
      emailSnapshot: this.getRequiredString(item, SUPPORT_STAFF_FIELDS.emailSnapshot),
      displayNameSnapshot: this.getRequiredString(item, SUPPORT_STAFF_FIELDS.displayNameSnapshot),
      organizationRole: this.getOrganizationRole(this.getRequiredString(item, SUPPORT_STAFF_FIELDS.organizationRole)),
      supportLevel: this.getOptionalSupportLevel(item[SUPPORT_STAFF_FIELDS.supportLevel]),
      supportedRegions: this.getSupportRegions(item[SUPPORT_STAFF_FIELDS.supportedRegions]),
      isActive: item[SUPPORT_STAFF_FIELDS.isActive] === true,
      effectiveFrom: this.getRequiredDate(item, SUPPORT_STAFF_FIELDS.effectiveFrom),
      effectiveTo: this.getOptionalDate(item[SUPPORT_STAFF_FIELDS.effectiveTo]),
      note: this.getOptionalString(item[SUPPORT_STAFF_FIELDS.note]),
      configuredByEmail: this.getRequiredString(item, SUPPORT_STAFF_FIELDS.configuredByEmail),
      configuredAt: this.getRequiredDate(item, SUPPORT_STAFF_FIELDS.configuredAt),
    };
  }

  private getRequiredId(item: SharePointListItem): number {
    const id = Number(item.Id);
    if (!Number.isFinite(id) || id < 1) throw new Error("SharePoint item Id is required.");
    return id;
  }

  private getRequiredString(item: SharePointListItem, field: string): string {
    const value = this.getOptionalString(item[field]);
    if (!value) throw new Error(`Support organization field '${field}' is required.`);
    return value;
  }

  private getOptionalString(value: unknown): string | undefined {
    return typeof value === "string" && value.trim() ? value.trim() : undefined;
  }

  private getRequiredDate(item: SharePointListItem, field: string): Date {
    const value = this.getOptionalDate(item[field]);
    if (!value) throw new Error(`Support organization field '${field}' is required.`);
    return value;
  }

  private getOptionalDate(value: unknown): Date | undefined {
    if (typeof value !== "string" || !value) return undefined;
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw new Error("Support organization contains an invalid date.");
    return date;
  }

  private getJsonArray<T>(item: SharePointListItem, field: string): readonly T[] {
    const value = item[field];
    if (typeof value !== "string") throw new Error(`Support organization field '${field}' must be JSON.`);
    try {
      const parsed: unknown = JSON.parse(value);
      if (!Array.isArray(parsed)) throw new Error("not an array");
      return parsed as T[];
    } catch {
      throw new Error(`Support organization field '${field}' contains invalid JSON.`);
    }
  }

  private getSupportRegions(value: unknown): readonly SupportRegion[] {
    const values = Array.isArray(value) ? value : isRecord(value) && Array.isArray(value.results) ? value.results : [];
    return values.filter((item): item is SupportRegion => typeof item === "string" && SUPPORT_REGIONS.indexOf(item as SupportRegion) >= 0);
  }

  private getOptionalSupportLevel(value: unknown): SupportLevel | undefined {
    return typeof value === "string" && SUPPORT_LEVELS.indexOf(value as SupportLevel) >= 0 ? value as SupportLevel : undefined;
  }

  private getOrganizationRole(value: string): SupportOrganizationRole {
    if (SUPPORT_ORGANIZATION_ROLES.indexOf(value as SupportOrganizationRole) < 0) {
      throw new Error("Support organization has an invalid OrganizationRole value.");
    }
    return value as SupportOrganizationRole;
  }

  private getHrmSyncState(value: string): HrmDirectorySyncState {
    if (HRM_DIRECTORY_SYNC_STATES.indexOf(value as HrmDirectorySyncState) < 0) {
      throw new Error("Support organization has an invalid SyncState value.");
    }
    return value as HrmDirectorySyncState;
  }
}

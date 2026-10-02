import type { IAsset } from "./IAsset";
import type { ISupportCategory } from "./ISupportCategory";
import type { ISupportProject } from "./ISupportProject";
import type { IProjectPo, IProjectPoDraft } from "./IProjectPo";
import type { IProjectDeviceSupportPeriod, IDeviceSupportPeriodDraft } from "./IProjectPo";

export type ISupportProjectDraft = Omit<ISupportProject, "id">;
export interface IDeviceOptionPage {
  options: { value: string; label: string; subtitle?: string; serial?: string }[];
  nextLink?: string;
}
export type IAssetDraft = Omit<IAsset, "id"> & { supportProjectId?: number };
export type ISupportCategoryDraft = Omit<ISupportCategory, "id">;

export interface IOpenTicketReference {
  readonly customerId?: number;
  readonly projectId?: number;
  readonly deviceId?: number;
}

export interface IAssetListPageRequest {
  readonly pageSize: number;
  readonly nextLink?: string;
  readonly keyword?: string;
  readonly vendorId?: number;
  readonly status?: string;
  readonly deviceType?: string;
  readonly projectId?: number;
}

export interface IAssetListPage {
  readonly items: readonly IAsset[];
  readonly nextLink?: string;
}

export interface ICategoryListPageRequest {
  readonly pageSize: number;
  readonly nextLink?: string;
  readonly keyword?: string;
  readonly customerCode?: string;
  readonly region?: string;
  readonly serviceGroup?: string;
  readonly isActive?: boolean;
}

export interface ICategoryListPage {
  readonly items: readonly ISupportCategory[];
  readonly nextLink?: string;
}

export type ProjectListStatus = "active" | "inactive" | "expired";

export interface IProjectListPageRequest {
  readonly pageSize: number;
  readonly nextLink?: string;
  readonly keyword?: string;
  readonly customerCode?: string;
  readonly projectId?: number;
  readonly region?: string;
  readonly status?: ProjectListStatus;
  readonly serviceStartFrom?: string;
  readonly serviceStartTo?: string;
}

export interface IProjectListPage {
  readonly items: readonly ISupportProject[];
  readonly nextLink?: string;
}

export interface ISupportCatalogManagement {
  /** Refresh customer projections after an import or another external write. */
  invalidateCategoryData?(): void;
  /** Refresh projections after a replacement written by an integrated workflow. */
  invalidateDeviceData?(projectId?: number): void;
  listProjects(): Promise<readonly ISupportProject[]>;
  listProjectsPage?(request: IProjectListPageRequest): Promise<IProjectListPage>;
  getProjectTotalCount?(): Promise<number>;
  getProjectMetrics?(): Promise<{ 
    totalCount: number; 
    activeCount: number; 
    inactiveCount: number; 
    expiredCount: number; 
  }>;
  findProjectByCode?(code: string): Promise<ISupportProject | undefined>;
  hasActiveProjectsForCustomer?(customerId: number): Promise<boolean>;
  hasOpenTickets?(reference: IOpenTicketReference): Promise<boolean>;
  saveProject(draft: ISupportProjectDraft, id?: number): Promise<ISupportProject>;
  listProjectPos?(projectId: number): Promise<readonly IProjectPo[]>;
  listProjectSupportPeriods?(projectId: number): Promise<readonly IProjectDeviceSupportPeriod[]>;
  listDeviceSupportPeriods?(deviceId: number): Promise<readonly IProjectDeviceSupportPeriod[]>;
  saveDeviceSupportPeriod?(deviceId: number, draft: IDeviceSupportPeriodDraft, id?: number): Promise<IProjectDeviceSupportPeriod>;
  saveProjectPo?(projectId: number, draft: IProjectPoDraft, id?: number): Promise<IProjectPo>;
  assignProjectPoDevices?(projectId: number, projectPoId: number, deviceIds: readonly number[]): Promise<void>;
  listAssets(): Promise<readonly IAsset[]>;
  listAssetsByProject?(projectId: number): Promise<readonly IAsset[]>;
  listAssetsPage?(request: IAssetListPageRequest): Promise<IAssetListPage>;
  getAssetTotalCount?(): Promise<number>;
  getAssetMetrics?(): Promise<{ 
    totalCount: number; 
    operatingCount: number;
    replacedCount: number;
    retiredCount: number;
    supportActiveCount: number;
    supportExpiredCount: number;
    supportNotPurchasedCount: number;
  }>;
  checkAssetCodeExists?(assetCode: string, excludeId?: number): Promise<boolean>;
  checkSerialExists?(serialNumber: string, excludeId?: number): Promise<boolean>;
  findAssetById?(id: number): Promise<IAsset | undefined>;
  findDuplicateSerials?(serials: string[]): Promise<Set<string>>;
  saveAsset(draft: IAssetDraft, id?: number): Promise<IAsset>;
  linkDevicesToProject?(projectId: number, serialNumbers: string[]): Promise<void>;
  addDeviceIdsToProject?(projectId: number, deviceIds: readonly number[]): Promise<ISupportProject>;
  listCategories(): Promise<readonly ISupportCategory[]>;
  listCategoriesPage?(request: ICategoryListPageRequest): Promise<ICategoryListPage>;
  getCategoryTotalCount?(): Promise<number>;
  getCategoryMetrics?(): Promise<{ totalCount: number, activeCount: number, inactiveCount: number }>;
  findCategoryByCode?(code: string): Promise<ISupportCategory | undefined>;
  saveCategory(draft: ISupportCategoryDraft, id?: number): Promise<ISupportCategory>;
  getVendorOptions?(): Promise<{ value: string; label: string; id?: number; vendorName?: string; vendorCode?: string }[]>;
  getTicketOptions?(): Promise<{ value: string; label: string; id?: number }[]>;
  getEmployeeOptions?(): Promise<{ value: string; label: string; id?: number }[]>;
  getDeviceOptions?(): Promise<{ value: string; label: string; id?: number; assetCode?: string; serialNumber?: string }[]>;
  findDeviceIdsBySerialNumbers?(serialNumbers: readonly string[]): Promise<readonly { id: number; serialNumber: string }[]>;
  getProjectOptions?(): Promise<{ value: string; label: string; code?: string; name?: string; customerId?: string | number; customerCode?: string; customerName?: string; id?: string | number }[]>;
  getProjectsByDeviceIds?(deviceIds: readonly number[]): Promise<readonly ISupportProject[]>;
  searchDeviceOptions?(keyword: string, selectedIds?: readonly string[], nextLink?: string): Promise<IDeviceOptionPage>;
  getPoOptions?(): Promise<{ value: string; label: string; id?: number; poCode?: string }[]>;
  getSlaOptions?(): Promise<{ value: string; label: string }[]>;
}

import type { IAsset } from "./IAsset";
import type { ISupportCategory } from "./ISupportCategory";
import type { ISupportProject } from "./ISupportProject";

export type ISupportProjectDraft = Omit<ISupportProject, "id">;
export interface IDeviceOptionPage {
  options: { value: string; label: string; subtitle?: string; serial?: string }[];
  nextLink?: string;
}
export type IAssetDraft = Omit<IAsset, "id"> & { supportProjectId?: number };
export type ISupportCategoryDraft = Omit<ISupportCategory, "id">;

export interface ISupportCatalogManagement {
  listProjects(): Promise<readonly ISupportProject[]>;
  saveProject(draft: ISupportProjectDraft, id?: number): Promise<ISupportProject>;
  listAssets(): Promise<readonly IAsset[]>;
  saveAsset(draft: IAssetDraft, id?: number): Promise<IAsset>;
  linkDevicesToProject?(projectId: number, serialNumbers: string[]): Promise<void>;
  listCategories(): Promise<readonly ISupportCategory[]>;
  saveCategory(draft: ISupportCategoryDraft, id?: number): Promise<ISupportCategory>;
  getVendorOptions?(): Promise<{ value: string; label: string; id?: number; vendorName?: string; vendorCode?: string }[]>;
  getTicketOptions?(): Promise<{ value: string; label: string; id?: number }[]>;
  getEmployeeOptions?(): Promise<{ value: string; label: string; id?: number }[]>;
  getDeviceOptions?(): Promise<{ value: string; label: string; id?: number; assetCode?: string; serialNumber?: string }[]>;
  searchDeviceOptions?(keyword: string, selectedIds?: readonly string[], nextLink?: string): Promise<IDeviceOptionPage>;
  getPoOptions?(): Promise<{ value: string; label: string; id?: number; poCode?: string }[]>;
}

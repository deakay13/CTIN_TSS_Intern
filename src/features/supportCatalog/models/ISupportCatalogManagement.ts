import type { IAsset } from "./IAsset";
import type { IDeviceReplacement, IDeviceReplacementDraft } from "./IDeviceReplacement";
import type { ISupportCategory } from "./ISupportCategory";
import type { ISupportProject } from "./ISupportProject";

export type ISupportProjectDraft = Omit<ISupportProject, "id">;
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
  listDeviceReplacements?(): Promise<readonly IDeviceReplacement[]>;
  saveDeviceReplacement?(draft: IDeviceReplacementDraft): Promise<IDeviceReplacement>;
  getVendorOptions?(): Promise<{ value: string; label: string; id?: number; vendorName?: string; vendorCode?: string }[]>;
  getTicketOptions?(): Promise<{ value: string; label: string; id?: number }[]>;
  getEmployeeOptions?(): Promise<{ value: string; label: string; id?: number }[]>;
  getDeviceOptions?(): Promise<{ value: string; label: string; id?: number; assetCode?: string; serialNumber?: string }[]>;
  getPoOptions?(): Promise<{ value: string; label: string; id?: number; poCode?: string }[]>;
}

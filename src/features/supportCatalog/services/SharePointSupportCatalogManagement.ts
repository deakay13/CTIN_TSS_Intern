import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { IAsset } from "../models/IAsset";

import type { ISupportCategory } from "../models/ISupportCategory";
import type { ISupportProject } from "../models/ISupportProject";
import type {
  IAssetDraft,
  IAssetListPage,
  IAssetListPageRequest,
  ICategoryListPage,
  ICategoryListPageRequest,
  IProjectListPage,
  IProjectListPageRequest,
  ISupportCatalogManagement,
  ISupportCategoryDraft,
  ISupportProjectDraft,
  IDeviceOptionPage,
} from "../models/ISupportCatalogManagement";
import SupportCategoryRepository from "../repositories/SupportCategoryRepository";
import SupportProjectRepository from "../repositories/SupportProjectRepository";
import AssetRepository from "../repositories/AssetRepository";
import CatalogLookupRepository from "../repositories/CatalogLookupRepository";


export default class SharePointSupportCatalogManagement implements ISupportCatalogManagement {
  private readonly categoryRepo: SupportCategoryRepository;
  private readonly projectRepo: SupportProjectRepository;
  private readonly assetRepo: AssetRepository;
  private readonly lookupRepo: CatalogLookupRepository;


  public constructor(context: WebPartContext) {
    this.categoryRepo = new SupportCategoryRepository(context);
    this.projectRepo = new SupportProjectRepository(context);
    this.assetRepo = new AssetRepository(context);
    this.lookupRepo = new CatalogLookupRepository(context);

  }

  public async listCategories(): Promise<readonly ISupportCategory[]> {
    return this.categoryRepo.getAll();
  }

  public async listCategoriesPage(request: ICategoryListPageRequest): Promise<ICategoryListPage> {
    return this.categoryRepo.getPage(request);
  }

  public async getCategoryTotalCount(): Promise<number> {
    return this.categoryRepo.getTotalCount();
  }

  public async findCategoryByCode(code: string): Promise<ISupportCategory | undefined> {
    return this.categoryRepo.getByCode(code);
  }

  public async saveCategory(draft: ISupportCategoryDraft, id?: number): Promise<ISupportCategory> {
    if (id !== undefined && id > 0) {
      return this.categoryRepo.update(id, draft);
    }
    return this.categoryRepo.create(draft);
  }

  public async getCategoryServiceGroupChoices(): Promise<string[]> {
    return this.categoryRepo.getServiceGroupChoices();
  }

  public async getCategoryRegionChoices(): Promise<string[]> {
    return this.categoryRepo.getRegionChoices();
  }

  public async listProjects(): Promise<readonly ISupportProject[]> {
    return this.projectRepo.getAll();
  }

  public async listProjectsPage(request: IProjectListPageRequest): Promise<IProjectListPage> {
    return this.projectRepo.getPage(request);
  }

  public async getProjectTotalCount(): Promise<number> {
    return this.projectRepo.getTotalCount();
  }

  public async findProjectByCode(code: string): Promise<ISupportProject | undefined> {
    return this.projectRepo.getByCode(code);
  }

  public async linkDevicesToProject(projectId: number, serialNumbers: string[]): Promise<void> {
    if (!serialNumbers || serialNumbers.length === 0) return;
    const devices = await this.assetRepo.getAll();
    const targetSerials = new Set(serialNumbers.map(sn => sn.trim().toLowerCase()).filter(Boolean));
    if (targetSerials.size === 0) return;

    for (const device of devices) {
      if (device.serialNumber && targetSerials.has(device.serialNumber.trim().toLowerCase())) {
        if (device.supportProjectId !== projectId) {
          await this.assetRepo.update(device.id, { ...device, supportProjectId: projectId });
        }
      }
    }
  }

  public async saveProject(draft: ISupportProjectDraft, id?: number): Promise<ISupportProject> {
    let saved: ISupportProject;
    if (id !== undefined && id > 0) {
      saved = await this.projectRepo.update(id, draft);
    } else {
      saved = await this.projectRepo.create(draft);
    }
    this.lookupRepo.invalidateProjectDeviceContext(saved.id);
    return saved;
  }

  // Project choices removed as they are no longer in SupportProjectRepository

  public async getDeviceOptions(): Promise<{ value: string; label: string }[]> {
    return this.lookupRepo.getDeviceOptions();
  }

  public async findDeviceIdsBySerialNumbers(serialNumbers: readonly string[]): Promise<readonly { id: number; serialNumber: string }[]> {
    return this.lookupRepo.findDeviceIdsBySerialNumbers(serialNumbers);
  }

  public async getProjectOptions(): Promise<{ value: string; label: string; code?: string; name?: string; customerId?: string | number; customerCode?: string; customerName?: string; id?: string | number }[]> {
    return this.lookupRepo.getProjectOptions();
  }

  public async getProjectsByDeviceIds(deviceIds: readonly number[]): Promise<readonly ISupportProject[]> {
    return this.lookupRepo.getProjectsByDeviceIds(deviceIds);
  }

  public async searchDeviceOptions(keyword: string, selectedIds?: readonly string[], nextLink?: string): Promise<IDeviceOptionPage> {
    return this.lookupRepo.searchDeviceOptions(keyword, selectedIds, nextLink);
  }

  public async getPoOptions(): Promise<{ value: string; label: string }[]> {
    return this.lookupRepo.getPoOptions();
  }

  public async getVendorOptions(): Promise<{ value: string; label: string; vendorID?: string }[]> {
    return this.lookupRepo.getVendorOptions();
  }

  public async getSlaOptions(): Promise<{ value: string; label: string }[]> {
    return this.lookupRepo.getSlaOptions();
  }

  public async listAssets(): Promise<readonly IAsset[]> {
    return this.assetRepo.getAll();
  }

  public async listAssetsByProject(projectId: number): Promise<readonly IAsset[]> {
    return this.lookupRepo.getProjectAssets(projectId);
  }

  public async listAssetsPage(request: IAssetListPageRequest): Promise<IAssetListPage> {
    return this.assetRepo.getPage(request);
  }

  public async getAssetTotalCount(): Promise<number> {
    return this.assetRepo.getTotalCount();
  }

  public async checkSerialExists(serialNumber: string): Promise<boolean> {
    return this.assetRepo.checkSerialExists(serialNumber);
  }

  public async findDuplicateSerials(serials: string[]): Promise<Set<string>> {
    return this.assetRepo.findDuplicateSerials(serials);
  }

  public async saveAsset(draft: IAssetDraft, id?: number): Promise<IAsset> {
    if (id !== undefined && id > 0) {
      return this.assetRepo.update(id, draft);
    }
    return this.assetRepo.create(draft);
  }

  public async getDeviceTypeChoices(): Promise<string[]> {
    return this.assetRepo.getDeviceTypeChoices();
  }



  public async getDeviceStatusChoices(): Promise<string[]> {
    return this.assetRepo.getStatusChoices();
  }




  public async getTicketOptions(): Promise<{ value: string; label: string; id?: number }[]> {
    return this.lookupRepo.getTicketOptions();
  }

  public async getEmployeeOptions(): Promise<{ value: string; label: string; id?: number }[]> {
    return this.lookupRepo.getEmployeeOptions();
  }
}


import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { IAsset } from "../models/IAsset";
import type { IDeviceReplacement, IDeviceReplacementDraft } from "../models/IDeviceReplacement";
import type { ISupportCategory } from "../models/ISupportCategory";
import type { ISupportProject } from "../models/ISupportProject";
import type {
  IAssetDraft,
  ISupportCatalogManagement,
  ISupportCategoryDraft,
  ISupportProjectDraft,
} from "../models/ISupportCatalogManagement";
import SupportCategoryRepository from "../repositories/SupportCategoryRepository";
import SupportProjectRepository from "../repositories/SupportProjectRepository";
import AssetRepository from "../repositories/AssetRepository";
import CatalogLookupRepository from "../repositories/CatalogLookupRepository";
import DeviceReplacementRepository from "../repositories/DeviceReplacementRepository";

export default class SharePointSupportCatalogManagement implements ISupportCatalogManagement {
  private readonly categoryRepo: SupportCategoryRepository;
  private readonly projectRepo: SupportProjectRepository;
  private readonly assetRepo: AssetRepository;
  private readonly lookupRepo: CatalogLookupRepository;
  private readonly replacementRepo: DeviceReplacementRepository;

  public constructor(context: WebPartContext) {
    this.categoryRepo = new SupportCategoryRepository(context);
    this.projectRepo = new SupportProjectRepository(context);
    this.assetRepo = new AssetRepository(context);
    this.lookupRepo = new CatalogLookupRepository(context);
    this.replacementRepo = new DeviceReplacementRepository(context);
  }

  public async listCategories(): Promise<readonly ISupportCategory[]> {
    return this.categoryRepo.getAll();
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

  public async saveProject(draft: ISupportProjectDraft, id?: number): Promise<ISupportProject> {
    if (id !== undefined && id > 0) {
      return this.projectRepo.update(id, draft);
    }
    return this.projectRepo.create(draft);
  }

  public async getProjectRegionChoices(): Promise<string[]> {
    return this.projectRepo.getRegionChoices();
  }

  public async getProjectStatusChoices(): Promise<string[]> {
    return this.projectRepo.getStatusChoices();
  }

  public async getSlaOptions(): Promise<{ value: string; label: string }[]> {
    return this.lookupRepo.getSlaOptions();
  }

  public async getSupportTeamOptions(): Promise<{ value: string; label: string }[]> {
    return this.lookupRepo.getSupportTeamOptions();
  }

  public async listAssets(): Promise<readonly IAsset[]> {
    return this.assetRepo.getAll();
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

  public async getDeviceTechGroupChoices(): Promise<string[]> {
    return this.assetRepo.getTechGroupChoices();
  }

  public async getDeviceStatusChoices(): Promise<string[]> {
    return this.assetRepo.getStatusChoices();
  }

  public async getVendorOptions(): Promise<{ value: string; label: string; id: number }[]> {
    return this.lookupRepo.getVendorOptions();
  }

  public async listDeviceReplacements(): Promise<readonly IDeviceReplacement[]> {
    return this.replacementRepo.getReplacements();
  }

  public async saveDeviceReplacement(draft: IDeviceReplacementDraft): Promise<IDeviceReplacement> {
    return this.replacementRepo.createReplacement(draft);
  }

  public async getTicketOptions(): Promise<{ value: string; label: string; id?: number }[]> {
    return this.lookupRepo.getTicketOptions();
  }
}


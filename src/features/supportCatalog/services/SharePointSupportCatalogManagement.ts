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
import SupportCatalogTicketUsageRepository from "../repositories/SupportCatalogTicketUsageRepository";
import { SupportProjectConcurrencyError } from "../errors/SupportProjectConcurrencyError";
import { ProjectPoRepository } from "../repositories/ProjectPoRepository";
import { ProjectPoService } from "./ProjectPoService";
import type { IProjectPoDraft, IDeviceSupportPeriodDraft } from "../models/IProjectPo";
import { DeviceSupportPeriodRepository } from "../repositories/DeviceSupportPeriodRepository";
import { ENV_TSS_TARGET_SITE_URL } from "@config/EnvConfig";


export default class SharePointSupportCatalogManagement implements ISupportCatalogManagement {
  private static readonly READ_CACHE_TTL_MS = 5 * 60_000;
  private static readonly READ_CACHE_MAX_ENTRIES = 100;
  private readonly categoryRepo: SupportCategoryRepository;
  private readonly projectRepo: SupportProjectRepository;
  private readonly assetRepo: AssetRepository;
  private readonly lookupRepo: CatalogLookupRepository;
  private readonly ticketUsageRepo: SupportCatalogTicketUsageRepository;
  private readonly projectPoService: ProjectPoService;
  private readonly deviceSupportRepo: DeviceSupportPeriodRepository;
  private readonly readCache = new Map<string, { expiresAt: number; value: unknown }>();
  private readonly inFlightReads = new Map<string, Promise<unknown>>();


  public constructor(context: WebPartContext) {
    this.categoryRepo = new SupportCategoryRepository(context);
    this.projectRepo = new SupportProjectRepository(context);
    this.assetRepo = new AssetRepository(context);
    this.lookupRepo = new CatalogLookupRepository(context);
    this.ticketUsageRepo = new SupportCatalogTicketUsageRepository(context);
    const siteUrl = ENV_TSS_TARGET_SITE_URL || context.pageContext.web.absoluteUrl;
    this.projectPoService = new ProjectPoService(new ProjectPoRepository(context.spHttpClient, siteUrl));
    this.deviceSupportRepo = new DeviceSupportPeriodRepository(context.spHttpClient, siteUrl);

  }

  public async listCategories(): Promise<readonly ISupportCategory[]> {
    return this.readCached("category:all", () => this.categoryRepo.getAll());
  }

  public invalidateCategoryData(): void {
    this.categoryRepo.clearCache();
    this.invalidateReadCache("category:");
  }

  public invalidateDeviceData(_projectId?: number): void {
    this.assetRepo.clearCache();
    this.lookupRepo.invalidateDeviceData();
    this.projectRepo.clearCache();
    this.invalidateReadCache("asset:", "project:");
  }

  public async listCategoriesPage(request: ICategoryListPageRequest): Promise<ICategoryListPage> {
    return this.readCached(`category:page:${JSON.stringify(request)}`, () => this.categoryRepo.getPage(request));
  }

  public async getCategoryTotalCount(): Promise<number> {
    return this.readCached("category:total", () => this.categoryRepo.getTotalCount());
  }

  public async findCategoryByCode(code: string): Promise<ISupportCategory | undefined> {
    return this.categoryRepo.getByCode(code);
  }

  public async saveCategory(draft: ISupportCategoryDraft, id?: number): Promise<ISupportCategory> {
    const saved = id !== undefined && id > 0
      ? await this.categoryRepo.update(id, draft)
      : await this.categoryRepo.create(draft);
    this.invalidateCategoryData();
    return saved;
  }

  public async getCategoryServiceGroupChoices(): Promise<string[]> {
    return this.categoryRepo.getServiceGroupChoices();
  }

  public async getCategoryRegionChoices(): Promise<string[]> {
    return this.categoryRepo.getRegionChoices();
  }

  public async listProjects(): Promise<readonly ISupportProject[]> {
    return this.readCached("project:all", () => this.projectRepo.getAll());
  }

  public async listProjectsPage(request: IProjectListPageRequest): Promise<IProjectListPage> {
    return this.readCached(`project:page:${JSON.stringify(request)}`, () => this.projectRepo.getPage(request));
  }

  public async getProjectTotalCount(): Promise<number> {
    return this.readCached("project:total", () => this.projectRepo.getTotalCount());
  }

  public async findProjectByCode(code: string): Promise<ISupportProject | undefined> {
    return this.projectRepo.getByCode(code);
  }

  public async hasActiveProjectsForCustomer(customerId: number): Promise<boolean> {
    return this.projectRepo.hasActiveForCustomer(customerId);
  }

  public async hasOpenTickets(reference: Parameters<SupportCatalogTicketUsageRepository["hasOpenTickets"]>[0]): Promise<boolean> {
    return this.ticketUsageRepo.hasOpenTickets(reference);
  }

  public async linkDevicesToProject(projectId: number, serialNumbers: string[]): Promise<void> {
    if (!Number.isInteger(projectId) || projectId <= 0) {
      throw new Error("Dự án cần liên kết không hợp lệ.");
    }
    const normalizedSerials = Array.from(new Set(
      (serialNumbers || []).map((serialNumber) => serialNumber.trim().toLowerCase()).filter(Boolean),
    ));
    if (normalizedSerials.length === 0) return;

    const matchedDevices = await this.lookupRepo.findDeviceIdsBySerialNumbers(normalizedSerials);
    const matchedSerials = new Set(
      matchedDevices.map((device) => device.serialNumber.trim().toLowerCase()).filter(Boolean),
    );
    if (normalizedSerials.some((serialNumber) => !matchedSerials.has(serialNumber))) {
      throw new Error("Có Thiết bị không tồn tại hoặc không thể phân giải theo Số Serial.");
    }

    await this.addDeviceIdsToProject(projectId, matchedDevices.map((device) => device.id));
  }

  public async addDeviceIdsToProject(projectId: number, deviceIds: readonly number[]): Promise<ISupportProject> {
    if (!Number.isInteger(projectId) || projectId <= 0) {
      throw new Error("Dự án cần liên kết không hợp lệ.");
    }
    const normalizedDeviceIds = Array.from(new Set(
      (deviceIds || []).map(Number).filter((deviceId) => Number.isInteger(deviceId) && deviceId > 0),
    ));
    if (normalizedDeviceIds.length === 0) {
      throw new Error("Thiết bị cần liên kết không hợp lệ.");
    }

    for (let attempt = 0; attempt < 2; attempt++) {
      const project = await this.projectRepo.getById(projectId);
      if (!project) throw new Error("Dự án cần liên kết không tồn tại.");
      const currentDeviceIds = project.deviceIds || (project.deviceId ? [project.deviceId] : []);
      if (normalizedDeviceIds.every(deviceId => currentDeviceIds.indexOf(deviceId) >= 0)) return project;
      const mergedDeviceIds = Array.from(new Set([
        ...(project.deviceIds || (project.deviceId ? [project.deviceId] : [])),
        ...normalizedDeviceIds,
      ].filter((deviceId) => Number.isInteger(deviceId) && deviceId > 0)));

      try {
        const saved = await this.projectRepo.update(projectId, {
          ...project,
          deviceId: mergedDeviceIds[0],
          deviceIds: mergedDeviceIds,
        });
        this.lookupRepo.invalidateProjectDeviceContext(projectId);
        this.invalidateReadCache("project:", "asset:");
        return saved;
      } catch (error) {
        if (!(error instanceof SupportProjectConcurrencyError) || attempt === 1) throw error;
      }
    }
    throw new SupportProjectConcurrencyError();
  }

  public async saveProject(draft: ISupportProjectDraft, id?: number): Promise<ISupportProject> {
    let saved: ISupportProject;
    if (id !== undefined && id > 0) {
      saved = await this.projectRepo.update(id, draft);
    } else {
      saved = await this.projectRepo.create(draft);
    }
    this.lookupRepo.invalidateProjectDeviceContext(saved.id);
    this.invalidateReadCache("project:", "asset:");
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
    return this.readCached("asset:all", () => this.assetRepo.getAll());
  }

  public async listAssetsByProject(projectId: number): Promise<readonly IAsset[]> {
    return this.lookupRepo.getProjectAssets(projectId);
  }

  public async listAssetsPage(request: IAssetListPageRequest): Promise<IAssetListPage> {
    return this.readCached(`asset:page:${JSON.stringify(request)}`, () => this.assetRepo.getPage(request));
  }

  public async getAssetTotalCount(): Promise<number> {
    return this.readCached("asset:total", () => this.assetRepo.getTotalCount());
  }

  public async checkAssetCodeExists(assetCode: string, excludeId?: number): Promise<boolean> {
    return this.assetRepo.checkAssetCodeExists(assetCode, excludeId);
  }

  public async checkSerialExists(serialNumber: string, excludeId?: number): Promise<boolean> {
    return this.assetRepo.checkSerialExists(serialNumber, excludeId);
  }

  public listProjectPos(projectId: number) { return this.projectPoService.listForProject(projectId); }
  public listProjectSupportPeriods(projectId: number) { return this.projectPoService.listSupportPeriods(projectId); }
  public listDeviceSupportPeriods(deviceId: number) { return this.deviceSupportRepo.list(deviceId); }
  public async saveDeviceSupportPeriod(deviceId: number, draft: IDeviceSupportPeriodDraft, id?: number) {
    if (!await this.assetRepo.getById(deviceId)) throw new Error("Thiết bị không còn tồn tại.");
    await this.addDeviceIdsToProject(draft.projectId, [deviceId]);
    const saved = await this.deviceSupportRepo.save(deviceId, draft, id);
    this.invalidateDeviceData(draft.projectId);
    return saved;
  }
  public async saveProjectPo(projectId: number, draft: IProjectPoDraft, id?: number) {
    const saved = await this.projectPoService.save(projectId, draft, id);
    this.invalidateDeviceData(projectId);
    return saved;
  }
  public async assignProjectPoDevices(projectId: number, projectPoId: number, deviceIds: readonly number[]) {
    await this.projectPoService.assignDevices(projectId, projectPoId, deviceIds);
    this.invalidateDeviceData(projectId);
  }

  public async findAssetById(id: number): Promise<IAsset | undefined> {
    return this.assetRepo.getById(id);
  }

  public async findDuplicateSerials(serials: string[]): Promise<Set<string>> {
    return this.assetRepo.findDuplicateSerials(serials);
  }

  public async saveAsset(draft: IAssetDraft, id?: number): Promise<IAsset> {
    const saved = id !== undefined && id > 0
      ? await this.assetRepo.update(id, draft)
      : await this.assetRepo.create(draft);
    this.invalidateDeviceData();
    return saved;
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

  public async getProjectMetrics() {
    return this.readCached("project:metrics", () => this.projectRepo.getProjectMetrics());
  }

  public async getAssetMetrics() {
    return this.readCached("asset:metrics", () => this.assetRepo.getAssetMetrics());
  }

  public async getCategoryMetrics() {
    return this.readCached("category:metrics", () => this.categoryRepo.getCategoryMetrics());
  }

  private readCached<T>(key: string, load: () => Promise<T>): Promise<T> {
    const cached = this.readCache.get(key);
    if (cached && cached.expiresAt > Date.now()) return Promise.resolve(cached.value as T);

    const pending = this.inFlightReads.get(key) as Promise<T> | undefined;
    if (pending) return pending;

    const request = load();
    this.inFlightReads.set(key, request);
    request.then(
      (value) => {
        if (this.inFlightReads.get(key) !== request) return;
        this.inFlightReads.delete(key);
        const now = Date.now();
        this.readCache.forEach((entry, cachedKey) => {
          if (entry.expiresAt <= now) this.readCache.delete(cachedKey);
        });
        if (this.readCache.size >= SharePointSupportCatalogManagement.READ_CACHE_MAX_ENTRIES) {
          const oldestKey = this.readCache.keys().next().value as string | undefined;
          if (oldestKey) this.readCache.delete(oldestKey);
        }
        this.readCache.set(key, {
          expiresAt: now + SharePointSupportCatalogManagement.READ_CACHE_TTL_MS,
          value,
        });
      },
      () => { if (this.inFlightReads.get(key) === request) this.inFlightReads.delete(key); },
    );
    return request;
  }

  private invalidateReadCache(...prefixes: string[]): void {
    Array.from(this.readCache.keys()).forEach((key) => {
      if (prefixes.some((prefix) => key.startsWith(prefix))) this.readCache.delete(key);
    });
    Array.from(this.inFlightReads.keys()).forEach((key) => {
      if (prefixes.some((prefix) => key.startsWith(prefix))) this.inFlightReads.delete(key);
    });
  }
}


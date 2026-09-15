import type {
  IAsset,
  ISupportCatalogManagement,
  ISupportCategory,
  ISupportProject,
  IAssetDraft,
  ISupportCategoryDraft,
  ISupportProjectDraft,
} from "@features/supportCatalog";

import MockJsonStore, { type IKeyValueStore } from "./MockJsonStore";

interface ISerializedProject extends Omit<ISupportProject, "customerServiceStartAt" | "customerServiceEndAt" | "vendorServiceStartAt" | "vendorServiceEndAt"> {
  customerServiceStartAt: string;
  customerServiceEndAt: string;
  vendorServiceStartAt?: string;
  vendorServiceEndAt?: string;
}

interface ISerializedAsset extends Omit<IAsset, "warrantyEndAt"> {
  warrantyEndAt?: string;
}

interface IMockSupportCatalogState {
  nextProjectId: number;
  nextAssetId: number;
  nextCategoryId: number;
  projects: ISerializedProject[];
  assets: ISerializedAsset[];
  categories: ISupportCategory[];
}

export interface IMockSupportCatalogSeed {
  projects: readonly ISupportProject[];
  assets: readonly IAsset[];
  categories: readonly ISupportCategory[];
}

const STORAGE_KEY = "ctin-tss:mock-support-catalog:v1";
const nextIdAfter = (items: readonly { id: number }[]): number => items.reduce((highest, item) => Math.max(highest, item.id), 0) + 1;
const cloneDate = (value: Date | undefined): Date | undefined => value ? new Date(value.getTime()) : undefined;
const toSerializedProject = (project: ISupportProject): ISerializedProject => ({
  ...project,
  customerServiceStartAt: project.customerServiceStartAt.toISOString(),
  customerServiceEndAt: project.customerServiceEndAt.toISOString(),
  vendorServiceStartAt: project.vendorServiceStartAt?.toISOString(),
  vendorServiceEndAt: project.vendorServiceEndAt?.toISOString(),
});
const toProject = (project: ISerializedProject): ISupportProject => ({
  ...project,
  customerServiceStartAt: new Date(project.customerServiceStartAt),
  customerServiceEndAt: new Date(project.customerServiceEndAt),
  vendorServiceStartAt: project.vendorServiceStartAt ? new Date(project.vendorServiceStartAt) : undefined,
  vendorServiceEndAt: project.vendorServiceEndAt ? new Date(project.vendorServiceEndAt) : undefined,
});
const toSerializedAsset = (asset: IAsset): ISerializedAsset => ({ ...asset, warrantyEndAt: asset.warrantyEndAt?.toISOString() });
const toAsset = (asset: ISerializedAsset): IAsset => ({ ...asset, warrantyEndAt: asset.warrantyEndAt ? new Date(asset.warrantyEndAt) : undefined });

export default class MockSupportCatalog implements ISupportCatalogManagement {
  private readonly store: MockJsonStore<IMockSupportCatalogState>;
  private readonly listeners = new Set<() => void>();

  public constructor(storage: IKeyValueStore, seed: IMockSupportCatalogSeed) {
    this.store = new MockJsonStore(storage, STORAGE_KEY, () => ({
      nextProjectId: nextIdAfter(seed.projects),
      nextAssetId: nextIdAfter(seed.assets),
      nextCategoryId: nextIdAfter(seed.categories),
      projects: seed.projects.map(toSerializedProject),
      assets: seed.assets.map(toSerializedAsset),
      categories: seed.categories.map((category) => ({ ...category })),
    }));
  }

  public async listProjects(): Promise<readonly ISupportProject[]> {
    return this.read().projects.map(toProject);
  }

  public async getProjectTotalCount(): Promise<number> {
    return this.store.read().projects.length;
  }

  public async findProjectByCode(code: string): Promise<ISupportProject | undefined> {
    return this.read().projects.map(toProject).find(p => p.code === code);
  }

  public async saveProject(draft: ISupportProjectDraft, id?: number): Promise<ISupportProject> {
    const state = this.read();
    const project: ISupportProject = { ...draft, id: id === undefined ? state.nextProjectId++ : id };
    this.upsert(state.projects, toSerializedProject(project), id);
    this.write(state);
    return toProject(toSerializedProject(project));
  }

  public async addDeviceIdsToProject(projectId: number, deviceIds: readonly number[]): Promise<ISupportProject> {
    const state = this.read();
    const current = state.projects.find((project) => project.id === projectId);
    if (!current) throw new Error(`Catalog item #${projectId} was not found.`);
    const project = toProject(current);
    const mergedDeviceIds = Array.from(new Set([
      ...(project.deviceIds || (project.deviceId ? [project.deviceId] : [])),
      ...deviceIds,
    ].filter((deviceId) => Number.isInteger(deviceId) && deviceId > 0)));
    const updated: ISupportProject = {
      ...project,
      deviceId: mergedDeviceIds[0],
      deviceIds: mergedDeviceIds,
    };
    this.upsert(state.projects, toSerializedProject(updated), projectId);
    this.write(state);
    return updated;
  }

  public async getAssetTotalCount(): Promise<number> {
    return this.read().assets.length;
  }

  public async checkSerialExists(serialNumber: string): Promise<boolean> {
    const s = serialNumber.toLowerCase();
    return this.read().assets.some(a => a.serialNumber?.toLowerCase() === s);
  }

  public async findDuplicateSerials(serials: string[]): Promise<Set<string>> {
    const duplicates = new Set<string>();
    const lowerSerials = serials.map(s => s.toLowerCase());
    this.read().assets.forEach(a => {
      if (a.serialNumber && lowerSerials.includes(a.serialNumber.toLowerCase())) {
        duplicates.add(a.serialNumber.toLowerCase());
      }
    });
    return duplicates;
  }

  public async listAssets(): Promise<readonly IAsset[]> {
    return this.read().assets.map(toAsset);
  }

  public async saveAsset(draft: IAssetDraft, id?: number): Promise<IAsset> {
    const state = this.read();
    const asset: IAsset = { ...draft, id: id === undefined ? state.nextAssetId++ : id };
    this.upsert(state.assets, toSerializedAsset(asset), id);
    this.write(state);
    return toAsset(toSerializedAsset(asset));
  }

  public async listCategories(): Promise<readonly ISupportCategory[]> {
    return this.read().categories.map((category) => ({ ...category }));
  }

  public async getCategoryTotalCount(): Promise<number> {
    return this.store.read().categories.length;
  }

  public async findCategoryByCode(code: string): Promise<ISupportCategory | undefined> {
    return this.read().categories.map((category) => ({ ...category })).find(c => c.code === code);
  }

  public async saveCategory(draft: ISupportCategoryDraft, id?: number): Promise<ISupportCategory> {
    const state = this.read();
    const category: ISupportCategory = { ...draft, id: id === undefined ? state.nextCategoryId++ : id };
    this.upsert(state.categories, category, id);
    this.write(state);
    return { ...category };
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private read(): IMockSupportCatalogState { return this.store.read(); }
  private write(state: IMockSupportCatalogState): void {
    this.store.write(state);
    this.listeners.forEach((listener) => listener());
  }

  private upsert<T extends { id: number }>(items: T[], item: T, existingId: number | undefined): void {
    if (existingId === undefined) { items.push(item); return; }
    const index = items.findIndex((current) => current.id === existingId);
    if (index < 0) throw new Error(`Catalog item #${existingId} was not found.`);
    items[index] = item;
  }
}

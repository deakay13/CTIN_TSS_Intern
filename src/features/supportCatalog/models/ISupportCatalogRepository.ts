import type { IAsset } from "./IAsset";
import type { ISupportProject } from "./ISupportProject";

export interface ISupportCatalogRepository {
  getSupportProjectById(id: number): Promise<ISupportProject | undefined>;
  getAssetById(id: number): Promise<IAsset | undefined>;
}

import type { TicketSeverity } from "@features/supportCore";

import type { IAsset } from "./IAsset";
import type { ISlaPolicy } from "./ISlaPolicy";
import type { ISupportProject } from "./ISupportProject";

export interface ISupportCatalogRepository {
  getSupportProjectById(id: number): Promise<ISupportProject | undefined>;
  getAssetById(id: number): Promise<IAsset | undefined>;
  findActiveSlaPolicy(
    supportProjectId: number,
    severity: TicketSeverity,
    occurredAt: Date,
  ): Promise<ISlaPolicy | undefined>;
}

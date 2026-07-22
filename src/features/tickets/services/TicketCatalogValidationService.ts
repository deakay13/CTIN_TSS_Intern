import type {
  IAsset,
  ISupportCatalogManagement,
  ISupportCategory,
  ISupportProject,
} from "@features/supportCatalog";

export interface ITicketTriageCatalogContext {
  supportProjectId: number;
  categoryId: number;
  assetId?: number;
}

export interface IValidatedTicketTriageCatalogContext {
  project: ISupportProject;
  category: ISupportCategory;
  asset?: IAsset;
}

/**
 * Owns the master-data rules that protect ticket intake and triage commands
 * from stale or tampered UI selections.
 */
export default class TicketCatalogValidationService {
  public constructor(private readonly catalog: ISupportCatalogManagement) {}

  public async getActiveProject(
    supportProjectId: number,
    occurredAt: Date = new Date(),
  ): Promise<ISupportProject> {
    const project = (await this.catalog.listProjects()).find((item) => item.id === supportProjectId && item.isActive);
    if (!project) throw new Error("Selected support project is unavailable.");
    if (project.customerServiceStartAt > occurredAt || project.customerServiceEndAt < occurredAt) {
      throw new Error("Support project service is not active at the ticket time.");
    }
    return project;
  }

  public async validateTriageContext(
    context: ITicketTriageCatalogContext,
  ): Promise<IValidatedTicketTriageCatalogContext> {
    const [project, categories] = await Promise.all([
      this.getActiveProject(context.supportProjectId),
      this.catalog.listCategories(),
    ]);
    const category = categories.find((item) => item.id === context.categoryId && item.isActive);
    if (!category) throw new Error("Selected support category is unavailable.");

    const assets = context.assetId === undefined ? undefined : await this.catalog.listAssets();
    const asset = context.assetId === undefined ? undefined : assets?.find((item) => item.id === context.assetId);
    if (context.assetId !== undefined && (!asset || asset.status !== "Operating")) {
      throw new Error("Selected asset is unavailable.");
    }
    if (asset && asset.supportProjectId !== project.id) {
      throw new Error("Selected asset does not belong to the support project.");
    }
    return { project, category, asset };
  }
}

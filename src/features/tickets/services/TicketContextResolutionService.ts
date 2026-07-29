import type { TicketSeverity } from "@features/supportCore";
import type { ISlaPolicy } from "@features/supportSla";
import type {
  IAsset,
  ISupportCatalogRepository,
  ISupportProject,
} from "@features/supportCatalog";

export const SERVICE_WINDOW_STATUSES = [
  "Active",
  "NotStarted",
  "Expired",
  "NotConfigured",
] as const;
export type ServiceWindowStatus = (typeof SERVICE_WINDOW_STATUSES)[number];

export const TICKET_CONTEXT_ISSUES = [
  "SupportProjectNotFound",
  "SupportProjectInactive",
  "CustomerServiceNotStarted",
  "CustomerServiceExpired",
  "VendorServiceNotStarted",
  "VendorServiceExpired",
  "NoMatchingSlaPolicy",
  "AssetNotFound",
  "AssetProjectMismatch",
] as const;
export type TicketContextIssue = (typeof TICKET_CONTEXT_ISSUES)[number];

export interface IResolveTicketContextInput {
  supportProjectId: number;
  assetId?: number;
  severity: TicketSeverity;
  occurredAt: Date;
}

export interface IResolvedTicketContext {
  supportProject?: ISupportProject;
  asset?: IAsset;
  slaPolicy?: ISlaPolicy;
  customerServiceStatus: ServiceWindowStatus;
  vendorServiceStatus: ServiceWindowStatus;
  issues: readonly TicketContextIssue[];
  isValid: boolean;
}

export interface ITicketSlaPolicyResolver {
  findActiveByProjectAndSeverity(
    supportProjectId: number,
    severity: TicketSeverity,
    occurredAt: Date,
  ): Promise<ISlaPolicy | undefined>;
}

export default class TicketContextResolutionService {
  public constructor(
    private readonly repository: ISupportCatalogRepository,
    private readonly slaPolicies: ITicketSlaPolicyResolver,
  ) {}

  public async resolveTicketContext(
    input: IResolveTicketContextInput,
  ): Promise<IResolvedTicketContext> {
    const supportProject = await this.repository.getSupportProjectById(
      input.supportProjectId,
    );
    if (!supportProject) {
      return this.createMissingProjectContext();
    }

    const [asset, slaPolicy] = await Promise.all([
      this.getAsset(input.assetId),
      this.slaPolicies.findActiveByProjectAndSeverity(
        supportProject.id,
        input.severity,
        input.occurredAt,
      ),
    ]);
    const customerServiceStatus = this.getServiceWindowStatus(
      supportProject.customerServiceStartAt,
      supportProject.customerServiceEndAt,
      input.occurredAt,
    );
    const vendorServiceStatus = this.getServiceWindowStatus(
      supportProject.vendorServiceStartAt,
      supportProject.vendorServiceEndAt,
      input.occurredAt,
    );
    const issues = this.resolveIssues(
      supportProject,
      input.assetId,
      asset,
      slaPolicy,
      customerServiceStatus,
      vendorServiceStatus,
    );

    return {
      supportProject,
      asset,
      slaPolicy,
      customerServiceStatus,
      vendorServiceStatus,
      issues,
      isValid: issues.length === 0,
    };
  }

  private async getAsset(assetId: number | undefined): Promise<IAsset | undefined> {
    return assetId === undefined ? undefined : this.repository.getAssetById(assetId);
  }

  private getServiceWindowStatus(
    startAt: Date | undefined,
    endAt: Date | undefined,
    occurredAt: Date,
  ): ServiceWindowStatus {
    if (!startAt && !endAt) {
      return "NotConfigured";
    }
    if (startAt && occurredAt < startAt) {
      return "NotStarted";
    }
    if (endAt && occurredAt > endAt) {
      return "Expired";
    }

    return "Active";
  }

  private resolveIssues(
    supportProject: ISupportProject,
    requestedAssetId: number | undefined,
    asset: IAsset | undefined,
    slaPolicy: ISlaPolicy | undefined,
    customerServiceStatus: ServiceWindowStatus,
    vendorServiceStatus: ServiceWindowStatus,
  ): TicketContextIssue[] {
    const issues: TicketContextIssue[] = [];
    if (!supportProject.isActive) issues.push("SupportProjectInactive");
    this.addCustomerServiceIssue(issues, customerServiceStatus);
    this.addVendorServiceIssue(issues, vendorServiceStatus);
    if (!slaPolicy) issues.push("NoMatchingSlaPolicy");
    if (requestedAssetId !== undefined && !asset) {
      issues.push("AssetNotFound");
    }
    if (asset && asset.supportProjectId !== supportProject.id) {
      issues.push("AssetProjectMismatch");
    }

    return issues;
  }

  private addCustomerServiceIssue(
    issues: TicketContextIssue[],
    status: ServiceWindowStatus,
  ): void {
    if (status === "NotStarted") issues.push("CustomerServiceNotStarted");
    if (status === "Expired") issues.push("CustomerServiceExpired");
  }

  private addVendorServiceIssue(
    issues: TicketContextIssue[],
    status: ServiceWindowStatus,
  ): void {
    if (status === "NotStarted") issues.push("VendorServiceNotStarted");
    if (status === "Expired") issues.push("VendorServiceExpired");
  }

  private createMissingProjectContext(): IResolvedTicketContext {
    return {
      customerServiceStatus: "NotConfigured",
      vendorServiceStatus: "NotConfigured",
      issues: ["SupportProjectNotFound"],
      isValid: false,
    };
  }
}

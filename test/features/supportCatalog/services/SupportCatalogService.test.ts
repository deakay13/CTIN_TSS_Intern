import {
  type IAsset,
  type ISlaPolicy,
  type ISupportCatalogRepository,
  type ISupportProject,
  SupportCatalogService,
} from "@features/supportCatalog";

const occurredAt = new Date("2026-07-22T08:00:00.000Z");

const createProject = (overrides: Partial<ISupportProject> = {}): ISupportProject => ({
  id: 12,
  code: "HTKT-NORTH-001",
  customerName: "Customer A",
  owningRegion: "North",
  customerServiceStartAt: new Date("2026-01-01T00:00:00.000Z"),
  customerServiceEndAt: new Date("2026-12-31T23:59:59.000Z"),
  isActive: true,
  ...overrides,
});

const createPolicy = (overrides: Partial<ISlaPolicy> = {}): ISlaPolicy => ({
  id: 3,
  code: "HTKT-NORTH-MAJOR-V1",
  supportProjectId: 12,
  severity: "Major",
  calendarType: "AlwaysOn",
  responseMinutes: 30,
  warningPercent: 50,
  riskPercent: 80,
  version: 1,
  isActive: true,
  ...overrides,
});

const createAsset = (overrides: Partial<IAsset> = {}): IAsset => ({
  id: 21,
  assetCode: "ASSET-001",
  supportProjectId: 12,
  serialNumber: "SERIAL-001",
  status: "Operating",
  ...overrides,
});

class FakeSupportCatalogRepository implements ISupportCatalogRepository {
  public constructor(
    private readonly project: ISupportProject | undefined = createProject(),
    private readonly policy: ISlaPolicy | undefined = createPolicy(),
    private readonly asset?: IAsset,
  ) {}

  public async getSupportProjectById(): Promise<ISupportProject | undefined> {
    return this.project;
  }

  public async getAssetById(): Promise<IAsset | undefined> {
    return this.asset;
  }

  public async findActiveSlaPolicy(): Promise<ISlaPolicy | undefined> {
    return this.policy;
  }
}

describe("SupportCatalogService", () => {
  it("resolves the exact active SLA policy for an eligible project", async () => {
    const service = new SupportCatalogService(new FakeSupportCatalogRepository());

    const context = await service.resolveTicketContext({
      supportProjectId: 12,
      severity: "Major",
      occurredAt,
    });

    expect(context.isValid).toBe(true);
    expect(context.slaPolicy?.code).toBe("HTKT-NORTH-MAJOR-V1");
    expect(context.issues).toEqual([]);
  });

  it("flags an expired customer service obligation", async () => {
    const service = new SupportCatalogService(
      new FakeSupportCatalogRepository(
        createProject({
          customerServiceEndAt: new Date("2026-07-21T23:59:59.000Z"),
        }),
      ),
    );

    const context = await service.resolveTicketContext({
      supportProjectId: 12,
      severity: "Major",
      occurredAt,
    });

    expect(context.customerServiceStatus).toBe("Expired");
    expect(context.issues).toContain("CustomerServiceExpired");
  });

  it("flags an expired vendor entitlement independently of customer service", async () => {
    const service = new SupportCatalogService(
      new FakeSupportCatalogRepository(
        createProject({
          vendorServiceStartAt: new Date("2026-01-01T00:00:00.000Z"),
          vendorServiceEndAt: new Date("2026-07-21T23:59:59.000Z"),
        }),
      ),
    );

    const context = await service.resolveTicketContext({
      supportProjectId: 12,
      severity: "Major",
      occurredAt,
    });

    expect(context.vendorServiceStatus).toBe("Expired");
    expect(context.issues).toContain("VendorServiceExpired");
  });

  it("does not substitute a different policy when no exact policy exists", async () => {
    const repository = new FakeSupportCatalogRepository();
    jest.spyOn(repository, "findActiveSlaPolicy").mockResolvedValue(undefined);
    const service = new SupportCatalogService(repository);

    const context = await service.resolveTicketContext({
      supportProjectId: 12,
      severity: "Major",
      occurredAt,
    });

    expect(context.slaPolicy).toBeUndefined();
    expect(context.issues).toContain("NoMatchingSlaPolicy");
  });

  it("rejects an asset that belongs to another support project", async () => {
    const service = new SupportCatalogService(
      new FakeSupportCatalogRepository(
        createProject(),
        createPolicy(),
        createAsset({ supportProjectId: 99 }),
      ),
    );

    const context = await service.resolveTicketContext({
      supportProjectId: 12,
      assetId: 21,
      severity: "Major",
      occurredAt,
    });

    expect(context.issues).toContain("AssetProjectMismatch");
    expect(context.isValid).toBe(false);
  });

  it("flags a requested asset that does not exist", async () => {
    const service = new SupportCatalogService(new FakeSupportCatalogRepository());

    const context = await service.resolveTicketContext({
      supportProjectId: 12,
      assetId: 21,
      severity: "Major",
      occurredAt,
    });

    expect(context.issues).toContain("AssetNotFound");
  });
});

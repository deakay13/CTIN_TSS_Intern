import {
  type IStaffProfile,
  type ISupportAccessRepository,
  SupportAccessService,
} from "@features/supportAccess";

const createProfile = (overrides: Partial<IStaffProfile> = {}): IStaffProfile => ({
  id: 1,
  email: "engineer@ctin.vn",
  displayName: "Support Engineer",
  isActive: true,
  roles: ["L1"],
  homeRegion: "North",
  permittedRegions: ["North"],
  permittedSupportProjectIds: [],
  skillIds: [],
  ...overrides,
});

class FakeSupportAccessRepository implements ISupportAccessRepository {
  public constructor(
    private readonly profile?: IStaffProfile,
    private readonly failure?: Error,
  ) {}

  public async findByEmail(email: string): Promise<IStaffProfile | undefined> {
    if (this.failure) {
      throw this.failure;
    }

    return this.profile && this.profile.email === email ? this.profile : undefined;
  }
}

describe("SupportAccessService", () => {
  it("denies every action for an inactive staff profile", async () => {
    const service = new SupportAccessService(
      new FakeSupportAccessRepository(createProfile({ isActive: false })),
    );

    const access = await service.getAccess("engineer@ctin.vn");

    expect(access.isActive).toBe(false);
    expect(service.canAccessRegion(access, "North")).toBe(false);
    expect(service.canPerform(access, "ViewTicket")).toBe(false);
  });

  it("limits an L1 engineer to their assigned region and operational actions", async () => {
    const service = new SupportAccessService(
      new FakeSupportAccessRepository(createProfile()),
    );

    const access = await service.getAccess("engineer@ctin.vn");

    expect(service.canAccessRegion(access, "North")).toBe(true);
    expect(service.canAccessRegion(access, "Central")).toBe(false);
    expect(service.canPerform(access, "CreateTicket")).toBe(true);
    expect(service.canPerform(access, "AssignTicket")).toBe(false);
  });

  it("allows a regional lead to operate in every explicitly assigned region", async () => {
    const service = new SupportAccessService(
      new FakeSupportAccessRepository(
        createProfile({
          roles: ["RegionalLead"],
          permittedRegions: ["North", "Central"],
        }),
      ),
    );

    const access = await service.getAccess("engineer@ctin.vn");

    expect(service.canAccessRegion(access, "Central")).toBe(true);
    expect(service.canPerform(access, "AssignTicket")).toBe(true);
  });

  it("allows an operations manager across all configured regions", async () => {
    const service = new SupportAccessService(
      new FakeSupportAccessRepository(
        createProfile({
          roles: ["OperationsManager"],
          permittedRegions: ["North", "Central", "South"],
        }),
      ),
    );

    const access = await service.getAccess("engineer@ctin.vn");

    expect(service.canAccessRegion(access, "South")).toBe(true);
    expect(service.canPerform(access, "ManageCatalog")).toBe(true);
  });

  it("does not grant write actions to an executive reader", async () => {
    const service = new SupportAccessService(
      new FakeSupportAccessRepository(
        createProfile({ roles: ["ExecutiveReader"] }),
      ),
    );

    const access = await service.getAccess("engineer@ctin.vn");

    expect(service.canPerform(access, "ViewTicket")).toBe(true);
    expect(service.canPerform(access, "AssignTicket")).toBe(false);
  });

  it("fails closed when the access profile cannot be read", async () => {
    const service = new SupportAccessService(
      new FakeSupportAccessRepository(undefined, new Error("SharePoint unavailable")),
    );

    const access = await service.getAccess("engineer@ctin.vn");

    expect(access.isActive).toBe(false);
    expect(access.roles).toEqual([]);
    expect(service.canPerform(access, "ViewTicket")).toBe(false);
  });
});

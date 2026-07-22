import type { ISupportAccess } from "@features/supportAccess";
import type { ISlaPolicy } from "@features/supportCatalog";
import {
  SlaPolicyService,
  type INewSlaPolicyVersion,
  type IPublishSlaPolicyInput,
  type ISlaPolicyCatalog,
} from "@features/supportSla";

const catalogManager: ISupportAccess = {
  email: "manager@example.test",
  displayName: "Operations manager",
  isActive: true,
  roles: ["OperationsManager"],
  permittedRegions: ["North", "Central", "South"],
  permittedSupportProjectIds: [],
  skillIds: [],
};

const reader: ISupportAccess = {
  ...catalogManager,
  email: "reader@example.test",
  displayName: "Executive reader",
  roles: ["ExecutiveReader"],
};

const activePolicy: ISlaPolicy = {
  id: 501,
  code: "NORTH-HIGH",
  supportProjectId: 101,
  severity: "High",
  calendarType: "AlwaysOn",
  responseMinutes: 30,
  resolutionMinutes: 240,
  warningPercent: 60,
  riskPercent: 80,
  version: 1,
  isActive: true,
};

const validInput: IPublishSlaPolicyInput = {
  code: "NORTH-HIGH",
  supportProjectId: 101,
  severity: "High",
  calendarType: "AlwaysOn",
  responseMinutes: 20,
  resolutionMinutes: 180,
  warningPercent: 50,
  riskPercent: 80,
};

class FakeSlaPolicyCatalog implements ISlaPolicyCatalog {
  public published?: INewSlaPolicyVersion;
  public replacedPolicyId?: number;
  public retiredPolicyId?: number;

  public constructor(private readonly active: ISlaPolicy | null = activePolicy) {}

  public async getAll(): Promise<readonly ISlaPolicy[]> {
    return this.active ? [{ ...this.active }] : [];
  }

  public async getById(id: number): Promise<ISlaPolicy | undefined> {
    return this.active?.id === id ? { ...this.active } : undefined;
  }

  public async findActiveByProjectAndSeverity(): Promise<ISlaPolicy | undefined> {
    return this.active ? { ...this.active } : undefined;
  }

  public async publish(
    policy: INewSlaPolicyVersion,
    replacedPolicyId?: number,
  ): Promise<ISlaPolicy> {
    this.published = { ...policy };
    this.replacedPolicyId = replacedPolicyId;
    return { ...policy, id: 502 };
  }

  public async retire(id: number): Promise<ISlaPolicy> {
    this.retiredPolicyId = id;
    return { ...activePolicy, id, isActive: false };
  }
}

describe("SlaPolicyService", () => {
  it("publishes the next immutable version and replaces the active predecessor", async () => {
    const catalog = new FakeSlaPolicyCatalog();
    const service = new SlaPolicyService(catalog);

    await expect(service.publishNextVersion(catalogManager, validInput)).resolves.toMatchObject({
      code: "NORTH-HIGH",
      version: 2,
      isActive: true,
    });

    expect(catalog.published).toMatchObject({ version: 2, isActive: true });
    expect(catalog.replacedPolicyId).toBe(activePolicy.id);
    expect(activePolicy).toMatchObject({ version: 1, isActive: true });
  });

  it("starts at version one when no active policy exists", async () => {
    const service = new SlaPolicyService(new FakeSlaPolicyCatalog(null));

    await expect(service.publishNextVersion(catalogManager, validInput)).resolves.toMatchObject({
      version: 1,
      isActive: true,
    });
  });

  it("rejects invalid threshold ordering before publication", async () => {
    const catalog = new FakeSlaPolicyCatalog();
    const service = new SlaPolicyService(catalog);

    await expect(
      service.publishNextVersion(catalogManager, {
        ...validInput,
        warningPercent: 85,
        riskPercent: 80,
      }),
    ).rejects.toThrow("threshold");
    expect(catalog.published).toBeUndefined();
  });

  it("rejects non-positive SLA targets", async () => {
    const service = new SlaPolicyService(new FakeSlaPolicyCatalog());

    await expect(
      service.publishNextVersion(catalogManager, {
        ...validInput,
        resolutionMinutes: 0,
      }),
    ).rejects.toThrow("greater than zero");
  });

  it("requires a business calendar for a business-hours policy", async () => {
    const service = new SlaPolicyService(new FakeSlaPolicyCatalog());

    await expect(
      service.publishNextVersion(catalogManager, {
        ...validInput,
        calendarType: "BusinessHours",
      }),
    ).rejects.toThrow("business calendar");
  });

  it("rejects an invalid business calendar identifier", async () => {
    const service = new SlaPolicyService(new FakeSlaPolicyCatalog());

    await expect(
      service.publishNextVersion(catalogManager, {
        ...validInput,
        calendarType: "BusinessHours",
        businessCalendarId: -1,
      }),
    ).rejects.toThrow("business calendar");
  });

  it("denies publication and retirement without catalog permission", async () => {
    const catalog = new FakeSlaPolicyCatalog();
    const service = new SlaPolicyService(catalog);

    await expect(service.publishNextVersion(reader, validInput)).rejects.toThrow("not permitted");
    await expect(service.retire(reader, activePolicy.id)).rejects.toThrow("not permitted");
    expect(catalog.published).toBeUndefined();
    expect(catalog.retiredPolicyId).toBeUndefined();
  });

  it("retires a policy through the catalog", async () => {
    const catalog = new FakeSlaPolicyCatalog();
    const service = new SlaPolicyService(catalog);

    await expect(service.retire(catalogManager, activePolicy.id)).resolves.toMatchObject({
      id: activePolicy.id,
      isActive: false,
    });
    expect(catalog.retiredPolicyId).toBe(activePolicy.id);
  });
});

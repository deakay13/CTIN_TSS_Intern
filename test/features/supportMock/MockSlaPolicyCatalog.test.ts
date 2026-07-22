import type { ISlaPolicy } from "@features/supportCatalog";
import { MockSlaPolicyCatalog } from "@features/supportMock";

const seedPolicy: ISlaPolicy = {
  id: 501,
  code: "SLA-N-HIGH",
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

describe("MockSlaPolicyCatalog", () => {
  it("notifies runtime consumers when a policy version is published", async () => {
    const catalog = new MockSlaPolicyCatalog(new Map<string, string>(), [seedPolicy]);
    const listener = jest.fn();
    catalog.subscribe(listener);
    const { id: _id, ...newVersion } = seedPolicy;

    await catalog.publish({ ...newVersion, code: "SLA-N-HIGH-V2", version: 2 }, seedPolicy.id);

    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("publishes a persistent new version while retiring the active predecessor", async () => {
    const storage = new Map<string, string>();
    const firstCatalog = new MockSlaPolicyCatalog(storage, [seedPolicy]);

    const { id: _seedId, ...newVersion } = seedPolicy;
    const published = await firstCatalog.publish({
      ...newVersion,
      version: 2,
      code: "SLA-N-HIGH-V2",
      responseMinutes: 20,
      isActive: true,
    }, seedPolicy.id);

    const secondCatalog = new MockSlaPolicyCatalog(storage, [seedPolicy]);
    const retired = await secondCatalog.getById(seedPolicy.id);
    const reloaded = await secondCatalog.getById(published.id);

    expect(retired).toMatchObject({ id: seedPolicy.id, isActive: false });
    expect(reloaded).toMatchObject({ code: "SLA-N-HIGH-V2", version: 2, isActive: true });
  });

  it("returns cloned policies so a caller cannot mutate persistent state", async () => {
    const catalog = new MockSlaPolicyCatalog(new Map<string, string>(), [seedPolicy]);
    const policy = await catalog.getById(seedPolicy.id);
    if (!policy) throw new Error("Expected seeded policy.");
    policy.code = "MUTATED";

    await expect(catalog.getById(seedPolicy.id)).resolves.toMatchObject({ code: "SLA-N-HIGH" });
  });
});

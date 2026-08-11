import SlaResolverService from "@features/supportSla/services/SlaResolverService";
import type { ISlaPolicyAdministrationRecord } from "@features/supportSla/models/ISlaPolicyAdministration";

const resolver = new SlaResolverService();
const policy = (id: number, priority: number, isDefault = false): ISlaPolicyAdministrationRecord => ({ id, code: `SLA-${id}`, name: "SLA", severity: "High", calendarType: "AlwaysOn", responseMinutes: 60, effectiveFrom: "2026-01-01T00:00:00.000Z", priority, isDefault, revisionLabel: "1.0", version: 1, status: "Published" });

describe("SlaResolverService", () => {
  it("chooses the lowest mapping priority", () => {
    const result = resolver.resolve(1, "High", new Date("2026-07-30"), [policy(1, 20), policy(2, 10)], [{ id: 1, projectId: 1, severity: "High", slaDefinitionId: 1, priority: 20, effectiveFrom: "2026-01-01", isDefault: false }, { id: 2, projectId: 1, severity: "High", slaDefinitionId: 2, priority: 10, effectiveFrom: "2026-01-01", isDefault: false }]);
    expect(result.policy?.id).toBe(2);
  });

  it("uses the default policy and otherwise returns NotConfigured", () => {
    expect(resolver.resolve(1, "High", new Date("2026-07-30"), [policy(1, 10, true)], []).kind).toBe("Resolved");
    expect(resolver.resolve(1, "High", new Date("2026-07-30"), [], []).kind).toBe("NotConfigured");
  });

  it("excludes a policy at its exact EffectiveTo boundary", () => {
    const ended = policy(1, 10, true);
    ended.effectiveTo = "2026-08-01T08:00:00.000Z";

    expect(resolver.resolve(
      1,
      "High",
      new Date("2026-08-01T08:00:00.000Z"),
      [ended],
      [],
    ).kind).toBe("NotConfigured");
  });
});

import SlaResolverService from "@features/supportSla/services/SlaResolverService";
import type { ISlaPolicyAdministrationRecord } from "@features/supportSla/models/ISlaPolicyAdministration";

const resolver = new SlaResolverService();
const policy = (id: number): ISlaPolicyAdministrationRecord => ({ id, code: `SLA-${id}`, name: "SLA", severity: "High", calendarType: "AlwaysOn", responseMinutes: 60, effectiveFrom: "2026-01-01T00:00:00.000Z", priority: 100, isDefault: false, revisionLabel: "1.0", version: 1, status: "Published" });
const mapping = (id: number, slaDefinitionId: number) => ({ id, projectId: 1, severity: "High" as const, slaDefinitionId, effectiveFrom: "2026-01-01" });

describe("SlaResolverService", () => {
  it("rejects overlapping mappings for the same project and severity", () => {
    expect(() => resolver.resolve(1, "High", new Date("2026-07-30"), [policy(1), policy(2)], [mapping(1, 1), mapping(2, 2)]))
      .toThrow("Multiple effective SLA mappings");
  });

  it("resolves only through an effective project and severity mapping", () => {
    expect(resolver.resolve(1, "High", new Date("2026-07-30"), [policy(1)], [mapping(1, 1)]).kind).toBe("Resolved");
    expect(resolver.resolve(1, "High", new Date("2026-07-30"), [policy(1)], []).kind).toBe("NotConfigured");
  });

  it("excludes a policy at its exact EffectiveTo boundary", () => {
    const ended = policy(1);
    ended.effectiveTo = "2026-08-01T08:00:00.000Z";

    expect(resolver.resolve(
      1,
      "High",
      new Date("2026-08-01T08:00:00.000Z"),
      [ended],
      [mapping(1, 1)],
    ).kind).toBe("NotConfigured");
  });
});
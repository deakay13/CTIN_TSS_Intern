import SlaResolverService from "@features/supportSla/services/SlaResolverService";
import type { ISlaPolicyAdministrationRecord } from "@features/supportSla/models/ISlaPolicyAdministration";

const resolver = new SlaResolverService();
const policy = (id: number): ISlaPolicyAdministrationRecord => ({ id, code: `SLA-${id}`, name: "SLA", calendarType: "AlwaysOn", responseMinutes: 60, effectiveFrom: "2026-01-01T00:00:00.000Z", revisionLabel: "1.0", version: 1, status: "Published" });
const mapping = (id: number, slaDefinitionId: number, priority = 10) => ({ id, projectId: 1, severity: "High" as const, slaDefinitionId, priority, effectiveFrom: "2026-01-01" });

describe("SlaResolverService", () => {
  it("rejects overlapping mappings with the same highest Priority", () => {
    expect(() => resolver.resolve(1, "High", new Date("2026-07-30"), [policy(1), policy(2)], [mapping(1, 1), mapping(2, 2)]))
      .toThrow("same highest Priority");
  });

  it("selects the SLA Definition with the lowest Priority", () => {
    const result = resolver.resolve(
      1,
      "High",
      new Date("2026-07-30"),
      [policy(1), policy(2)],
      [mapping(1, 1, 20), mapping(2, 2, 10)],
    );

    expect(result).toEqual(expect.objectContaining({
      kind: "Resolved",
      policy: expect.objectContaining({ id: 2 }),
    }));
  });

  it("rejects overlapping mappings with the same Definition Priority before save", () => {
    expect(() => resolver.validateMappingPriorities(
      [policy(1), policy(2)],
      [mapping(1, 1), mapping(2, 2)],
    )).toThrow("same Project, Severity and Priority");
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

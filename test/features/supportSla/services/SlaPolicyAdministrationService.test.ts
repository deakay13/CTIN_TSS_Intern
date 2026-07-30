import SlaPolicyAdministrationService from "@features/supportSla/services/SlaPolicyAdministrationService";
import type { ISlaPolicyAdministrationRecord, ISlaPolicyDraftInput } from "@features/supportSla/models/ISlaPolicyAdministration";

const service = new SlaPolicyAdministrationService();
const draft: ISlaPolicyDraftInput = {
  code: "SLA-CRIT", name: "Critical", severity: "Critical", calendarType: "AlwaysOn", responseMinutes: 30,
  resolutionMinutes: 480, effectiveFrom: "2026-07-30", priority: 10, isDefault: false,
};

describe("SlaPolicyAdministrationService", () => {
  it("creates the next immutable published version", () => {
    const current: ISlaPolicyAdministrationRecord = { ...draft, id: 1, version: 2, status: "Archived" };
    expect(service.publish(draft, [current])).toMatchObject({ code: "SLA-CRIT", version: 3, status: "Published" });
  });

  it("rejects an overlapping published version with the same priority", () => {
    const current: ISlaPolicyAdministrationRecord = { ...draft, id: 1, version: 1, status: "Published" };
    expect(() => service.publish(draft, [current])).toThrow("overlaps");
  });

  it("requires one valid warning threshold and recipients", () => {
    expect(() => service.validateWarning({ slaDefinitionId: 1, milestone: "Response", action: "Warn", recipients: [], isActive: true })).toThrow("exactly one");
    expect(() => service.validateWarning({ slaDefinitionId: 1, milestone: "Response", thresholdPercent: 50, action: "Warn", recipients: ["Team Lead"], isActive: true })).not.toThrow();
  });
});

import SlaPolicyAdministrationService from "@features/supportSla/services/SlaPolicyAdministrationService";
import type { ISlaPolicyAdministrationRecord, ISlaPolicyDraftInput } from "@features/supportSla/models/ISlaPolicyAdministration";
import type { ISlaPolicyAdministrationRepository } from "@features/supportSla/integration/SharePointSlaAdministrationDataSource";

const service = new SlaPolicyAdministrationService();
const draft: ISlaPolicyDraftInput = {
  code: "SLA-CRIT", name: "Critical", severity: "Critical", calendarType: "AlwaysOn", responseMinutes: 30,
  resolutionMinutes: 480, effectiveFrom: "2026-07-30", priority: 10, isDefault: false,
};

const createRepository = (
  seed: readonly ISlaPolicyAdministrationRecord[] = [],
): ISlaPolicyAdministrationRepository => {
  const records = seed.map((item) => ({ ...item }));
  return {
    getAll: async () => records.map((item) => ({ ...item })),
    getById: async (id) => {
      const found = records.find((item) => item.id === id);
      return found ? { ...found } : undefined;
    },
    getVersionsByCode: async (code) => records
      .filter((item) => item.code.trim().toUpperCase() === code)
      .map((item) => ({ ...item })),
    getLatestVersionByCode: async (code) => {
      const latest = records
        .filter((item) => item.code.trim().toUpperCase() === code)
        .sort((left, right) => right.version - left.version)[0];
      return latest ? { ...latest } : undefined;
    },
    existsByCode: async (code) => records.some((item) =>
      item.code.trim().toUpperCase() === code),
    existsByVersionKey: async (key) => records.some((item) =>
      `${item.code.trim().toUpperCase()}-${item.version}` === key),
    publish: async (policy) => {
      const saved = { ...policy, id: records.length + 10 };
      records.push(saved);
      return { ...saved };
    },
    updateDraft: async (policy) => {
      const index = records.findIndex((item) => item.id === policy.id);
      if (index < 0) throw new Error("not found");
      records[index] = { ...policy };
      return { ...records[index] };
    },
    archive: async () => undefined,
  };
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

  it("creates a normalized new code at version 1", async () => {
    const result = await service.execute({
      intent: "CreateNewCode",
      draft: { ...draft, code: "  sla-new_1 " },
    }, createRepository());

    expect(result).toMatchObject({
      code: "SLA-NEW_1",
      version: 1,
      status: "Published",
    });
  });

  it("rejects CreateNewCode when the normalized code already exists", async () => {
    const current: ISlaPolicyAdministrationRecord = {
      ...draft,
      id: 1,
      code: "SLA-CRIT",
      version: 4,
      status: "Archived",
    };

    await expect(service.execute({
      intent: "CreateNewCode",
      draft: { ...draft, code: " sla-crit " },
    }, createRepository([current]))).rejects.toThrow(
      "Hãy dùng chức năng Tạo version mới",
    );
  });

  it("uses source code and max version including archived records", async () => {
    const source: ISlaPolicyAdministrationRecord = {
      ...draft,
      id: 1,
      version: 2,
      effectiveTo: "2026-07-31",
      status: "Published",
    };
    const archived: ISlaPolicyAdministrationRecord = {
      ...source,
      id: 2,
      version: 5,
      status: "Archived",
    };

    const result = await service.execute({
      intent: "CreateNewVersion",
      sourcePolicyId: 1,
      draft: {
        ...draft,
        code: "IGNORED-CODE",
        effectiveFrom: "2026-08-01",
      },
    }, createRepository([source, archived]));

    expect(result).toMatchObject({
      code: "SLA-CRIT",
      version: 6,
      status: "Published",
    });
  });

  it("requires a valid Published source for CreateNewVersion", async () => {
    await expect(service.execute({
      intent: "CreateNewVersion",
      sourcePolicyId: 404,
      draft,
    }, createRepository())).rejects.toThrow("SLA nguồn không còn hợp lệ");
  });

  it("requires one valid warning threshold and recipients", () => {
    expect(() => service.validateWarning({ slaDefinitionId: 1, milestone: "Response", action: "Warn", recipients: [], isActive: true })).toThrow("exactly one");
    expect(() => service.validateWarning({ slaDefinitionId: 1, milestone: "Response", thresholdPercent: 50, action: "Warn", recipients: ["Team Lead"], isActive: true })).not.toThrow();
  });
});

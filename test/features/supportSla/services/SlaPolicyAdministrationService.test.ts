import type { ISlaPolicyAdministrationRepository } from "@features/supportSla/integration/SharePointSlaAdministrationDataSource";
import type {
  ISlaPolicyAdministrationRecord,
  ISlaPolicyDraftInput,
} from "@features/supportSla/models/ISlaPolicyAdministration";
import SlaPolicyAdministrationService from "@features/supportSla/services/SlaPolicyAdministrationService";

const service = new SlaPolicyAdministrationService();
const draft: ISlaPolicyDraftInput = {
  code: "SLA-CRIT",
  name: "Critical",
  calendarType: "AlwaysOn",
  responseMinutes: 30,
  resolutionMinutes: 480,
  effectiveFrom: "2026-07-30T00:00:00.000Z",
};

const record = (
  overrides: Partial<ISlaPolicyAdministrationRecord> = {},
): ISlaPolicyAdministrationRecord => ({
  ...draft,
  id: 1,
  revisionLabel: "1.0",
  version: 1,
  etag: '"1.0"',
  status: "Published",
  ...overrides,
});

const nextRevision = (current: string): string =>
  `${Number.parseInt(current.split(".")[0], 10) + 1}.0`;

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
    existsByCode: async (code) => records.some((item) =>
      item.code.trim().toUpperCase() === code),
    publish: async (policy) => {
      const saved: ISlaPolicyAdministrationRecord = {
        ...policy,
        id: records.length + 10,
        revisionLabel: "1.0",
        version: 1,
        etag: '"1.0"',
      };
      records.push(saved);
      return { ...saved };
    },
    updateDraft: async (policy) => {
      const index = records.findIndex((item) => item.id === policy.id);
      if (index < 0) throw new Error("not found");
      const revisionLabel = nextRevision(records[index].revisionLabel);
      records[index] = {
        ...policy,
        revisionLabel,
        version: Number.parseInt(revisionLabel, 10),
        etag: `"${revisionLabel}"`,
      };
      return { ...records[index] };
    },
    archive: async () => undefined,
  };
};

describe("SlaPolicyAdministrationService", () => {
  it("creates a normalized stable item at SharePoint revision 1.0", async () => {
    const result = await service.execute({
      intent: "CreateNewCode",
      draft: { ...draft, code: "  sla-new_1 " },
    }, createRepository());

    expect(result).toMatchObject({
      code: "SLA-NEW_1",
      revisionLabel: "1.0",
      version: 1,
      status: "Published",
    });
  });

  it("rejects CreateNewCode when the normalized code already exists", async () => {
    await expect(service.execute({
      intent: "CreateNewCode",
      draft: { ...draft, code: " sla-crit " },
    }, createRepository([record({ status: "Archived" })]))).rejects.toThrow(
      "cập nhật item SLA hiện tại",
    );
  });

  it("updates the same item and lets SharePoint own the next revision", async () => {
    const source = record({ revisionLabel: "4.0", version: 4 });

    const result = await service.execute({
      intent: "CreateNewVersion",
      sourcePolicyId: source.id,
      draft: {
        ...draft,
        code: "IGNORED-CODE",
        responseMinutes: 20,
        effectiveFrom: "2026-08-01T00:00:00.000Z",
      },
    }, createRepository([source]));

    expect(result).toMatchObject({
      id: source.id,
      code: "SLA-CRIT",
      responseMinutes: 20,
      revisionLabel: "5.0",
      version: 5,
    });
  });

  it("does not derive a revision from archived legacy rows", async () => {
    const source = record();
    const archived = record({
      id: 2,
      revisionLabel: "99.0",
      version: 99,
      status: "Archived",
    });

    const result = await service.execute({
      intent: "CreateNewVersion",
      sourcePolicyId: source.id,
      draft: { ...draft, effectiveFrom: "2026-08-01T00:00:00.000Z" },
    }, createRepository([source, archived]));

    expect(result).toMatchObject({ id: source.id, revisionLabel: "2.0" });
  });

  it("rejects an overlapping Published legacy period with the same priority", async () => {
    const source = record();
    const conflict = record({
      id: 2,
      effectiveFrom: "2026-08-15T00:00:00.000Z",
    });

    await expect(service.execute({
      intent: "CreateNewVersion",
      sourcePolicyId: source.id,
      draft: { ...draft, effectiveFrom: "2026-08-01T00:00:00.000Z" },
    }, createRepository([source, conflict]))).rejects.toThrow("overlaps");
  });

  it("allows adjacent half-open effective periods", async () => {
    const source = record();
    const previous = record({
      id: 2,
      effectiveFrom: "2026-07-01T00:00:00.000Z",
      effectiveTo: "2026-08-01T00:00:00.000Z",
    });

    await expect(service.execute({
      intent: "CreateNewVersion",
      sourcePolicyId: source.id,
      draft: { ...draft, effectiveFrom: "2026-08-01T00:00:00.000Z" },
    }, createRepository([source, previous]))).resolves.toMatchObject({
      id: source.id,
      revisionLabel: "2.0",
    });
  });

  it("requires a valid non-Archived source for CreateNewVersion", async () => {
    await expect(service.execute({
      intent: "CreateNewVersion",
      sourcePolicyId: 404,
      draft,
    }, createRepository())).rejects.toThrow("SLA nguồn không còn hợp lệ");

    await expect(service.execute({
      intent: "CreateNewVersion",
      sourcePolicyId: 1,
      draft,
    }, createRepository([record({ status: "Archived" })]))).rejects.toThrow(
      "SLA nguồn không còn hợp lệ",
    );
  });

  it("requires one valid warning threshold and recipients", () => {
    expect(() => service.validateWarning({
      slaDefinitionId: 1, milestone: "Response", thresholdMinutes: 0, action: "Warn",
      recipientTargets: [], notificationChannels: ["Email"], isActive: true, warningKey: "",
    })).toThrow("số phút nguyên dương");
    expect(() => service.validateWarning({
      slaDefinitionId: 1, milestone: "Response", thresholdMinutes: 50, action: "Warn",
      recipientTargets: ["Assignee", "TeamLead"],
      notificationChannels: ["Email"], isActive: true, warningKey: "",
    })).not.toThrow();
    expect(() => service.validateWarning({
      slaDefinitionId: 1, milestone: "Response", thresholdMinutes: 50, action: "Warn",
      recipientTargets: ["Leadership"],
      notificationChannels: ["Email"], isActive: true, warningKey: "",
    })).toThrow("chỉ được dùng cho hành động chuyển cấp Lãnh đạo");
  });
});

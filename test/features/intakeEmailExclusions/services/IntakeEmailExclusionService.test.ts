import { IntakeEmailExclusionService } from "@features/intakeEmailExclusions/services/IntakeEmailExclusionService";
import type { IIntakeEmailExclusionRepository } from "@features/intakeEmailExclusions/repositories/IIntakeEmailExclusionRepository";

const repository = (): jest.Mocked<IIntakeEmailExclusionRepository> => ({
  list: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  setActive: jest.fn(),
});

describe("IntakeEmailExclusionService", () => {
  it("blocks a duplicate before create", async () => {
    const repo = repository();
    repo.list.mockResolvedValue([
      { id: 1, matchType: "Email", value: "ops@example.com", isActive: false, normalizedKey: "Email:ops@example.com" },
    ]);
    const service = new IntakeEmailExclusionService(repo);

    await expect(service.create({ matchType: "Email", value: " OPS@example.com ", isActive: true }))
      .rejects.toThrow("Quy tắc đã tồn tại");
    expect(repo.create).not.toHaveBeenCalled();
  });

  it("maps a persistence unique conflict to a business error", async () => {
    const repo = repository();
    repo.list.mockResolvedValue([]);
    repo.create.mockRejectedValue(new Error("EnforceUniqueValues duplicate value"));
    const service = new IntakeEmailExclusionService(repo);

    await expect(service.create({ matchType: "Domain", value: "example.com", isActive: true }))
      .rejects.toThrow("Quy tắc đã tồn tại");
  });

  it("returns one most-specific match per candidate", async () => {
    const repo = repository();
    repo.list.mockResolvedValue([
      { id: 1, matchType: "Domain", value: "example.com", isActive: true, normalizedKey: "Domain:example.com" },
      { id: 2, matchType: "Email", value: "ops@example.com", isActive: true, normalizedKey: "Email:ops@example.com" },
    ]);
    const service = new IntakeEmailExclusionService(repo);

    await expect(service.matchCandidates([
      { id: 9, senderEmail: "ops@example.com" },
      { id: 10, senderEmail: "invalid" },
    ])).resolves.toEqual([
      expect.objectContaining({ intakeId: 9, ruleId: 2, matchType: "Email" }),
    ]);
  });
});

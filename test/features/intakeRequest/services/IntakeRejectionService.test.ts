import { IntakeRejectionService } from "@features/intakeRequest/services/IntakeRejectionService";
import type { IIntakeRequest } from "@features/intakeRequest/models/IIntakeRequest";

const intake = (id: number, status: IIntakeRequest["status"] = "Confirmed"): IIntakeRequest => ({
  id,
  intakeCode: `INT-${id}`,
  requestNumber: `INT-${id}`,
  sourceType: "Email",
  source: "Email",
  senderName: "Sender",
  senderEmail: id === 1 ? "ops@example.com" : "spam@example.com",
  subject: "Subject",
  bodyOriginal: "Body",
  content: "Body",
  receivedAt: "2026-09-21T00:00:00Z",
  status,
});

const setup = () => {
  const queryRepo = {
    getIntakeById: jest.fn(),
    getIntakesByIds: jest.fn(),
    removeBridgeIntake: jest.fn(),
  } as any;
  const commandRepo = {
    ensureSharePointIntake: jest.fn(),
    updateIntake: jest.fn(),
  } as any;
  const logRepo = { addNotificationLog: jest.fn() } as any;
  return {
    queryRepo,
    commandRepo,
    logRepo,
    service: new IntakeRejectionService(queryRepo, commandRepo, logRepo),
  };
};

describe("IntakeRejectionService", () => {
  it.each(["Rejected", "Duplicate", "Completed", "Archived", "NeedsReview", "Routed"] as const)(
    "does not write a Reject command for terminal status %s",
    async (status) => {
      const { service, queryRepo, commandRepo } = setup();
      queryRepo.getIntakeById.mockResolvedValue(intake(1, status));
      await expect(service.rejectIntakeRequest({ intakeId: 1, type: "Reject", reason: "Không tiếp nhận" }))
        .rejects.toThrow("không còn ở trạng thái");
      expect(commandRepo.updateIntake).not.toHaveBeenCalled();
    },
  );

  it("keeps successful rejects when another item is no longer actionable", async () => {
    const { service, queryRepo, commandRepo } = setup();
    queryRepo.getIntakesByIds.mockResolvedValue([
      intake(1),
      intake(2, "Rejected"),
    ]);
    const gateway = {
      matchCandidates: jest.fn().mockResolvedValue([
        { intakeId: 1, ruleId: 9, matchType: "Domain", value: "example.com", label: "Khớp tên miền: example.com" },
      ]),
    };

    const result = await service.rejectIntakeRequests(
      { intakeIds: [1, 2, 1], reason: "Người gửi thuộc danh sách không tiếp nhận" },
      gateway,
    );

    expect(result.requestedCount).toBe(2);
    expect(result.succeededIds).toEqual([1]);
    expect(result.failures).toEqual([expect.objectContaining({ intakeId: 2 })]);
    expect(queryRepo.getIntakesByIds).toHaveBeenCalledTimes(1);
    expect(commandRepo.updateIntake).toHaveBeenCalledTimes(1);
  });

  it("fails an item when the active rule no longer matches", async () => {
    const { service, queryRepo, commandRepo } = setup();
    queryRepo.getIntakesByIds.mockResolvedValue([intake(1)]);
    const gateway = { matchCandidates: jest.fn().mockResolvedValue([]) };

    await expect(service.rejectIntakeRequests({ intakeIds: [1], reason: "Không tiếp nhận" }, gateway))
      .resolves.toEqual({
        requestedCount: 1,
        succeededIds: [],
        failures: [expect.objectContaining({ intakeId: 1, message: expect.stringContaining("không còn khớp") })],
      });
    expect(commandRepo.updateIntake).not.toHaveBeenCalled();
  });
});

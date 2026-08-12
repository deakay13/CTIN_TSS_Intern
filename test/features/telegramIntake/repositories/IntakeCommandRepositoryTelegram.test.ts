/** @jest-environment node */

import { IntakeCommandRepository } from "../../../../src/features/intakeRequest/repositories/IntakeCommandRepository";

describe("IntakeCommandRepository Telegram mapping", () => {
  it("writes Telegram metadata without inventing a hotline email", async () => {
    const listRepository = {
      addItem: jest.fn().mockResolvedValue({ Id: 152 }),
      updateItem: jest.fn().mockResolvedValue(undefined),
    };
    const repository = new IntakeCommandRepository(listRepository as any);

    const id = await repository.createIntake({
      source: "Telegram",
      requestType: "BugReport",
      senderName: "Nguyễn Văn An (@nguyenvanan)",
      subject: "Không đăng nhập được hệ thống",
      content: "Khách hàng nhận lỗi 404 khi đăng nhập.",
      sourceMessageId: "TGREQ-2026-000152",
      contentHash: "sha256:test-content",
      receivedAt: "2026-08-12T07:30:00.000Z",
    });

    expect(id).toBe(152);
    expect(listRepository.addItem).toHaveBeenCalledWith(
      "TSS_IntakeRequests",
      expect.objectContaining({
        SourceType: "Telegram",
        RequestType: "BugReport",
        SenderEmail: "",
        SourceMessageId: "TGREQ-2026-000152",
        ContentHash: "sha256:test-content",
        ReceivedAt: "2026-08-12T07:30:00.000Z",
        Status: "New",
      }),
    );
    expect(listRepository.updateItem).toHaveBeenCalledWith(
      "TSS_IntakeRequests",
      152,
      { IntakeCode: "INT-2026-152" },
    );
  });
});

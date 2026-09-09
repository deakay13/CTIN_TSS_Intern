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
        SenderEmail: "",
        SourceMessageId: "TGREQ-2026-000152",
        ContentHash: "sha256:test-content",
        ReceivedAt: "2026-08-12T07:30:00.000Z",
        Status: "Confirmed",
      }),
    );
    expect(listRepository.updateItem).toHaveBeenCalledWith(
      "TSS_IntakeRequests",
      152,
      { IntakeCode: "INT-2026-152" },
    );
  });

  it("creates a SharePoint item before updating a bridge intake", async () => {
    const listRepository = {
      getItems: jest.fn().mockResolvedValue({ items: [] }),
      addItem: jest.fn().mockResolvedValue({ Id: 742 }),
      updateItem: jest.fn().mockResolvedValue(undefined),
    };
    const repository = new IntakeCommandRepository(listRepository as any);

    const sharePointId = await repository.ensureSharePointIntake({
      id: -7,
      recordOrigin: "bridge",
      bridgeIntakeId: 7,
      intakeCode: "INT-2026-7",
      requestNumber: "INT-2026-7",
      source: "Chat",
      sourceType: "Chat",
      sourceMessageId: "telegram:message-7",
      contentHash: "sha256:message-7",
      senderName: "Nguyễn Văn A",
      senderEmail: "a@example.com",
      emailCcRecipients: ["original-copy@example.com"],
      subject: "Lỗi hệ thống",
      bodyOriginal: "Không đăng nhập được",
      content: "Không đăng nhập được",
      receivedAt: "2026-08-13T07:30:00.000Z",
      status: "New",
      suggestedCustomerRawId: 79,
      suggestedProjectRawId: 67,
      suggestedDeviceRawId: 81,
      severityId: 4,
      ticketType: "Incident",
    });

    expect(sharePointId).toBe(742);
    expect(listRepository.addItem).toHaveBeenCalledWith("TSS_IntakeRequests", expect.objectContaining({
      SourceMessageId: "telegram:message-7",
      SuggestedCustomerIdId: 79,
      SuggestedProjectIdId: 67,
      SuggestedDeviceIdId: 81,
      CcRecipientsJson: '["original-copy@example.com"]',
    }));
    const createPayload = listRepository.addItem.mock.calls[0][1];
    expect(createPayload).not.toHaveProperty("SenderPhone");
    expect(createPayload).not.toHaveProperty("TicketType");
    expect(createPayload).not.toHaveProperty("SeverityIdId");
    expect(listRepository.updateItem).toHaveBeenCalledWith("TSS_IntakeRequests", 742, { IntakeCode: "INT-2026-742" });
    expect(listRepository.updateItem).not.toHaveBeenCalledWith("TSS_IntakeRequests", 7, expect.anything());
  });
});

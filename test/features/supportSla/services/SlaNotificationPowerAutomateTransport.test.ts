import SlaNotificationPowerAutomateTransport from "@features/supportSla/services/SlaNotificationPowerAutomateTransport";
import { ENV_TEAMS_APP_ID_TSS, ENV_WEBPART_ID } from "@config/EnvConfig";
import { PowerAutomateEmailService } from "@core/services";
import type { ISlaNotificationOutboxRecord } from "@features/supportSla/models/ISlaNotification";

describe("SlaNotificationPowerAutomateTransport", () => {
  const ticketDeepLinkBase = `https://teams.microsoft.com/l/entity/${ENV_TEAMS_APP_ID_TSS}/${ENV_WEBPART_ID}?context=`;

  const sampleRecord: ISlaNotificationOutboxRecord = {
    id: 88,
    ticketId: 105,
    ticketCode: "TSS-2026-0105",
    action: "Warn",
    target: "response",
    channel: "Email",
    recipients: ["lead@ctin.vn", "engineer@ctin.vn"],
    idempotencyKey: "SLA:105:Warn:response",
    status: "Pending",
    retryCount: 0,
    maxRetries: 3,
    createdAt: new Date("2026-09-04T10:00:00Z"),
  };

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("renders standard HTML email and invokes PowerAutomateEmailService.sendDirectEmail with preserved metadata", async () => {
    const sendSpy = jest
      .spyOn(PowerAutomateEmailService, "sendDirectEmail")
      .mockResolvedValue(true);

    const transport = new SlaNotificationPowerAutomateTransport();
    await expect(transport.send(sampleRecord)).resolves.toBeUndefined();

    expect(sendSpy).toHaveBeenCalledTimes(1);
    const payload = sendSpy.mock.calls[0][0];

    // Verify metadata & idempotency preservation
    expect(payload.idempotencyKey).toBe("SLA:105:Warn:response");
    expect(payload.notificationLogId).toBe(88);
    expect(payload.ticketId).toBe(105);
    expect(payload.ticketCode).toBe("TSS-2026-0105");
    expect(payload.action).toBe("Warn");
    expect(payload.target).toBe("response");
    expect(payload.channel).toBe("Email");
    expect(payload.receiver.email).toBe("lead@ctin.vn;engineer@ctin.vn");

    // Verify subject
    expect(payload.subject).toBe("[SLA] Cảnh báo SLA - TSS-2026-0105 - Phản hồi đầu tiên");

    // Verify rendered HTML email content
    expect(payload.emailContent).toContain("#0078d4");
    expect(payload.emailContent).toContain("tss-standard-email");
    expect(payload.emailContent).toContain("CẢNH BÁO SLA - TSS-2026-0105");
    expect(payload.emailContent).toContain("Kính gửi Bộ phận Xử lý Hỗ trợ Kỹ thuật,");
    expect(payload.emailContent).toContain("TSS-2026-0105");
    expect(payload.emailContent).toContain("Phản hồi đầu tiên");
    expect(payload.emailContent).toContain("Gửi cảnh báo");
    expect(payload.emailContent).toContain("Xem chi tiết phiếu");
    expect(payload.emailContent).toContain(ticketDeepLinkBase);
    expect(payload.emailContent).toContain("ticketDetail%3A105");
    expect(payload.emailContent).not.toContain("?ticketId=");
  });

  it("throws error when Power Automate fails to deliver", async () => {
    jest.spyOn(PowerAutomateEmailService, "sendDirectEmail").mockResolvedValue(false);

    const transport = new SlaNotificationPowerAutomateTransport();
    await expect(transport.send(sampleRecord)).rejects.toThrow(
      "Power Automate không xác nhận gửi email SLA.",
    );
  });

  it("throws error when recipients are missing", async () => {
    const emptyRecipientsRecord: ISlaNotificationOutboxRecord = {
      ...sampleRecord,
      recipients: [],
    };

    const transport = new SlaNotificationPowerAutomateTransport();
    await expect(transport.send(emptyRecipientsRecord)).rejects.toThrow(
      "Thông báo SLA không có người nhận.",
    );
  });

  it("throws error when channel is not Email", async () => {
    const webhookRecord: ISlaNotificationOutboxRecord = {
      ...sampleRecord,
      channel: "Webhook" as any,
    };

    const transport = new SlaNotificationPowerAutomateTransport();
    await expect(transport.send(webhookRecord)).rejects.toThrow(
      "Kênh gửi Webhook chưa được cấu hình cho hàng đợi SLA.",
    );
  });
});

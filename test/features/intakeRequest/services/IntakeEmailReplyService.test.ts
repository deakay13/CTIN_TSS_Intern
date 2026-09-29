import type {
  IIntakeEmailReplyContext,
  IIntakeEmailReplySendInput,
  IIntakeEmailSender,
  IIntakeEmailTemplateChoiceSet,
  IIntakeEmailTemplateGateway,
} from "@features/intakeRequest/contracts/IIntakeEmailReply";
import type {
  IIntakeCommandRepository,
  IIntakeLogRepository,
} from "@features/intakeRequest/models/IIntakeRepositories";
import IntakeEmailReplyService from
  "@features/intakeRequest/services/IntakeEmailReplyService";

const context: IIntakeEmailReplyContext = {
  intakeId: 42,
  ticketId: 84,
  referenceCode: "TKT-0084",
  recipientEmail: "khachhang@example.com",
  recipientName: "Nguyễn Văn A",
  sourceToRecipients: ["original-to@example.com"],
  sourceCcRecipients: ["support@example.com", "KHACHHANG@example.com"],
  summary: "Không thể đăng nhập",
};

const choiceSet: IIntakeEmailTemplateChoiceSet = {
  choices: [{
    key: "template-customer",
    name: "Xác nhận khách hàng",
    scopeLabel: "Khách hàng: CUST-01",
    subject: "Đã tiếp nhận TKT-0084",
    body: "Kính gửi Nguyễn Văn A",
  }],
  recommendedKey: "template-customer",
};

const sendInput: IIntakeEmailReplySendInput = {
  context,
  selectedTemplateKey: "template-customer",
  recipientEmail: context.recipientEmail,
  recipientName: context.recipientName,
  subject: choiceSet.choices[0].subject,
  body: choiceSet.choices[0].body,
};

const createFixture = () => {
  const gateway: jest.Mocked<IIntakeEmailTemplateGateway> = {
    prepare: jest.fn().mockResolvedValue(choiceSet),
  };
  const sender: jest.Mocked<IIntakeEmailSender> = {
    send: jest.fn().mockResolvedValue(true),
  };
  const commandRepository: jest.Mocked<IIntakeCommandRepository> = {
    createIntake: jest.fn(),
    ensureSharePointIntake: jest.fn(),
    updateIntake: jest.fn().mockResolvedValue(undefined),
  };
  const logRepository: jest.Mocked<IIntakeLogRepository> = {
    getNotificationLogs: jest.fn(),
    getIntegrationLogs: jest.fn(),
    retryIntegrationSync: jest.fn(),
    addNotificationLog: jest.fn().mockResolvedValue(undefined),
  };
  const service = new IntakeEmailReplyService(
    gateway,
    sender,
    commandRepository,
    logRepository,
  );
  return { service, gateway, sender, commandRepository, logRepository };
};

describe("IntakeEmailReplyService", () => {
  it("delegates template preparation through the INT-owned gateway", async () => {
    const { service, gateway } = createFixture();
    const controller = new AbortController();

    await expect(service.prepare(context, controller.signal)).resolves.toBe(choiceSet);
    expect(gateway.prepare).toHaveBeenCalledWith(context, controller.signal);
  });

  it("treats a false transport result as failure and leaves IsReply unchanged", async () => {
    const { service, sender, commandRepository, logRepository } = createFixture();
    sender.send.mockResolvedValue(false);

    await expect(service.send(sendInput)).rejects.toThrow("Không thể gửi email phản hồi");

    expect(commandRepository.updateIntake).not.toHaveBeenCalled();
    expect(logRepository.addNotificationLog).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "Failed",
        intakeId: 42,
        ticketId: 84,
        actionType: "SendEmailReply",
      }),
    );
  });

  it("sets the existing IsReply field only after the transport succeeds", async () => {
    const { service, sender, commandRepository, logRepository } = createFixture();

    await expect(service.send(sendInput)).resolves.toEqual({ status: "sent" });

    expect(sender.send).toHaveBeenCalledWith({
      recipientEmail: "khachhang@example.com",
      recipientName: "Nguyễn Văn A",
      ccRecipients: ["original-to@example.com", "support@example.com", "flow.erp@ctin.vn"],
      subject: "Đã tiếp nhận TKT-0084",
      body: "Kính gửi Nguyễn Văn A",
    });
    expect(commandRepository.updateIntake).toHaveBeenCalledWith(42, { IsReply: true });
    expect(logRepository.addNotificationLog).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "Success",
        intakeId: 42,
        ticketId: 84,
        actionType: "SendEmailReply",
        recipientsJson: expect.stringContaining("flow.erp@ctin.vn"),
      }),
    );
  });

  it("sends additional CC after the original and required system recipients", async () => {
    const { service, sender } = createFixture();

    await expect(service.send({
      ...sendInput,
      additionalCcRecipients: ["copied@example.com"],
    })).resolves.toEqual({ status: "sent" });

    expect(sender.send).toHaveBeenCalledWith(expect.objectContaining({
      ccRecipients: [
        "original-to@example.com",
        "support@example.com",
        "flow.erp@ctin.vn",
        "copied@example.com",
      ],
    }));
  });

  it("returns partial success and does not resend when tracking fails", async () => {
    const { service, sender, commandRepository, logRepository } = createFixture();
    commandRepository.updateIntake.mockRejectedValue(new Error("SharePoint unavailable"));

    await expect(service.send(sendInput)).resolves.toEqual({
      status: "sent_with_tracking_error",
      warning: expect.stringContaining("đã được gửi"),
    });

    expect(sender.send).toHaveBeenCalledTimes(1);
    expect(logRepository.addNotificationLog).toHaveBeenCalledWith(
      expect.objectContaining({
        status: "Success",
        lastError: expect.stringContaining("SharePoint unavailable"),
      }),
    );
  });

  it("rejects invalid editable values before calling the transport", async () => {
    const { service, sender } = createFixture();

    await expect(service.send({
      ...sendInput,
      recipientEmail: "email-khong-hop-le",
      subject: " ",
    })).rejects.toThrow("Vui lòng kiểm tra");

    expect(sender.send).not.toHaveBeenCalled();
  });
});

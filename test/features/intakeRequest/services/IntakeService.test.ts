import IntakeService from "../../../../src/features/intakeRequest/services/IntakeService";
import type {
  IIntakeQueryRepository,
  IIntakeCommandRepository,
  IIntakeAttachmentRepository,
  IIntakeLogRepository,
} from "../../../../src/features/intakeRequest/models/IIntakeRepositories";
import type {
  IIntakeRequest,
  IQuickIntakePayload,
  IIntakeConvertPayload,
  IIntakeRejectPayload,
} from "../../../../src/features/intakeRequest/models/IIntakeRequest";

describe("IntakeService", () => {
  let queryRepo: jest.Mocked<IIntakeQueryRepository>;
  let commandRepo: jest.Mocked<IIntakeCommandRepository>;
  let attachmentRepo: jest.Mocked<IIntakeAttachmentRepository>;
  let logRepo: jest.Mocked<IIntakeLogRepository>;
  let service: IntakeService;

  beforeEach(() => {
    queryRepo = {
      getIntakeRequests: jest.fn(),
      getIntakeById: jest.fn(),
      getSeverityIdByLevel: jest.fn(),
      checkDuplicateIntake: jest.fn(),
    };

    commandRepo = {
      createIntake: jest.fn(),
      ensureSharePointIntake: jest.fn(),
      updateIntake: jest.fn(),
    };

    attachmentRepo = {
      getAttachmentsForIntake: jest.fn(),
      uploadIntakeAttachment: jest.fn(),
    };

    logRepo = {
      getNotificationLogs: jest.fn(),
      addNotificationLog: jest.fn(),
      getIntegrationLogs: jest.fn(),
      retryIntegrationSync: jest.fn(),
    };

    service = new IntakeService(queryRepo, commandRepo, attachmentRepo, logRepo);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe("getNotificationSummary", () => {
    it("returns correct summary with active alerts and notifications sorted by severity", async () => {
      queryRepo.getIntakeRequests.mockResolvedValue([
        { id: 1, status: "New", level: "Low", alerts: ["Notif 1"] } as unknown as IIntakeRequest,
        { id: 2, status: "New", level: "Critical", alerts: ["Alert 1"] } as unknown as IIntakeRequest,
        { id: 3, status: "InReview", level: "High", alerts: ["Alert 2"] } as unknown as IIntakeRequest,
      ]);

      const summary = await service.getNotificationSummary();

      expect(summary.totalNew).toBe(2);
      expect(summary.criticalCount).toBe(2);
      expect(summary.activeAlerts).toContain("Alert 1");
      expect(summary.activeAlerts).toContain("Alert 2");
      expect(summary.activeNotifications).toContain("Notif 1");
    });
  });

  describe("submitQuickIntake", () => {
    it("throws error if missing required fields", async () => {
      const payload: IQuickIntakePayload = {
        source: "Hotline",
        senderName: "",
        subject: "Subject",
        content: "Content",
      };
      await expect(service.submitQuickIntake(payload)).rejects.toThrow("Vui lòng điền đầy đủ Họ tên người gửi");
    });

    it("throws error if duplicate detected", async () => {
      const payload: IQuickIntakePayload = {
        source: "Hotline",
        senderName: "Sender",
        subject: "Subject",
        content: "Content",
      };
      queryRepo.checkDuplicateIntake.mockResolvedValue(true);
      await expect(service.submitQuickIntake(payload)).rejects.toThrow("Phát hiện trùng lặp dữ liệu Intake");
    });

    it("creates intake, uploads attachments and logs success", async () => {
      const file = new File(["test"], "test.txt", { type: "text/plain" });
      const payload: IQuickIntakePayload = {
        source: "Email",
        senderName: "John Doe",
        subject: "Need Help",
        content: "Broken network",
        level: "High",
        attachments: [{ fileName: "test.txt", file }],
      };

      queryRepo.checkDuplicateIntake.mockResolvedValue(false);
      queryRepo.getSeverityIdByLevel.mockResolvedValue(2);
      commandRepo.createIntake.mockResolvedValue(100);
      attachmentRepo.uploadIntakeAttachment.mockResolvedValue();
      queryRepo.getIntakeById.mockResolvedValue({ id: 100 } as unknown as IIntakeRequest);
      attachmentRepo.getAttachmentsForIntake.mockResolvedValue([]);

      const result = await service.submitQuickIntake(payload);

      expect(commandRepo.createIntake).toHaveBeenCalledWith(payload, 2);
      expect(attachmentRepo.uploadIntakeAttachment).toHaveBeenCalledWith(100, file, "test.txt");
      expect(logRepo.addNotificationLog).toHaveBeenCalledWith(expect.objectContaining({
        status: "Success",
        actionType: "Create",
      }));
      expect(result.id).toBe(100);
    });
  });

  describe("convertIntakeToTicket", () => {
    it("throws error if intake not found", async () => {
      queryRepo.getIntakeById.mockResolvedValue(undefined);
      await expect(service.convertIntakeToTicket({ intakeId: 1 } as IIntakeConvertPayload)).rejects.toThrow("Yêu cầu không tồn tại");
    });

    it("throws error if intake is missing fields", async () => {
      queryRepo.getIntakeById.mockResolvedValue({ id: 1, subject: "" } as unknown as IIntakeRequest);
      await expect(service.convertIntakeToTicket({ intakeId: 1 } as IIntakeConvertPayload)).rejects.toThrow("Vui lòng bổ sung đầy đủ Tóm tắt");
    });

    it("updates intake status and logs success", async () => {
      queryRepo.getIntakeById.mockResolvedValue({ id: 1, subject: "S", content: "C", source: "Email", senderName: "N" } as unknown as IIntakeRequest);
      commandRepo.updateIntake.mockResolvedValue();

      await service.convertIntakeToTicket({ intakeId: 1, confirmedTicketId: 50, note: "note" } as IIntakeConvertPayload);

      expect(commandRepo.updateIntake).toHaveBeenCalledWith(1, {
        Status: "Confirmed",
        ConfirmedTicketIdId: 50,
        Note: "note",
      });
      expect(logRepo.addNotificationLog).toHaveBeenCalledWith(expect.objectContaining({
        status: "Success",
        actionType: "Convert",
      }));
    });
  });

  describe("bridge intake ID", () => {
    it("materializes bridge intake before acknowledging with the SharePoint ID", async () => {
      queryRepo.getIntakeById.mockResolvedValue({
        id: 7,
        recordOrigin: "bridge",
        sourceMessageId: "telegram:7",
      } as unknown as IIntakeRequest);
      commandRepo.ensureSharePointIntake.mockResolvedValue(742);
      commandRepo.updateIntake.mockResolvedValue();

      await service.acknowledgeRequest(7);

      expect(commandRepo.ensureSharePointIntake).toHaveBeenCalledWith(expect.objectContaining({ id: 7 }));
      expect(commandRepo.updateIntake).toHaveBeenCalledWith(742, { Status: "InReview" });
      expect(commandRepo.updateIntake).not.toHaveBeenCalledWith(7, expect.anything());
    });
  });

  describe("autoConvertIntake", () => {
    it("marks as InReview if fields are missing", async () => {
      queryRepo.getIntakeById.mockResolvedValue({ id: 1, subject: "" } as unknown as IIntakeRequest);
      commandRepo.updateIntake.mockResolvedValue();

      await service.autoConvertIntake({ intakeId: 1 } as IIntakeConvertPayload);

      expect(commandRepo.updateIntake).toHaveBeenCalledWith(1, { Status: "InReview" });
      expect(logRepo.addNotificationLog).toHaveBeenCalledWith(expect.objectContaining({ actionType: "AutoConvertInReview" }));
    });
  });

  describe("rejectIntakeRequest", () => {
    it("throws if reason is empty", async () => {
      await expect(service.rejectIntakeRequest({ intakeId: 1, reason: "", type: "Reject" } as IIntakeRejectPayload)).rejects.toThrow("Vui lòng nhập lý do từ chối");
    });

    it("updates intake to Rejected and logs success", async () => {
      commandRepo.updateIntake.mockResolvedValue();

      await service.rejectIntakeRequest({ intakeId: 1, reason: "Spam", reasonCode: "SPAM", note: "some note", type: "Reject" } as IIntakeRejectPayload);

      expect(commandRepo.updateIntake).toHaveBeenCalledWith(1, {
        Status: "Rejected",
        RejectionReason: "SPAM",
        Note: "some note",
      });
    });
  });

  describe("updateIntakeRequest", () => {
    it("throws if subject or content is empty", async () => {
      await expect(service.updateIntakeRequest(1, { intakeId: 1, subject: "", content: "x", source: "Email", senderName: "A" })).rejects.toThrow("Vui lòng điền Tiêu đề và Nội dung");
    });

    it("updates intake correctly including severity and reference URL", async () => {
      queryRepo.getSeverityIdByLevel.mockResolvedValue(5);
      commandRepo.updateIntake.mockResolvedValue();

      await service.updateIntakeRequest(1, {
        intakeId: 1,
        subject: "Sub",
        content: "Con",
        source: "Email",
        senderName: "Name",
        level: "Critical",
        sourceReferenceUrl: "http://test.com",
      });

      expect(commandRepo.updateIntake).toHaveBeenCalledWith(1, {
        Subject: "Sub",
        BodyOriginal: "Con",
        SourceType: "Email",
        SenderName: "Name",
        SenderEmail: "",
        Note: "",
        SourceReferenceUrl: { Url: "http://test.com", Description: "Reference URL" },
      });
    });
  });
});

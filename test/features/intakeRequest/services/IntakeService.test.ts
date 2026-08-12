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
  IIntakeUpdatePayload,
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
      updateIntake: jest.fn(),
    };

    attachmentRepo = {
      getAttachmentsForIntake: jest.fn(),
      uploadIntakeAttachment: jest.fn(),
      deleteIntakeAttachment: jest.fn(),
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
    it("returns summary with active alerts and notifications", async () => {
      queryRepo.getIntakeRequests.mockResolvedValue([
        { id: 1, status: "New", level: "Low", subject: "A", alerts: ["Notif 1"] } as unknown as IIntakeRequest,
        { id: 2, status: "New", level: "Critical", subject: "B", alerts: ["Alert 1"] } as unknown as IIntakeRequest,
        { id: 3, status: "InReview", level: "High", alerts: ["Alert 2"] } as unknown as IIntakeRequest,
      ]);

      const summary = await service.getNotificationSummary();

      expect(summary.totalNew).toBe(2);
      expect(summary.criticalCount).toBe(0);
      expect(summary.activeAlerts.length).toBe(2);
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

    it("creates intake and returns new intake ID", async () => {
      const mockFile = { name: "test.txt" } as any;
      const payload: IQuickIntakePayload = {
        source: "Email",
        senderName: "John Doe",
        senderEmail: "john@ctin.vn",
        subject: "Need Help",
        content: "Broken network",
        level: "High",
        attachments: [{ fileName: "test.txt", file: mockFile }],
      };

      queryRepo.checkDuplicateIntake.mockResolvedValue(false);
      queryRepo.getSeverityIdByLevel.mockResolvedValue(2);
      commandRepo.createIntake.mockResolvedValue(100);
      attachmentRepo.uploadIntakeAttachment.mockResolvedValue();
      queryRepo.getIntakeById.mockResolvedValue({ id: 100 } as unknown as IIntakeRequest);
      attachmentRepo.getAttachmentsForIntake.mockResolvedValue([]);

      const result = await service.submitQuickIntake(payload);

      expect(commandRepo.createIntake).toHaveBeenCalled();
      expect(result.id).toBe(100);
    });
  });

  describe("convertIntakeToTicket", () => {
    it("delegates to conversion service", async () => {
      queryRepo.getIntakeById.mockResolvedValue({ id: 1, subject: "S", content: "C", source: "Email", senderName: "N" } as unknown as IIntakeRequest);
      commandRepo.updateIntake.mockResolvedValue();

      await service.convertIntakeToTicket({ intakeId: 1, category: "Mạng", priority: "High" } as IIntakeConvertPayload);
      expect(commandRepo.updateIntake).toHaveBeenCalled();
    });
  });

  describe("rejectIntakeRequest", () => {
    it("throws if reason is empty", async () => {
      await expect(service.rejectIntakeRequest({ intakeId: 1, reason: "", type: "Reject" } as IIntakeRejectPayload)).rejects.toThrow("Vui lòng nhập lý do từ chối");
    });

    it("updates intake to Rejected status", async () => {
      commandRepo.updateIntake.mockResolvedValue();

      await service.rejectIntakeRequest({ intakeId: 1, reason: "Trùng lặp", reasonCode: "DUPLICATE", type: "Reject" } as IIntakeRejectPayload);

      expect(commandRepo.updateIntake).toHaveBeenCalledWith(1, expect.objectContaining({
        Status: "Rejected",
        RejectionReason: "DUPLICATE",
      }));
    });
  });

  describe("updateIntakeRequest", () => {
    it("throws if subject or content is empty", async () => {
      await expect(service.updateIntakeRequest(1, { intakeId: 1, subject: "", content: "x", source: "Email", senderName: "A" })).rejects.toThrow("Vui lòng điền Tiêu đề và Nội dung yêu cầu.");
    });

    it("updates intake correctly", async () => {
      commandRepo.updateIntake.mockResolvedValue();

      await service.updateIntakeRequest(1, {
        intakeId: 1,
        subject: "Sub",
        content: "Con",
        source: "Email",
        senderName: "Name",
        level: "Critical",
      });

      expect(commandRepo.updateIntake).toHaveBeenCalledWith(1, expect.objectContaining({
        Subject: "Sub",
        BodyOriginal: "Con",
        SenderName: "Name",
      }));
    });
  });
});

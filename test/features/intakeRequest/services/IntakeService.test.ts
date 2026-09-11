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
    queryRepo.getIntakeById.mockResolvedValue({ id: 1, recordOrigin: "sharepoint" } as unknown as IIntakeRequest);

    commandRepo = {
      createIntake: jest.fn(),
      ensureSharePointIntake: jest.fn(),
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

      expect(summary.totalPending).toBe(3);
      expect(summary.criticalCount).toBe(1);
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

      await service.convertIntakeToTicket({ intakeId: 1, category: "Mạng", priority: "High", confirmedTicketId: 50, note: "note" } as IIntakeConvertPayload);

      expect(commandRepo.updateIntake).toHaveBeenCalledWith(1, {
        Status: "Confirmed",
        IsReply: false,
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
      expect(commandRepo.updateIntake).toHaveBeenCalledWith(742, { Status: "Confirmed" });
      expect(commandRepo.updateIntake).not.toHaveBeenCalledWith(7, expect.anything());
    });
  });

  describe("autoConvertIntake", () => {
    it("keeps incomplete intake actionable in Confirmed status", async () => {
      queryRepo.getIntakeById.mockResolvedValue({ id: 1, subject: "" } as unknown as IIntakeRequest);
      commandRepo.updateIntake.mockResolvedValue();

      await service.autoConvertIntake({ intakeId: 1 } as IIntakeConvertPayload);

      expect(commandRepo.updateIntake).toHaveBeenCalledWith(1, { Status: "Confirmed" });
      expect(logRepo.addNotificationLog).toHaveBeenCalledWith(expect.objectContaining({ actionType: "AutoConfirm" }));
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

    it("stores the original request ticket through the MatchedTicketId lookup", async () => {
      queryRepo.getIntakeById.mockImplementation(async (id) => (
        id === 2
          ? { id: 2, confirmedTicketId: 50 } as IIntakeRequest
          : { id: 1, recordOrigin: "sharepoint" } as IIntakeRequest
      ));
      commandRepo.updateIntake.mockResolvedValue();

      await service.rejectIntakeRequest({
        intakeId: 1,
        type: "Duplicate",
        reason: "Yêu cầu bị gửi trùng lặp từ cùng một khách hàng (Phiếu gốc: INT-2026-170)",
        reasonCode: "CungKhachHang",
        masterIntakeId: 2,
      } as IIntakeRejectPayload);

      expect(commandRepo.updateIntake).toHaveBeenCalledWith(1, expect.objectContaining({
        Status: "Duplicate",
        RejectionReason: "CungKhachHang",
        MatchedTicketIdId: 50,
      }));
    });

    it("rejects a duplicate reference when the original request has no support ticket", async () => {
      queryRepo.getIntakeById.mockImplementation(async (id) => (
        id === 2
          ? { id: 2 } as IIntakeRequest
          : { id: 1, recordOrigin: "sharepoint" } as IIntakeRequest
      ));

      await expect(service.rejectIntakeRequest({
        intakeId: 1,
        type: "Duplicate",
        reason: "Yêu cầu trùng lặp",
        masterIntakeId: 2,
      } as IIntakeRejectPayload)).rejects.toThrow("Yêu cầu gốc chưa được chuyển thành phiếu hỗ trợ");

      expect(commandRepo.updateIntake).not.toHaveBeenCalled();
    });
  });

  describe("updateIntakeRequest", () => {
    it("throws if subject or content is empty", async () => {
      await expect(service.updateIntakeRequest(1, { intakeId: 1, subject: "", content: "x", source: "Email", senderName: "A" })).rejects.toThrow("Vui lòng điền Tiêu đề và Nội dung yêu cầu.");
    });

    it("updates intake correctly", async () => {
      const infoSpy = jest.spyOn(console, "info").mockImplementation(() => undefined);
      commandRepo.updateIntake.mockResolvedValue();

      await service.updateIntakeRequest(1, {
        intakeId: 1,
        subject: "Sub",
        content: "Con",
        source: "Email",
      senderName: "Name",
      level: "Critical",
      sourceReferenceUrl: "http://test.com",
      suggestedCustomerId: "CUST1",
      suggestedProjectId: "PRJ1",
      suggestedDeviceId: "56",
      suggestedSerial: "FOX2422PBJ8",
      suggestedCustomerRawId: 12,
      suggestedProjectRawId: 34,
      suggestedSerialRawId: 56,
      });

      expect(commandRepo.updateIntake).toHaveBeenCalledWith(1, expect.objectContaining({
        Subject: "Sub",
        BodyOriginal: "Con",
        SenderName: "Name",
        SenderEmail: "",
        SenderPhone: "",
        Note: "",
        SuggestedCustomerIdId: 12,
        SuggestedProjectIdId: 34,
        SuggestedDeviceIdId: 56,
        SuggestedSerialId: 56,
        SourceReferenceUrl: { Url: "http://test.com", Description: "Reference URL" },
      }));
      const logEntries = infoSpy.mock.calls.map(([message]) => JSON.parse(String(message)));
      expect(logEntries).toEqual(expect.arrayContaining([
        expect.objectContaining({
          event: "TSS_INTAKE_SUPPLEMENT_SHAREPOINT_WRITE",
          intakeId: 1,
          sharePointId: 1,
        }),
        expect.objectContaining({
          event: "TSS_INTAKE_SUPPLEMENT_PERSIST_SUCCEEDED",
          intakeId: 1,
          sharePointId: 1,
        }),
      ]));
      infoSpy.mockRestore();
    });
  });
});

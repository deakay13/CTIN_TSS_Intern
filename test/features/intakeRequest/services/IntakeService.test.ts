import IntakeService from "../../../../src/features/intakeRequest/services/IntakeService";
import type { IIntakeRequest } from "../../../../src/features/intakeRequest/models/IIntakeRequest";
import type { IIntakeRequestRepository, IIntakeAttachmentRepository, IIntakeLogRepository } from "../../../../src/features/intakeRequest/models/IIntakeRepositories";

describe("IntakeService", () => {
  let mockRequestRepo: jest.Mocked<IIntakeRequestRepository>;
  let mockAttachmentRepo: jest.Mocked<IIntakeAttachmentRepository>;
  let mockLogRepo: jest.Mocked<IIntakeLogRepository>;
  let service: IntakeService;

  beforeEach(() => {
    mockRequestRepo = {
      getIntakeRequests: jest.fn(),
      getIntakeById: jest.fn(),
      startProcessing: jest.fn(),
      updateIntakeRequest: jest.fn(),
      submitQuickIntake: jest.fn(),
      convertIntakeToTicket: jest.fn(),
      rejectIntakeRequest: jest.fn(),
      markIntakeAsTicketCreated: jest.fn(),
      acknowledgeIntake: jest.fn(),
    } as unknown as jest.Mocked<IIntakeRequestRepository>;

    mockAttachmentRepo = {
      getAttachmentsForIntake: jest.fn(),
    } as unknown as jest.Mocked<IIntakeAttachmentRepository>;

    mockLogRepo = {
      getIntegrationLogs: jest.fn(),
    } as unknown as jest.Mocked<IIntakeLogRepository>;

    service = new IntakeService(mockRequestRepo, mockAttachmentRepo, mockLogRepo);
  });

  describe("Basic Delegation", () => {
    it("fetchIntakeRequests calls repo.getIntakeRequests", async () => {
      mockRequestRepo.getIntakeRequests.mockResolvedValueOnce([]);
      await service.fetchIntakeRequests({ status: "New" });
      expect(mockRequestRepo.getIntakeRequests).toHaveBeenCalledWith({ status: "New" });
    });

    it("getIntakeById fetches attachments if item exists", async () => {
      const mockItem = { id: 1, subject: "Test" } as IIntakeRequest;
      mockRequestRepo.getIntakeById.mockResolvedValueOnce(mockItem);
      mockAttachmentRepo.getAttachmentsForIntake.mockResolvedValueOnce([{ id: 1, fileName: "test.png", fileUrl: "" }]);

      const result = await service.getIntakeById(1);
      
      expect(mockRequestRepo.getIntakeById).toHaveBeenCalledWith(1);
      expect(mockAttachmentRepo.getAttachmentsForIntake).toHaveBeenCalledWith(1);
      expect(result?.attachments?.length).toBe(1);
    });
  });

  describe("Error Bubbling", () => {
    it("bubbles up errors from requestRepo when updating", async () => {
      mockRequestRepo.updateIntakeRequest.mockRejectedValueOnce(new Error("Repo Update Error"));
      
      await expect(
        service.updateIntakeRequest(1, { intakeId: 1, subject: "Sub", content: "Con", source: "Zalo", severity: "High", senderName: "N" })
      ).rejects.toThrow("Repo Update Error");
    });

    it("bubbles up errors from requestRepo when submitting quick intake", async () => {
      mockRequestRepo.submitQuickIntake.mockRejectedValueOnce(new Error("Submit Error"));

      await expect(
        service.submitQuickIntake({ source: "Hotline", senderName: "A", subject: "B", content: "C" })
      ).rejects.toThrow("Submit Error");
    });
  });

  describe("checkDuplicateQuickIntake", () => {
    const payload = {
      source: "Hotline" as const,
      senderName: "User A",
      subject: "Same Subject",
      content: "Same Content",
    };

    it("returns false if no similar requests exist", async () => {
      mockRequestRepo.getIntakeRequests.mockResolvedValueOnce([]);
      const result = await service.checkDuplicateQuickIntake(payload.subject, payload.content);
      expect(result).toBe(false);
    });

    it("returns true if a similar request exists within the timeframe", async () => {
      mockRequestRepo.getIntakeRequests.mockResolvedValueOnce([
        {
          subject: "Same Subject",
          content: "Same Content",
          receivedAt: new Date().toISOString(),
        } as IIntakeRequest
      ]);

      const result = await service.checkDuplicateQuickIntake(payload.subject, payload.content);
      expect(result).toBe(true);
    });
  });
});

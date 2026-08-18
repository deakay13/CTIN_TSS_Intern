import { IntakeConversionService } from "../../../../src/features/intakeRequest/services/IntakeConversionService";
import type { IIntakeQueryRepository, IIntakeCommandRepository } from "../../../../src/features/intakeRequest/models/IIntakeRepositories";
import type { IIntakeRequest } from "../../../../src/features/intakeRequest/models/IIntakeRequest";

describe("IntakeConversionService", () => {
  let queryRepo: jest.Mocked<IIntakeQueryRepository>;
  let commandRepo: jest.Mocked<IIntakeCommandRepository>;
  let service: IntakeConversionService;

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

    const mockLogRepo = {
      addNotificationLog: jest.fn()
    };
    service = new IntakeConversionService(queryRepo, commandRepo, mockLogRepo as any);
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe("convertIntakeToTicket", () => {
    it("throws error if intake request is not found", async () => {
      queryRepo.getIntakeById.mockResolvedValue(undefined);

      await expect(
        service.convertIntakeToTicket({ intakeId: 999, category: "Mạng", priority: "High" })
      ).rejects.toThrow("Yêu cầu không tồn tại.");
    });

    it("converts valid intake to ticket and updates status to Converted", async () => {
      const mockIntake = {
        id: 10,
        requestNumber: "INT-2026-010",
        source: "Email",
        status: "New",
        subject: "Sự cố router branch EVN",
        content: "Nội dung chi tiết router",
        senderName: "Nguyen Van A",
        senderEmail: "a@evn.com.vn",
        receivedAt: new Date().toISOString(),
        isReplied: false,
      } as any as IIntakeRequest;

      queryRepo.getIntakeById.mockResolvedValue(mockIntake as any);
      commandRepo.updateIntake.mockResolvedValue();

      const result = await service.convertIntakeToTicket({
        intakeId: 10,
        category: "Mạng",
        assignee: "technical@ctin.vn",
        priority: "High",
        slaHours: 4,
        confirmedTicketId: 10
      });

      expect(result).toBeUndefined();
      expect(commandRepo.updateIntake).toHaveBeenCalledWith(10, {
        Status: "Confirmed",
        IsReply: false,
        ConfirmedTicketIdId: 10
      });
    });
  });

  describe("autoConvertIntake", () => {
    it("updates status to InReview if intake is incomplete", async () => {
      const mockIntake = {
        id: 15,
        requestNumber: "INT-2026-015",
        source: "Hotline",
        status: "New",
        subject: "Hỗ trợ thiết bị",
        content: "",
        senderName: "Khách hàng B",
        receivedAt: new Date().toISOString(),
        isReplied: false,
      } as any as IIntakeRequest;

      queryRepo.getIntakeById.mockResolvedValue(mockIntake as any);

      await service.autoConvertIntake({ intakeId: 15 } as any);

      expect(commandRepo.updateIntake).toHaveBeenCalledWith(15, {
        Status: "InReview",
      });
    });
  });
});

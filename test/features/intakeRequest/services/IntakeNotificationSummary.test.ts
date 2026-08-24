import IntakeService from "../../../../src/features/intakeRequest/services/IntakeService";
import type { IIntakeRequest } from "../../../../src/features/intakeRequest/models/IIntakeRequest";

describe("IntakeService.getNotificationSummary", () => {
  const mockQueryRepo: any = { getIntakeRequests: jest.fn() };
  const mockCommandRepo: any = {};
  const mockAttachmentRepo: any = {};
  const mockLogRepo: any = {};

  const service = new IntakeService(mockQueryRepo, mockCommandRepo, mockAttachmentRepo, mockLogRepo);

  const sampleRequests: IIntakeRequest[] = [
    {
      id: 1,
      intakeCode: "INT-001",
      requestNumber: "INT-001",
      source: "Hotline",
      sourceType: "Hotline",
      subject: "Sự cố trạm phát sóng",
      content: "Nội dung",
      bodyOriginal: "Nội dung",
      senderName: "Nguyen Van A",
      senderEmail: "a@example.com",
      status: "New",
      receivedAt: "2026-08-24T08:00:00Z",
      suggestedCustomerId: 101,
      suggestedProjectId: 202,
      suggestedDeviceId: 303,
      suggestedSerial: "SN-9999",
    },
    {
      id: 2,
      intakeCode: "INT-002",
      requestNumber: "INT-002",
      source: "Email",
      sourceType: "Email",
      subject: "Yêu cầu cấu hình Router",
      content: "Nội dung",
      bodyOriginal: "Nội dung",
      senderName: "Tran Van B",
      senderEmail: "b@example.com",
      status: "InReview",
      receivedAt: "2026-08-24T08:30:00Z",
      // missing customer, project, device, serial
    },
    {
      id: 3,
      intakeCode: "INT-003",
      requestNumber: "INT-003",
      source: "Zalo",
      sourceType: "Zalo",
      subject: "Hỗ trợ phần mềm",
      content: "Nội dung",
      bodyOriginal: "Nội dung",
      senderName: "Le Van C",
      senderEmail: "c@example.com",
      status: "Confirmed",
      isReplied: false,
      receivedAt: "2026-08-24T09:00:00Z",
    },
  ];

  it("should categorize requests into structured notification items", async () => {
    const summary = await service.getNotificationSummary(sampleRequests);

    expect(summary.totalNew).toBe(1);
    expect(summary.activeAlerts.length).toBe(1);
    expect(summary.activeAlerts[0].intakeCode).toBe("INT-001");
    expect(summary.activeAlerts[0].type).toBe("urgent");

    expect(summary.activeNotifications.length).toBe(1);
    expect(summary.activeNotifications[0].intakeCode).toBe("INT-002");
    expect(summary.activeNotifications[0].type).toBe("incomplete");
    expect(summary.activeNotifications[0].missingFields).toContain("Khách hàng");

    expect(summary.unrepliedNotifications.length).toBe(1);
    expect(summary.unrepliedNotifications[0].intakeCode).toBe("INT-003");
    expect(summary.unrepliedNotifications[0].type).toBe("unreplied");
  });
});

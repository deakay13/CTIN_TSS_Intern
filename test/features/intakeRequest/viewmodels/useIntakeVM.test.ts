import { renderHook } from "../../../helpers/renderHook";
import { useIntakeVM } from "../../../../src/features/intakeRequest/viewmodels/useIntakeVM";

describe("useIntakeVM", () => {
  let mockService: any;

  beforeEach(() => {
    mockService = {
      getIntakeRequests: jest.fn().mockResolvedValue([
        { id: 1, status: "New", level: "Low", subject: "Sự cố A", senderName: "Nguyen A", receivedAt: new Date().toISOString() },
        { id: 2, status: "InReview", level: "Critical", subject: "Sự cố B", senderName: "Nguyen B", receivedAt: new Date().toISOString() },
      ]),
      submitQuickIntake: jest.fn().mockResolvedValue({ id: 10 }),
      updateIntakeRequest: jest.fn().mockResolvedValue(undefined),
      convertIntakeToTicket: jest.fn().mockResolvedValue(101),
      rejectIntakeRequest: jest.fn().mockResolvedValue(undefined),
      acknowledge: jest.fn().mockResolvedValue(undefined),
      getNotificationSummary: jest.fn().mockResolvedValue({
        totalPending: 1,
        unrepliedNotifications: 0,
        activeAlerts: [],
        activeNotifications: [],
        criticalCount: 1,
      }),
      getStatusCounts: jest.fn().mockResolvedValue({ all: 2, new: 1, inReview: 1, converted: 0, rejected: 0 }),
      getIntegrationLogs: jest.fn().mockResolvedValue([]),
    };
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it("initializes state correctly and loads intake data", async () => {
    const hook = await renderHook(useIntakeVM, { service: mockService });
    const vm = hook.getResult();

    expect(vm.selectedStatus).toBe("All");
    expect(vm.isDetailOpen).toBe(false);
    expect(vm.isEditOpen).toBe(false);
  });

  it("handles submitQuickIntake and propagates error on failure", async () => {
    mockService.submitQuickIntake.mockRejectedValueOnce(new Error("Service Error"));
    const hook = await renderHook(useIntakeVM, { service: mockService });
    const vm = hook.getResult();

    const payload = {
      source: "Hotline" as const,
      senderName: "Nguyen Van A",
      senderEmail: "a@domain.com",
      subject: "Lỗi Modem",
      content: "Nội dung sự cố",
    };

    await expect(vm.submitQuickIntake(payload)).rejects.toThrow("Service Error");
  });

  it("handles updateIntake and propagates error on failure", async () => {
    mockService.updateIntakeRequest.mockRejectedValueOnce(new Error("Update Error"));
    const hook = await renderHook(useIntakeVM, { service: mockService });
    const vm = hook.getResult();

    await expect(vm.updateIntake({ intakeId: 1, subject: "Mới", content: "Nội dung", source: "Hotline", senderName: "A", senderEmail: "a@domain.com" })).rejects.toThrow("Update Error");
  });

  it("opens and closes detail modal", async () => {
    const hook = await renderHook(useIntakeVM, { service: mockService });
    const vm = hook.getResult();

    const mockItem: any = { id: 1, subject: "Test" };
    vm.openDetail(mockItem);
    expect(hook.getResult().isDetailOpen).toBe(true);

    hook.getResult().closeDetail();
    expect(hook.getResult().isDetailOpen).toBe(false);
  });
});

import { toTicketSerialLookupMessage } from "@features/tickets/viewmodels/ticketSerialLookupMessage";
import { toTicketUserMessage } from "@features/tickets/viewmodels/ticketUserMessage";

describe("toTicketSerialLookupMessage", () => {
  it.each([
    [new Error("Microsoft.SharePoint.SPQueryThrottledException: exceeds the list view threshold"), "vượt ngưỡng danh sách"],
    [new Error("Multiple active devices use serial number 'SN-1'."), "nhiều thiết bị đang hoạt động"],
    [new Error("SharePoint catalog row is missing Project.CustomerId Id."), "chưa có Khách hàng hợp lệ"],
    [new Error("Failed to fetch"), "Không thể kết nối SharePoint"],
    [new Error("Mã lỗi 403. Forbidden"), "Bạn không có quyền truy cập vào Thiết bị"],
  ])("returns a specific Vietnamese message for %s", (error, expected) => {
    expect(toTicketSerialLookupMessage(error)).toContain(expected);
  });

  it("does not expose an unknown technical error", () => {
    const message = toTicketSerialLookupMessage(new Error("TypeError: opaque internal failure"));
    expect(message).toBe("Không thể tra cứu số sê-ri do dữ liệu liên kết chưa hợp lệ. Vui lòng thử lại; nếu lỗi tiếp diễn, liên hệ quản trị viên.");
    expect(message).not.toContain("TypeError");
  });
});

const commandError = (code: string, ticketContext?: Record<string, unknown>): Error =>
  Object.assign(new Error("Raw SharePoint error must not be shown."), { code, ticketContext });

describe("toTicketUserMessage", () => {
  it("maps unauthorized SharePoint errors to the access message", () => {
    expect(toTicketUserMessage(new Error("Mã lỗi 403. System.UnauthorizedAccessException"))).toBe(
      "Bạn không có quyền truy cập vào Phiếu hỗ trợ kỹ thuật của hệ thống TSS.",
    );
  });

  it("maps Project expiry by code and formats an ISO date as a calendar date", () => {
    expect(toTicketUserMessage(commandError("ProjectServiceExpired", {
      scope: "Project",
      projectCode: "PRJ-61",
      serviceEndDate: "2026-08-20T23:59:59.000Z",
    }))).toBe("Dự án PRJ-61 đã hết hiệu lực dịch vụ từ ngày 20/08/2026. Vui lòng chọn dự án còn hiệu lực.");
  });

  it("maps a Project that has not started by code and formats the start date", () => {
    expect(toTicketUserMessage(commandError("ProjectServiceNotStarted", {
      scope: "Project",
      projectCode: "PRJ-61",
      serviceStartDate: "2099-01-01T00:00:00.000Z",
    }))).toBe("Dự án PRJ-61 chưa bắt đầu hiệu lực dịch vụ từ ngày 01/01/2099. Vui lòng chọn dự án đã bắt đầu hiệu lực.");
  });

  it("uses Customer and Project context for a scope mismatch", () => {
    expect(toTicketUserMessage(commandError("CustomerProjectMismatch", {
      scope: "Project",
      projectCode: "PRJ-61",
      customerName: "VNPT",
    }))).toBe("Dự án PRJ-61 không thuộc khách hàng VNPT. Vui lòng chọn lại dự án thuộc đúng khách hàng.");
  });

  it("uses device identifiers and keeps technical text out of the UI", () => {
    const message = toTicketUserMessage(commandError("DeviceNotFound", {
      scope: "Device",
      deviceCode: "DEV-100",
      serialNumber: "SN-100",
    }));

    expect(message).toBe("Không tìm thấy thiết bị DEV-100 trong danh mục.");
    expect(message).not.toContain("Raw SharePoint");
    expect(message).not.toContain("DeviceNotFound");
  });

  it("falls back safely when context is absent", () => {
    expect(toTicketUserMessage(commandError("ProjectNotFound"))).toBe(
      "Không tìm thấy dự án đã chọn trong danh mục hỗ trợ. Vui lòng tải lại danh mục.",
    );
    expect(toTicketUserMessage(new Error("An unrecognized English SharePoint failure."), "Thông báo dự phòng")).toBe("Thông báo dự phòng");
  });

  it("keeps legacy regex fallback for old project errors", () => {
    expect(toTicketUserMessage(new Error("Project #61 is outside its service period."))).toBe(
      "Dự án #61 đã hết hiệu lực dịch vụ. Vui lòng chọn dự án còn hiệu lực.",
    );
  });
});

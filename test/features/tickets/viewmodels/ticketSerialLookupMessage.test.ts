import { toTicketSerialLookupMessage } from "@features/tickets/viewmodels/ticketSerialLookupMessage";

describe("toTicketSerialLookupMessage", () => {
  it.each([
    [new Error("Microsoft.SharePoint.SPQueryThrottledException: exceeds the list view threshold"), "vượt ngưỡng danh sách"],
    [new Error("Multiple active devices use serial number 'SN-1'."), "nhiều thiết bị đang hoạt động"],
    [new Error("SharePoint catalog row is missing Project.CustomerId Id."), "chưa có Khách hàng hợp lệ"],
    [new Error("Failed to fetch"), "Không thể kết nối SharePoint"],
    [new Error("Mã lỗi 403. Forbidden"), "không có quyền đọc"],
  ])("returns a specific Vietnamese message for %s", (error, expected) => {
    expect(toTicketSerialLookupMessage(error)).toContain(expected);
  });

  it("does not expose an unknown technical error", () => {
    const message = toTicketSerialLookupMessage(new Error("TypeError: opaque internal failure"));
    expect(message).toBe("Không thể tra cứu số sê-ri do dữ liệu liên kết chưa hợp lệ. Vui lòng thử lại; nếu lỗi tiếp diễn, liên hệ quản trị viên.");
    expect(message).not.toContain("TypeError");
  });
});

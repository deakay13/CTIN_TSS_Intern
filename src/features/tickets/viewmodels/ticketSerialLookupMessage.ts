import { formatSupportDataAccessMessage } from "@features/supportCore";

const errorMessage = (error: unknown): string => {
  if (error instanceof Error) return error.message;
  if (error && typeof error === "object" && typeof (error as { message?: unknown }).message === "string") {
    return String((error as { message: string }).message);
  }
  return typeof error === "string" ? error : "";
};

export const toTicketSerialLookupMessage = (error: unknown): string => {
  const message = errorMessage(error);
  if (/SPQueryThrottledException|list view threshold|exceeds the list view threshold/i.test(message)) {
    return "Không thể tra cứu số sê-ri vì truy vấn SharePoint vượt ngưỡng danh sách. Vui lòng thu hẹp từ khóa hoặc liên hệ quản trị viên kiểm tra chỉ mục cột Số sê-ri.";
  }
  if (/quá nhiều khoảng Id rỗng/i.test(message)) {
    return "Danh mục thiết bị quá lớn để lọc số sê-ri an toàn. Vui lòng liên hệ quản trị viên bổ sung chỉ mục hoặc cấu hình tra cứu chuyên dụng.";
  }
  if (/Multiple active devices use serial number/i.test(message)) {
    return "Có nhiều thiết bị đang hoạt động dùng cùng số sê-ri. Vui lòng liên hệ quản trị viên để chuẩn hóa danh mục thiết bị.";
  }
  if (/Project\.CustomerId|missing .*CustomerId/i.test(message)) {
    return "Dự án liên kết với thiết bị chưa có Khách hàng hợp lệ trên SharePoint. Vui lòng liên hệ quản trị viên cập nhật dự án.";
  }
  if (/TSS_(?:DEVICES|PROJECTS)_LIST_TITLE is not configured/i.test(message)) {
    return "Cấu hình danh mục Thiết bị hoặc Dự án chưa đầy đủ. Vui lòng liên hệ quản trị viên hệ thống.";
  }
  if (/Failed to fetch|NetworkError|Load failed|timeout/i.test(message)) {
    return "Không thể kết nối SharePoint để tra cứu số sê-ri. Vui lòng kiểm tra kết nối mạng và thử lại.";
  }
  if (/Mã lỗi 401|Mã lỗi 403|Unauthorized|Forbidden/i.test(message)) {
    return formatSupportDataAccessMessage("Thiết bị");
  }
  return "Không thể tra cứu số sê-ri do dữ liệu liên kết chưa hợp lệ. Vui lòng thử lại; nếu lỗi tiếp diễn, liên hệ quản trị viên.";
};

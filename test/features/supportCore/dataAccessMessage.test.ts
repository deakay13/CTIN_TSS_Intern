import {
  formatSupportDataAccessMessage,
  inferSupportDataResourceName,
  isSupportDataAccessError,
  SUPPORT_DATA_ACCESS_ERROR_MESSAGE,
  toSupportDataAccessMessage,
} from "@features/supportCore";

describe("support data access messages", () => {
  it("recognizes SharePoint 403 errors and hides technical details", () => {
    const error = new Error(
      'Không thể tải dữ liệu danh sách. Mã lỗi 403. {"error":{"code":"System.UnauthorizedAccessException"}}',
    );

    expect(isSupportDataAccessError(error)).toBe(true);
    expect(toSupportDataAccessMessage(error, "Thông báo dự phòng")).toBe(SUPPORT_DATA_ACCESS_ERROR_MESSAGE);
  });

  it("keeps non-access errors unchanged", () => {
    const error = new Error("Không thể tải dữ liệu danh sách. Mã lỗi 500.");

    expect(isSupportDataAccessError(error)).toBe(false);
    expect(toSupportDataAccessMessage(error, "Thông báo dự phòng")).toBe(error.message);
  });

  it("recognizes a bridge error that carries the HTTP status separately", () => {
    expect(toSupportDataAccessMessage({ status: 403, message: "Bridge HTTP 403" }, "Thông báo dự phòng")).toBe(
      SUPPORT_DATA_ACCESS_ERROR_MESSAGE,
    );
  });

  it("recognizes permission-domain errors by code or Vietnamese message", () => {
    expect(isSupportDataAccessError({ code: "FORBIDDEN", message: "Bạn không có quyền xem dữ liệu." })).toBe(true);
    expect(isSupportDataAccessError(new Error("Bạn không có quyền thực hiện thao tác này."))).toBe(true);
  });

  it.each([
    "Yêu cầu tiếp nhận",
    "Phiếu hỗ trợ kỹ thuật",
    "Khách hàng",
    "Thiết bị",
    "Dự án",
    "Kênh tiếp nhận",
    "Chính sách SLA",
    "Liên kết dự án",
    "Lịch chính sách",
    "Chính sách cảnh báo",
    "Sự kiện SLA",
    "Nhập dữ liệu",
    "Biểu mẫu",
    "Mẫu email",
    "Nhân sự TSS",
    "Nhóm và năng lực",
    "Danh mục chuyên môn",
    "Ma trận phân quyền",
    "Phạm vi dữ liệu",
    "Mô phỏng định tuyến",
    "Quy tắc loại trừ email",
    "RMA",
    "Tổng quan & Báo cáo",
    "Tổ chức HTKT",
  ])("includes the category name in the access message: %s", (resourceName) => {
    expect(formatSupportDataAccessMessage(resourceName)).toBe(
      `Bạn không có quyền truy cập vào ${resourceName} của hệ thống TSS.`,
    );
  });

  it.each([
    ["Không thể tải lịch sử SLA.", "Chính sách SLA"],
    ["Không thể tải danh sách mẫu email.", "Mẫu email"],
    ["Không thể tải danh mục chuyên môn.", "Danh mục chuyên môn"],
    ["Không thể tải lịch sử nhập dữ liệu.", "Nhập dữ liệu"],
  ])("infers a resource name from a fallback: %s", (fallback, resourceName) => {
    expect(inferSupportDataResourceName(fallback)).toBe(resourceName);
  });
});

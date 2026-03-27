import {
  buildCodeListTitle,
  buildDetailListTitle,
  ITEMS_PER_PAGE,
  DEFAULT_PROJECT_CODE_STATUS,
  BU_OPTIONS,
} from "../../../../src/features/assignProjectCode/config/constants";

describe("buildCodeListTitle", () => {
  // Kiểm tra helper ghép đúng tên list mã dự án theo năm đầu vào.
  it("nên tạo đúng tên list với năm", () => {
    expect(buildCodeListTitle(2026)).toBe("LST_ProjectCode_2026");
  });

  // Xác minh helper hoạt động ổn định với nhiều giá trị năm khác nhau.
  it("nên hoạt động với năm khác", () => {
    expect(buildCodeListTitle(2025)).toBe("LST_ProjectCode_2025");
    expect(buildCodeListTitle(2027)).toBe("LST_ProjectCode_2027");
  });
});

describe("buildDetailListTitle", () => {
  // Kiểm tra helper ghép đúng tên list chi tiết theo năm và BU.
  it("nên tạo đúng tên list với năm và BU", () => {
    expect(buildDetailListTitle(2026, "BU1")).toBe("LST_Projects_2026_BU1");
  });

  // Xác minh helper hỗ trợ nhiều mã BU mà không đổi format tên list.
  it("nên hoạt động với BU khác nhau", () => {
    expect(buildDetailListTitle(2026, "BU5")).toBe("LST_Projects_2026_BU5");
    expect(buildDetailListTitle(2025, "BU3")).toBe("LST_Projects_2025_BU3");
  });
});

describe("Constants", () => {
  // Kiểm tra số lượng item mỗi trang được giữ đúng theo cấu hình.
  it("ITEMS_PER_PAGE = 10", () => {
    expect(ITEMS_PER_PAGE).toBe(10);
  });

  // Xác minh trạng thái mặc định luôn là Draft.
  it("DEFAULT_PROJECT_CODE_STATUS = Draft", () => {
    expect(DEFAULT_PROJECT_CODE_STATUS).toBe("Draft");
  });

  // Kiểm tra danh sách BU mặc định có đủ 5 lựa chọn chuẩn.
  it("BU_OPTIONS có 5 BU", () => {
    expect(BU_OPTIONS).toHaveLength(5);
    expect(BU_OPTIONS.map((o) => o.value)).toEqual([
      "BU1",
      "BU2",
      "BU3",
      "BU4",
      "BU5",
    ]);
  });

  // Xác minh từng option BU dùng cùng giá trị cho value và label.
  it("BU_OPTIONS mỗi item có value và label giống nhau", () => {
    for (const option of BU_OPTIONS) {
      expect(option.label).toBe(option.value);
    }
  });
});

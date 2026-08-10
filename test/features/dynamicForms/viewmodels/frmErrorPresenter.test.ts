import { presentFrmError } from "@features/dynamicForms/viewmodels/frmErrorPresenter";

describe("frmErrorPresenter", () => {
  it("replaces internal contract terms in business validation messages", () => {
    expect(presentFrmError(
      new Error("TemplateCode là bắt buộc. Phạm vi Project yêu cầu ScopeValueKey."),
      "Không thể lưu.",
    )).toBe("Mã biểu mẫu là bắt buộc. Phạm vi Dự án yêu cầu giá trị phạm vi.");
  });

  it("does not expose technical request details", () => {
    expect(presentFrmError(
      new Error("Fetch failed at https://tenant.sharepoint.com/_api/web"),
      "Không thể tải dữ liệu. Vui lòng thử lại.",
    )).toBe("Không thể tải dữ liệu. Vui lòng thử lại.");
  });
});


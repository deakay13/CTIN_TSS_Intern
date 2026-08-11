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

  it("translates FRM contract field names and workflow terms", () => {
    expect(presentFrmError(
      new Error("FieldCode và DisplayOrder không hợp lệ. Action, Scope, Priority và Effective period bị conflict khi Publish Template."),
      "Không thể lưu.",
    )).toBe(
      "Mã trường và Thứ tự hiển thị không hợp lệ. Giai đoạn xử lý, Phạm vi, Độ ưu tiên và Thời gian hiệu lực bị conflict khi phát hành Biểu mẫu.",
    );
  });
});


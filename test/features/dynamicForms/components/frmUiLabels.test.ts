import {
  getEmailTemplateTypeLabel,
  getFormActionLabel,
  getFormFieldTypeLabel,
  getFormScopeLabel,
  getFormTemplateVersionLabel,
  getTemplateStatusLabel,
} from "@features/dynamicForms/components/frmUiLabels";

describe("FRM Vietnamese UI labels", () => {
  it("keeps domain values stable while presenting Vietnamese labels", () => {
    expect(getFormActionLabel("Close")).toBe("Đóng yêu cầu");
    expect(getFormScopeLabel("Severity")).toBe("Mức độ nghiêm trọng");
    expect(getTemplateStatusLabel("Published")).toBe("Đã phát hành");
    expect(getFormFieldTypeLabel("MultipleLines")).toBe("Nhiều dòng");
    expect(getEmailTemplateTypeLabel("Acknowledgement")).toBe(
      "Xác nhận tiếp nhận",
    );
  });

  it("distinguishes unreleased Drafts from published business versions", () => {
    expect(getFormTemplateVersionLabel({ status: "Draft", version: 0 }))
      .toBe("Chưa phát hành");
    expect(getFormTemplateVersionLabel({ status: "Draft", version: 2 }))
      .toBe("Bản nháp từ v2");
    expect(getFormTemplateVersionLabel({ status: "Published", version: 1 }))
      .toBe("v1");
  });
});

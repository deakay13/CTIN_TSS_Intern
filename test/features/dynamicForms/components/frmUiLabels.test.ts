import {
  getEmailTemplateTypeLabel,
  getFormActionLabel,
  getFormFieldTypeLabel,
  getFormScopeLabel,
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
});

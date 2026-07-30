import { act } from "react-test-renderer";
import type { IFormFieldDefinition } from "@features/dynamicForms/models/formField";
import type { IFormTemplateVersion } from "@features/dynamicForms/models/formTemplate";
import type FieldDefinitionService from "@features/dynamicForms/services/FieldDefinitionService";
import type FormTemplateLifecycleService from "@features/dynamicForms/services/FormTemplateLifecycleService";
import { useFormTemplateDesignerVM } from "@features/dynamicForms/viewmodels/useFormTemplateDesignerVM";
import { renderHook } from "../../../helpers/renderHook";

const DRAFT: IFormTemplateVersion = {
  templateCode: "CLOSE-DEFAULT",
  name: "Đóng yêu cầu",
  action: "Close",
  scope: { type: "Default" },
  priority: 100,
  version: 1,
  status: "Draft",
};

const FIELDS: readonly IFormFieldDefinition[] = [{
  fieldCode: "RootCause",
  label: "Nguyên nhân",
  type: "MultipleLines",
  required: true,
  displayOrder: 1,
}];

describe("useFormTemplateDesignerVM publish flow", () => {
  it("retains the confirmation state and Draft when publish fails", async () => {
    const fieldService = {
      getFields: jest.fn(async () => FIELDS),
      saveFields: jest.fn(async () => FIELDS),
      validateFields: jest.fn(() => []),
    } as unknown as FieldDefinitionService;
    const lifecycleService = {
      canCreateIndependentVersions: true,
      get: jest.fn(async () => DRAFT),
      getDraftFindings: jest.fn(() => []),
      getPublishFindings: jest.fn(() => []),
      updateExistingDraft: jest.fn(async () => DRAFT),
      publish: jest.fn(async () => {
        throw new Error("Fetch failed at https://tenant.sharepoint.com");
      }),
    } as unknown as FormTemplateLifecycleService;
    const hook = await renderHook(
      () => useFormTemplateDesignerVM({
        templateCode: DRAFT.templateCode,
        version: DRAFT.version,
        fieldService,
        lifecycleService,
      }),
      {},
    );

    act(() => {
      hook.getResult().requestPublish();
    });
    expect(hook.getResult().publishOpen).toBe(true);

    await act(async () => {
      await hook.getResult().publish();
    });
    expect(hook.getResult().publishOpen).toBe(true);
    expect(hook.getResult().template?.status).toBe("Draft");
    expect(hook.getResult().mutationError)
      .toBe("Không thể phát hành mẫu. Bản nháp vẫn được giữ nguyên.");
    hook.unmount();
  });
});

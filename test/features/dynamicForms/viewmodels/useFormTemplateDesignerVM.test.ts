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
  it("normalizes duplicate persisted display orders and marks the repair for saving", async () => {
    const duplicatedOrders: readonly IFormFieldDefinition[] = [
      { ...FIELDS[0], displayOrder: 1 },
      {
        fieldCode: "Resolution",
        label: "Giải pháp",
        type: "Choice",
        required: false,
        displayOrder: 1,
        choices: ["Đã hoàn thành", "Chưa hoàn thành"],
      },
    ];
    const fieldService = {
      getCurrentFields: jest.fn(async () => duplicatedOrders),
    } as unknown as FieldDefinitionService;
    const lifecycleService = {
      getCurrent: jest.fn(async () => DRAFT),
      getDraftFindings: jest.fn(() => []),
      getPublishFindings: jest.fn((_draft, fields: readonly IFormFieldDefinition[]) =>
        fields.map((field) => field.displayOrder).join(",") === "1,2" ? [] : [{
          code: "INVALID_FIELD_DEFINITION_1",
          severity: "blocking" as const,
          message: "Thứ tự hiển thị bị trùng.",
        }]),
      canStartPublish: jest.fn(() => true),
      canPublish: jest.fn((_draft, fields: readonly IFormFieldDefinition[]) =>
        fields.map((field) => field.displayOrder).join(",") === "1,2"),
      canArchive: jest.fn(() => false),
    } as unknown as FormTemplateLifecycleService;

    const hook = await renderHook(
      () => useFormTemplateDesignerVM({
        templateCode: DRAFT.templateCode,
        fieldService,
        lifecycleService,
      }),
      {},
    );

    expect(hook.getResult().fields.map((field) => field.displayOrder))
      .toEqual([1, 2]);
    expect(hook.getResult().isDirty).toBe(true);
    expect(hook.getResult().canPublish).toBe(true);
    expect(hook.getResult().publishFindings).toEqual([]);
    hook.unmount();
  });

  it("reenables publish after a Choice field receives its first option", async () => {
    const choiceWithoutOptions: readonly IFormFieldDefinition[] = [{
      fieldCode: "Category",
      label: "Phân loại",
      type: "Choice",
      required: false,
      displayOrder: 1,
      choices: [],
      validation: { minLength: 10, maxLength: 1, pattern: "[" },
    }];
    const fieldService = {
      getCurrentFields: jest.fn(async () => choiceWithoutOptions),
    } as unknown as FieldDefinitionService;
    const lifecycleService = {
      getCurrent: jest.fn(async () => DRAFT),
      getDraftFindings: jest.fn(() => []),
      canStartPublish: jest.fn(() => true),
      canPublish: jest.fn((_draft: IFormTemplateVersion | undefined, fields: readonly IFormFieldDefinition[]) =>
        Boolean(fields[0]?.choices?.length)),
      canArchive: jest.fn(() => false),
    } as unknown as FormTemplateLifecycleService;
    const hook = await renderHook(
      () => useFormTemplateDesignerVM({
        templateCode: DRAFT.templateCode,
        fieldService,
        lifecycleService,
      }),
      {},
    );

    expect(hook.getResult().canStartPublish).toBe(true);
    expect(hook.getResult().canPublish).toBe(false);

    act(() => {
      hook.getResult().setFields([{
        ...choiceWithoutOptions[0],
        choices: ["Sự cố"],
        validation: undefined,
      }]);
    });

    expect(hook.getResult().canPublish).toBe(true);
    hook.unmount();
  });

  it("saves the latest field collection even before React has rendered that state", async () => {
    const latestFields: readonly IFormFieldDefinition[] = [
      ...FIELDS,
      {
        fieldCode: "AffectedChannels",
        label: "Kênh bị ảnh hưởng",
        type: "MultiChoice",
        required: true,
        displayOrder: 2,
        choices: ["Portal", "Email"],
      },
    ];
    const fieldService = {
      getCurrentFields: jest.fn(async () => FIELDS),
      saveFields: jest.fn(async () => latestFields),
      validateFields: jest.fn(() => []),
    } as unknown as FieldDefinitionService;
    const lifecycleService = {
      getCurrent: jest.fn(async () => DRAFT),
      getDraftFindings: jest.fn(() => []),
      getPublishFindings: jest.fn(() => []),
      getPublishFindingsAsync: jest.fn(async () => []),
      updateExistingDraft: jest.fn(async () => DRAFT),
    } as unknown as FormTemplateLifecycleService;
    const hook = await renderHook(
      () => useFormTemplateDesignerVM({
        templateCode: DRAFT.templateCode,
        fieldService,
        lifecycleService,
      }),
      {},
    );

    act(() => {
      hook.getResult().setFields(latestFields);
    });
    expect(hook.getResult().isDirty).toBe(true);

    await act(async () => {
      await hook.getResult().saveFields();
    });

    expect(hook.getResult().isDirty).toBe(false);
    expect((fieldService.saveFields as jest.Mock).mock.calls[0][2])
      .toEqual(latestFields);
    hook.unmount();
  });

  it("keeps a field-save failure in UI state without rejecting the page command", async () => {
    const fieldService = {
      getCurrentFields: jest.fn(async () => FIELDS),
      saveFields: jest.fn(async () => {
        throw new Error("Invalid field configuration.");
      }),
      validateFields: jest.fn(() => []),
    } as unknown as FieldDefinitionService;
    const lifecycleService = {
      getCurrent: jest.fn(async () => DRAFT),
      getDraftFindings: jest.fn(() => []),
      getPublishFindings: jest.fn(() => []),
      updateExistingDraft: jest.fn(async () => DRAFT),
    } as unknown as FormTemplateLifecycleService;
    const hook = await renderHook(
      () => useFormTemplateDesignerVM({
        templateCode: DRAFT.templateCode,
        fieldService,
        lifecycleService,
      }),
      {},
    );

    act(() => {
      hook.getResult().setFields([
        ...FIELDS,
        {
          fieldCode: "UnsavedField",
          label: "Unsaved field",
          type: "SingleLine",
          required: false,
          displayOrder: 2,
        },
      ]);
    });

    await act(async () => {
      await expect(hook.getResult().saveFields()).resolves.toBe(false);
    });

    expect(hook.getResult().mutationError)
      .toBe("Invalid field configuration.");
    expect(hook.getResult().isDirty).toBe(true);
    act(() => hook.unmount());
  });

  it("retains the confirmation state and Draft when publish fails", async () => {
    const fieldService = {
      getCurrentFields: jest.fn(async () => FIELDS),
      saveFields: jest.fn(async () => FIELDS),
      validateFields: jest.fn(() => []),
    } as unknown as FieldDefinitionService;
    const lifecycleService = {
      getCurrent: jest.fn(async () => DRAFT),
      getDraftFindings: jest.fn(() => []),
      getPublishFindings: jest.fn(() => []),
      getPublishFindingsAsync: jest.fn(async () => []),
      updateExistingDraft: jest.fn(async () => DRAFT),
      publish: jest.fn(async () => {
        throw new Error("Fetch failed at https://tenant.sharepoint.com");
      }),
    } as unknown as FormTemplateLifecycleService;
    const hook = await renderHook(
      () => useFormTemplateDesignerVM({
        templateCode: DRAFT.templateCode,
        fieldService,
        lifecycleService,
      }),
      {},
    );

    await act(async () => {
      await hook.getResult().requestPublish();
    });
    expect(hook.getResult().publishOpen).toBe(true);

    await act(async () => {
      await expect(hook.getResult().publish()).resolves.toBe(false);
    });
    expect(hook.getResult().publishOpen).toBe(true);
    expect(hook.getResult().template?.status).toBe("Draft");
    expect(hook.getResult().mutationError)
      .toBe("Không thể phát hành biểu mẫu. Bản nháp vẫn được giữ nguyên.");
    hook.unmount();
  });

  it("returns success after publish and updates the authoritative template", async () => {
    const published = { ...DRAFT, status: "Published" as const, version: 2 };
    const fieldService = {
      getCurrentFields: jest.fn(async () => FIELDS),
      saveFields: jest.fn(async () => FIELDS),
    } as unknown as FieldDefinitionService;
    const lifecycleService = {
      getCurrent: jest.fn(async () => DRAFT),
      getDraftFindings: jest.fn(() => []),
      canPublish: jest.fn(() => true),
      canArchive: jest.fn(() => false),
      updateExistingDraft: jest.fn(async () => DRAFT),
      publish: jest.fn(async () => published),
    } as unknown as FormTemplateLifecycleService;
    const hook = await renderHook(
      () => useFormTemplateDesignerVM({
        templateCode: DRAFT.templateCode,
        fieldService,
        lifecycleService,
      }),
      {},
    );

    await act(async () => {
      await expect(hook.getResult().publish()).resolves.toBe(true);
    });

    expect(hook.getResult().template).toEqual(published);
    expect(hook.getResult().publishOpen).toBe(false);
    hook.unmount();
  });

  it("updates the current screen immediately after reopening as Draft", async () => {
    const published = { ...DRAFT, status: "Published" as const };
    const reopened = { ...DRAFT, status: "Draft" as const };
    const fieldService = {
      getCurrentFields: jest.fn(async () => FIELDS),
    } as unknown as FieldDefinitionService;
    const lifecycleService = {
      getCurrent: jest.fn(async () => published),
      getDraftFindings: jest.fn(() => []),
      canPublish: jest.fn(() => false),
      canArchive: jest.fn(() => true),
      reopenAsDraft: jest.fn(async () => reopened),
    } as unknown as FormTemplateLifecycleService;
    const hook = await renderHook(
      () => useFormTemplateDesignerVM({
        templateCode: DRAFT.templateCode,
        fieldService,
        lifecycleService,
      }),
      {},
    );

    await act(async () => {
      await hook.getResult().reopenAsDraft();
    });

    expect(hook.getResult().template?.status).toBe("Draft");
    expect(hook.getResult().isDirty).toBe(false);
    hook.unmount();
  });
});

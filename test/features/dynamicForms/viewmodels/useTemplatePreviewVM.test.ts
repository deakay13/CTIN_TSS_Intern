import { act } from "react-test-renderer";
import type { IResolvedRuntimeForm } from "@features/dynamicForms/models/runtimeForm";
import TemplatePreviewService from "@features/dynamicForms/services/TemplatePreviewService";
import { useTemplatePreviewVM } from "@features/dynamicForms/viewmodels/useTemplatePreviewVM";
import { renderHook } from "../../../helpers/renderHook";

describe("useTemplatePreviewVM", () => {
  const service = new TemplatePreviewService();
  const form: IResolvedRuntimeForm = {
    template: {
      templateCode: "T01",
      version: 1,
      name: "Mẫu thử",
      action: "Close",
      priority: 100,
      status: "Draft",
      scope: { type: "Default" },
    },
    fields: [
      {
        fieldCode: "Field1",
        label: "Họ và tên",
        type: "SingleLine",
        required: true,
        displayOrder: 1,
      },
      {
        fieldCode: "Field2",
        label: "Email",
        type: "SingleLine",
        required: false,
        defaultValue: "test@ctin.vn",
        displayOrder: 2,
      },
      {
        fieldCode: "Field3",
        label: "Đồng ý",
        type: "YesNo",
        required: true,
        displayOrder: 3,
      },
    ],
  };

  it("populates initial answers with defaultValue from field definitions", async () => {
    const hook = await renderHook(
      () => useTemplatePreviewVM(service, form),
      {},
    );

    expect(hook.getResult().answers).toEqual({
      Field2: "test@ctin.vn",
      Field3: false,
    });
    expect(hook.getResult().findings).toEqual([]);
    expect(hook.getResult().hasSubmitted).toBe(false);
    expect(hook.getResult().allFindings).toHaveLength(1); // Field1 is required but empty
    hook.unmount();
  });

  it("shows validation error for a field once it is touched via markTouched/onBlur or modified", async () => {
    const hook = await renderHook(
      () => useTemplatePreviewVM(service, form),
      {},
    );

    expect(hook.getResult().findings).toEqual([]);

    act(() => {
      hook.getResult().markTouched("Field1");
    });

    expect(hook.getResult().findings).toHaveLength(1);
    expect(hook.getResult().findings[0].fieldCode).toBe("Field1");

    act(() => {
      hook.getResult().setAnswer("Field1", "Nguyễn Văn A" as never);
    });

    expect(hook.getResult().findings).toHaveLength(0);
    hook.unmount();
  });

  it("reveals all findings when validateAll is invoked", async () => {
    const hook = await renderHook(
      () => useTemplatePreviewVM(service, form),
      {},
    );

    expect(hook.getResult().findings).toEqual([]);

    act(() => {
      const isValid = hook.getResult().validateAll();
      expect(isValid).toBe(false);
    });

    expect(hook.getResult().hasSubmitted).toBe(true);
    expect(hook.getResult().findings).toHaveLength(1);
    expect(hook.getResult().findings[0].fieldCode).toBe("Field1");
    hook.unmount();
  });
});

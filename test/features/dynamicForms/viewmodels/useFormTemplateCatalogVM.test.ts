import { act } from "react-test-renderer";
import type { IFormTemplateVersion } from "@features/dynamicForms/models/formTemplate";
import type FormTemplateLifecycleService from "@features/dynamicForms/services/FormTemplateLifecycleService";
import { useFormTemplateCatalogVM } from "@features/dynamicForms/viewmodels/useFormTemplateCatalogVM";
import { renderHook } from "../../../helpers/renderHook";

const DRAFT: IFormTemplateVersion = {
  templateCode: "",
  name: "",
  action: "Close",
  scope: { type: "Project" },
  priority: 100,
  version: 1,
  status: "Draft",
};

describe("useFormTemplateCatalogVM", () => {
  it("owns Draft mutation feedback and presents business terms to the UI", async () => {
    const list = jest.fn(async () => []);
    const saveDraft = jest.fn(async () => {
      throw new Error("TemplateCode là bắt buộc. Phạm vi Project yêu cầu ScopeValueKey.");
    });
    const service = { list, saveDraft } as unknown as FormTemplateLifecycleService;
    const hook = await renderHook(
      () => useFormTemplateCatalogVM({ service }),
      {},
    );

    let saved: IFormTemplateVersion | undefined;
    await act(async () => {
      saved = await hook.getResult().createDraft(DRAFT);
    });

    expect(saved).toBeUndefined();
    expect(hook.getResult().mutationError)
      .toBe("Mã mẫu là bắt buộc. Phạm vi Dự án yêu cầu giá trị phạm vi.");
    expect(hook.getResult().isSaving).toBe(false);

    act(() => {
      hook.getResult().dismissMutationError();
    });
    expect(hook.getResult().mutationError).toBeUndefined();
    hook.unmount();
  });
});


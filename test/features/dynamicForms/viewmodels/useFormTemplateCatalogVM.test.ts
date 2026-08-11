import { act } from "react-test-renderer";
import type {
  IFormTemplateDraftInput,
  IFormTemplateVersion,
} from "@features/dynamicForms/models/formTemplate";
import type FormTemplateLifecycleService from "@features/dynamicForms/services/FormTemplateLifecycleService";
import { useFormTemplateCatalogVM } from "@features/dynamicForms/viewmodels/useFormTemplateCatalogVM";
import { renderHook } from "../../../helpers/renderHook";

const DRAFT: IFormTemplateDraftInput = {
  templateCode: "",
  name: "",
  action: "Close",
  scope: { type: "Project" },
  priority: 100,
};

describe("useFormTemplateCatalogVM", () => {
  it("owns Draft mutation feedback and presents business terms to the UI", async () => {
    const list = jest.fn(async () => []);
    const getCreateFamilyFindingsAsync = jest.fn(async () => []);
    const createNewFamily = jest.fn(async () => {
      throw new Error("TemplateCode là bắt buộc. Phạm vi Project yêu cầu ScopeValueKey.");
    });
    const service = {
      createNewFamily,
      getCreateFamilyFindingsAsync,
      list,
    } as unknown as FormTemplateLifecycleService;
    const hook = await renderHook(
      () => useFormTemplateCatalogVM({ service }),
      {},
    );

    expect(hook.getResult().pageSize).toBe(10);

    let saved: IFormTemplateVersion | undefined;
    await act(async () => {
      saved = await hook.getResult().createFamily(DRAFT);
    });

    expect(saved).toBeUndefined();
    expect(hook.getResult().mutationError)
      .toBe("Mã biểu mẫu là bắt buộc. Phạm vi Dự án yêu cầu giá trị phạm vi.");
    expect(hook.getResult().isSaving).toBe(false);

    act(() => {
      hook.getResult().dismissMutationError();
    });
    expect(hook.getResult().mutationError).toBeUndefined();
    hook.unmount();
  });
});

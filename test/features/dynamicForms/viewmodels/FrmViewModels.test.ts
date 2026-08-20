import { act } from "react-test-renderer";
import { presentFrmError } from "@features/dynamicForms/viewmodels/frmErrorPresenter";
import type { IFormTemplateDraftInput, IFormTemplateVersion } from "@features/dynamicForms/models/formTemplate";
import type FormTemplateLifecycleService from "@features/dynamicForms/services/FormTemplateLifecycleService";
import { useFormTemplateCatalogVM } from "@features/dynamicForms/viewmodels/useFormTemplateCatalogVM";
import type { IResolvedRuntimeForm } from "@features/dynamicForms/models/runtimeForm";
import TemplatePreviewService from "@features/dynamicForms/services/TemplatePreviewService";
import { useTemplatePreviewVM } from "@features/dynamicForms/viewmodels/useTemplatePreviewVM";
import { renderHook } from "../../../helpers/renderHook";

describe("DynamicForms - ViewModels Suite", () => {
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
      )).toBe("Mã trường và Thứ tự hiển thị không hợp lệ. Giai đoạn xử lý, Phạm vi, Độ ưu tiên và Thời gian hiệu lực bị conflict khi phát hành Biểu mẫu.");
    });
  });

  describe("useFormTemplateCatalogVM", () => {
    const DRAFT: IFormTemplateDraftInput = {
      templateCode: "",
      name: "",
      action: "Close",
      scope: { type: "Project" },
      priority: 100,
    };

    it("owns Draft mutation feedback and presents business terms to the UI", async () => {
      const list = jest.fn(async () => []);
      const getCreateFamilyFindingsAsync = jest.fn(async () => []);
      const createNewFamily = jest.fn(async () => {
        throw new Error("TemplateCode là bắt buộc. Phạm vi Project yêu cầu ScopeValueKey.");
      });
      const service = {
        canArchive: jest.fn(() => false),
        canManageTemplate: jest.fn(() => false),
        canManageTemplates: jest.fn(() => false),
        canPublishTemplates: jest.fn(() => false),
        createNewFamily,
        getCreateFamilyFindingsAsync,
        list,
      } as unknown as FormTemplateLifecycleService;
      const hook = await renderHook(() => useFormTemplateCatalogVM({ service }), {});

      expect(hook.getResult().pageSize).toBe(10);

      let saved: IFormTemplateVersion | undefined;
      await act(async () => {
        saved = await hook.getResult().createFamily(DRAFT);
      });

      expect(saved).toBeUndefined();
      expect(hook.getResult().mutationError).toBe("Mã biểu mẫu là bắt buộc. Phạm vi Dự án yêu cầu giá trị phạm vi.");
      expect(hook.getResult().isSaving).toBe(false);

      act(() => {
        hook.getResult().dismissMutationError();
      });
      expect(hook.getResult().mutationError).toBeUndefined();
      hook.unmount();
    });
  });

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
        { fieldCode: "Field1", label: "Họ và tên", type: "SingleLine", required: true, displayOrder: 1 },
        { fieldCode: "Field2", label: "Email", type: "SingleLine", required: false, defaultValue: "test@ctin.vn", displayOrder: 2 },
        { fieldCode: "Field3", label: "Đồng ý", type: "YesNo", required: true, displayOrder: 3 },
      ],
    };

    it("populates initial answers with defaultValue from field definitions", async () => {
      const hook = await renderHook(() => useTemplatePreviewVM(service, form), {});

      expect(hook.getResult().answers).toEqual({ Field2: "test@ctin.vn", Field3: false });
      expect(hook.getResult().findings).toEqual([]);
      expect(hook.getResult().hasSubmitted).toBe(false);
      expect(hook.getResult().allFindings).toHaveLength(1);
      hook.unmount();
    });

    it("shows validation error for a field once it is touched via markTouched/onBlur or modified", async () => {
      const hook = await renderHook(() => useTemplatePreviewVM(service, form), {});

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
      const hook = await renderHook(() => useTemplatePreviewVM(service, form), {});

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
});

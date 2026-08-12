import { act } from "react-test-renderer";
import type { IEmailTemplate } from "@features/dynamicForms/models/emailTemplate";
import type EmailTemplateService from "@features/dynamicForms/services/EmailTemplateService";
import TemplatePreviewService from "@features/dynamicForms/services/TemplatePreviewService";
import { useEmailTemplateVM } from "@features/dynamicForms/viewmodels/useEmailTemplateVM";
import { renderHook } from "../../../helpers/renderHook";

const PUBLISHED: IEmailTemplate = {
  id: 7,
  name: "Xác nhận tiếp nhận",
  templateType: "Acknowledgement",
  status: "Published",
  scope: { type: "Default" },
  priority: 100,
  subject: "Đã nhận {{TicketNumber}}",
  body: "{{Summary}}",
};
const SAMPLE_VALUES = { TicketNumber: "TSS-001" } as const;
const EMPTY_VALUES = {} as const;

const createService = (overrides: Partial<EmailTemplateService> = {}) => {
  const getDraftFindings = overrides.getDraftFindings || jest.fn(() => []);
  return {
    list: jest.fn(async () => [PUBLISHED]),
    canPublish: jest.fn(() => false),
    canArchive: jest.fn(() => false),
    getDraftFindings,
    validateDraft: jest.fn(async (template: IEmailTemplate) =>
      getDraftFindings(template)),
    saveDraft: jest.fn(async (template: IEmailTemplate) => template),
    ...overrides,
  } as unknown as EmailTemplateService;
};

describe("useEmailTemplateVM", () => {
  it("starts a local Draft without inventing an Email version", async () => {
    const service = createService();
    const hook = await renderHook(
      () => useEmailTemplateVM({
        service,
        previewService: new TemplatePreviewService(),
        sampleValues: SAMPLE_VALUES,
      }),
      {},
    );

    await act(async () => {
      await hook.getResult().startDraft("Thông báo đóng", "Closure");
    });
    expect(hook.getResult().selected).toEqual(expect.objectContaining({
      templateType: "Closure",
      name: "Thông báo đóng",
      status: "Draft",
      subject: "",
      body: "",
    }));
    expect(hook.getResult().selected).not.toHaveProperty("version");
    hook.unmount();
  });

  it("keeps the current selection and reports a conflict for an existing Email identity", async () => {
    const service = createService();
    const hook = await renderHook(
      () => useEmailTemplateVM({
        service,
        previewService: new TemplatePreviewService(),
        sampleValues: SAMPLE_VALUES,
      }),
      {},
    );

    await act(async () => {
      await hook.getResult().startDraft("Tên khác", "Acknowledgement", { type: "Default" });
    });

    expect(hook.getResult().selected).toEqual(PUBLISHED);
    expect(hook.getResult().mutationError).toContain(PUBLISHED.name);
    hook.unmount();
  });

  it("locks the composite identity after a Draft has a SharePoint ID", async () => {
    const persistedDraft: IEmailTemplate = { ...PUBLISHED, status: "Draft" };
    const service = createService({ list: jest.fn(async () => [persistedDraft]) });
    const hook = await renderHook(
      () => useEmailTemplateVM({
        service,
        previewService: new TemplatePreviewService(),
        sampleValues: SAMPLE_VALUES,
      }),
      {},
    );

    expect(hook.getResult().isPersisted).toBe(true);
    expect(hook.getResult().canEditIdentity).toBe(false);
    expect(hook.getResult().isDirty).toBe(false);
    act(() => hook.getResult().updateSelected({
      templateType: "Closure",
      scope: { type: "Customer", valueKey: "CUS-001" },
      name: "Tên mới",
    }));
    expect(hook.getResult().selected).toEqual(expect.objectContaining({
      name: "Tên mới",
      templateType: "Acknowledgement",
      scope: { type: "Default" },
    }));
    expect(hook.getResult().isDirty).toBe(true);
    await act(async () => {
      await hook.getResult().save();
    });
    expect(hook.getResult().isDirty).toBe(false);
    hook.unmount();
  });

  it("requires Ticket sample values before previewing", async () => {
    const service = createService();
    const hook = await renderHook(
      () => useEmailTemplateVM({
        service,
        previewService: new TemplatePreviewService(),
        sampleValues: EMPTY_VALUES,
      }),
      {},
    );

    expect(hook.getResult().canPreview).toBe(false);
    expect(hook.getResult().previewSelected()).toBeUndefined();
    hook.unmount();
  });

  it("saves a new Draft before publishing its SharePoint identity", async () => {
    const saveDraft = jest.fn(async (template: IEmailTemplate) => template);
    const publish = jest.fn(async (identity: { templateType: string; scope: IEmailTemplate["scope"] }) => ({
      id: 9,
      name: "Xác nhận tiếp nhận mới",
      templateType: identity.templateType as IEmailTemplate["templateType"],
      status: "Published" as const,
      scope: identity.scope,
      priority: 100,
      subject: "Published subject",
      body: "Published body",
    }));
    const service = createService({
      list: jest.fn(async () => []),
      saveDraft,
      publish,
      validateDraft: jest.fn(async () => []),
    });
    const hook = await renderHook(
      () => useEmailTemplateVM({
        service,
        previewService: new TemplatePreviewService(),
        sampleValues: SAMPLE_VALUES,
      }),
      {},
    );

    await act(async () => {
      await hook.getResult().startDraft("Xác nhận tiếp nhận mới", "Acknowledgement", { type: "Default" });
      hook.getResult().updateSelected({
        subject: "New acknowledgement",
        body: "{{Summary}}",
      });
    });
    await act(async () => {
      await expect(hook.getResult().publish()).resolves.toBe(true);
    });

    expect(saveDraft).toHaveBeenCalledWith(expect.objectContaining({
      templateType: "Acknowledgement",
      status: "Draft",
      subject: "New acknowledgement",
    }));
    expect(publish).toHaveBeenCalledWith({
      templateType: "Acknowledgement",
      scope: { type: "Default" },
    });
    hook.unmount();
  });

  it("does not crash a read-only host when its service contract has no archive capability", async () => {
    const service = createService({
      canArchive: undefined as unknown as EmailTemplateService["canArchive"],
    });
    const hook = await renderHook(
      () => useEmailTemplateVM({
        service,
        previewService: new TemplatePreviewService(),
        sampleValues: SAMPLE_VALUES,
      }),
      {},
    );

    expect(hook.getResult().canArchive).toBe(false);
    hook.unmount();
  });

  it("keeps validation findings local and does not call persistence", async () => {
    const saveDraft = jest.fn(async (template: IEmailTemplate) => template);
    const service = createService({
      saveDraft,
      getDraftFindings: jest.fn(() => [{
        code: "EMAIL_SUBJECT_REQUIRED",
        severity: "blocking" as const,
        message: "Nhập tiêu đề email.",
        fieldCode: "Subject",
      }]),
    });
    const hook = await renderHook(
      () => useEmailTemplateVM({
        service,
        previewService: new TemplatePreviewService(),
        sampleValues: EMPTY_VALUES,
      }),
      {},
    );
    await act(async () => {
      await hook.getResult().startDraft("Thông báo đóng", "Closure");
      await hook.getResult().save();
    });
    expect(saveDraft).not.toHaveBeenCalled();
    expect(hook.getResult().findings).toEqual([
      expect.objectContaining({ fieldCode: "Subject" }),
    ]);
    expect(hook.getResult().mutationError).toBeUndefined();
    hook.unmount();
  });

  it("uses asynchronous scope-catalog findings to block persistence inline", async () => {
    const saveDraft = jest.fn(async (template: IEmailTemplate) => template);
    const service = createService({
      saveDraft,
      validateDraft: jest.fn(async () => [{
        code: "EMAIL_SCOPE_VALUE_INACTIVE",
        severity: "blocking" as const,
        message: "Giá trị phạm vi không tồn tại hoặc không còn hoạt động.",
        fieldCode: "ScopeValueKey",
      }]),
    });
    const hook = await renderHook(
      () => useEmailTemplateVM({
        service,
        previewService: new TemplatePreviewService(),
        sampleValues: EMPTY_VALUES,
      }),
      {},
    );

    await act(async () => {
      await hook.getResult().startDraft("Thông báo đóng dự án", "Closure", {
        type: "Project",
        valueKey: "UNKNOWN-PROJECT",
      });
      await hook.getResult().save();
    });

    expect(saveDraft).not.toHaveBeenCalled();
    expect(hook.getResult().findings).toEqual([
      expect.objectContaining({ fieldCode: "ScopeValueKey" }),
    ]);
    hook.unmount();
  });
});

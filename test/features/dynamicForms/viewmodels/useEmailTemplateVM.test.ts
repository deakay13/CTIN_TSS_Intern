import { act } from "react-test-renderer";
import type { IEmailTemplate } from "@features/dynamicForms/models/emailTemplate";
import type EmailTemplateService from "@features/dynamicForms/services/EmailTemplateService";
import TemplatePreviewService from "@features/dynamicForms/services/TemplatePreviewService";
import { useEmailTemplateVM } from "@features/dynamicForms/viewmodels/useEmailTemplateVM";
import { renderHook } from "../../../helpers/renderHook";

const PUBLISHED: IEmailTemplate = {
  templateType: "Acknowledgement",
  status: "Published",
  scope: { type: "Default" },
  priority: 100,
  subject: "Đã nhận {{TicketNumber}}",
  body: "{{Summary}}",
};
const SAMPLE_VALUES = { TicketNumber: "TSS-001" } as const;
const EMPTY_VALUES = {} as const;

const createService = (overrides: Partial<EmailTemplateService> = {}) => ({
  list: jest.fn(async () => [PUBLISHED]),
  canPublish: jest.fn(() => false),
  canArchive: jest.fn(() => false),
  getDraftFindings: jest.fn(() => []),
  saveDraft: jest.fn(async (template: IEmailTemplate) => template),
  ...overrides,
}) as unknown as EmailTemplateService;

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
      await hook.getResult().startDraft("Closure");
    });
    expect(hook.getResult().selected).toEqual(expect.objectContaining({
      templateType: "Closure",
      status: "Draft",
      subject: "",
      body: "",
    }));
    expect(hook.getResult().selected).not.toHaveProperty("version");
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
      await hook.getResult().startDraft("Closure");
      await hook.getResult().save();
    });
    expect(saveDraft).not.toHaveBeenCalled();
    expect(hook.getResult().findings).toEqual([
      expect.objectContaining({ fieldCode: "Subject" }),
    ]);
    expect(hook.getResult().mutationError).toBeUndefined();
    hook.unmount();
  });
});

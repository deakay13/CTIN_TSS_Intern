import { act } from "react-test-renderer";
import type { IEmailTemplateVersion } from "@features/dynamicForms/models/emailTemplate";
import type EmailTemplateService from "@features/dynamicForms/services/EmailTemplateService";
import TemplatePreviewService from "@features/dynamicForms/services/TemplatePreviewService";
import { useEmailTemplateVM } from "@features/dynamicForms/viewmodels/useEmailTemplateVM";
import { renderHook } from "../../../helpers/renderHook";

const PUBLISHED: IEmailTemplateVersion = {
  templateType: "Acknowledgement",
  version: 1,
  status: "Published",
  scope: { type: "Default" },
  priority: 100,
  subject: "Đã nhận {{TicketNumber}}",
  body: "{{Summary}}",
};

describe("useEmailTemplateVM", () => {
  it("starts version 1 locally for a new type and clones an existing type", async () => {
    const createNextDraft = jest.fn(async () => ({
      ...PUBLISHED,
      version: 2,
      status: "Draft" as const,
    }));
    const service = {
      list: jest.fn(async () => [PUBLISHED]),
      createNextDraft,
    } as unknown as EmailTemplateService;
    const hook = await renderHook(
      () => useEmailTemplateVM({
        service,
        previewService: new TemplatePreviewService(),
        sampleValues: { TicketNumber: "TSS-001" },
      }),
      {},
    );

    await act(async () => {
      await hook.getResult().startDraft("Closure");
    });
    expect(hook.getResult().selected).toEqual(expect.objectContaining({
      templateType: "Closure",
      version: 1,
      status: "Draft",
      subject: "",
      body: "",
    }));

    await act(async () => {
      await hook.getResult().startDraft("Acknowledgement");
    });
    expect(createNextDraft).toHaveBeenCalledWith({
      templateType: "Acknowledgement",
      scope: { type: "Default" },
    });
    expect(hook.getResult().selected).toEqual(expect.objectContaining({
      templateType: "Acknowledgement",
      version: 2,
      status: "Draft",
    }));
    hook.unmount();
  });
});

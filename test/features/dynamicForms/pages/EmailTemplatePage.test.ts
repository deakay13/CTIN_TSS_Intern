import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";

import { EmailTemplateEditor } from "@features/dynamicForms/components/EmailTemplateEditor/EmailTemplateEditor";
import { PublishConfirmationDialog } from "@features/dynamicForms/components/PublishConfirmationDialog/PublishConfirmationDialog";
import type { IEmailTemplateVersion } from "@features/dynamicForms/models/emailTemplate";
import { EmailTemplatePage } from "@features/dynamicForms/pages/EmailTemplatePage";
import type EmailTemplateService from "@features/dynamicForms/services/EmailTemplateService";
import type TemplatePreviewService from "@features/dynamicForms/services/TemplatePreviewService";
import type { IEmailTemplatePreview } from "@features/dynamicForms/services/TemplatePreviewService";
import { useEmailTemplateVM } from "@features/dynamicForms/viewmodels/useEmailTemplateVM";

jest.mock("react-router-dom", () => ({
  useNavigate: () => jest.fn(),
}));

jest.mock(
  "@features/dynamicForms/components/EmailTemplateEditor/EmailTemplateEditor",
  () => ({
    EmailTemplateEditor: () => null,
  }),
);

jest.mock(
  "@features/dynamicForms/components/PublishConfirmationDialog/PublishConfirmationDialog",
  () => ({
    PublishConfirmationDialog: () => null,
  }),
);

jest.mock("@features/dynamicForms/viewmodels/useEmailTemplateVM", () => ({
  useEmailTemplateVM: jest.fn(),
}));

const mockedUseEmailTemplateVM =
  useEmailTemplateVM as jest.MockedFunction<typeof useEmailTemplateVM>;

const TEMPLATE: IEmailTemplateVersion = {
  templateType: "Closure",
  version: 1,
  status: "Draft",
  scope: { type: "Default" },
  priority: 10,
  subject: "Đóng {{TicketNumber}}",
  body: "{{ClosureEvidence}}",
};

const createViewModel = (previewResult: IEmailTemplatePreview) => ({
  createNextDraft: jest.fn(async () => undefined),
  dismissMutationError: jest.fn(),
  isLoading: false,
  isSaving: false,
  loadError: undefined as string | undefined,
  mutationError: undefined as string | undefined,
  preview: undefined as IEmailTemplatePreview | undefined,
  previewSelected: jest.fn(() => previewResult),
  publish: jest.fn(async () => true),
  reload: jest.fn(async () => undefined),
  save: jest.fn(async () => undefined),
  selected: TEMPLATE,
  setSelected: jest.fn(),
  startDraft: jest.fn(async () => undefined),
  templates: [TEMPLATE],
  updateSelected: jest.fn(),
});

const renderPage = (
  previewResult: IEmailTemplatePreview,
): {
  renderer: ReactTestRenderer;
  viewModel: ReturnType<typeof createViewModel>;
} => {
  const viewModel = createViewModel(previewResult);
  mockedUseEmailTemplateVM.mockReturnValue(viewModel);

  const renderer = create(React.createElement(EmailTemplatePage, {
    service: {} as EmailTemplateService,
    previewService: {} as TemplatePreviewService,
  }));

  return { renderer, viewModel };
};

describe("EmailTemplatePage FRM-FR-09 Publish Blocking", () => {
  afterEach(() => {
    mockedUseEmailTemplateVM.mockReset();
  });

  it("keeps publish confirmation closed when the production preview flow has findings", () => {
    const { renderer, viewModel } = renderPage({
      subject: "Tiêu đề",
      body: "Nội dung",
      findings: [{
        code: "EMAIL_VARIABLE_NOT_ALLOWED",
        severity: "blocking",
        message: "Biến 'UnknownVar' không được phép sử dụng.",
      }],
    });

    expect(renderer.root.findByType(PublishConfirmationDialog).props.hidden)
      .toBe(true);

    act(() => {
      renderer.root.findByType(EmailTemplateEditor).props.onPublish();
    });

    expect(viewModel.previewSelected).toHaveBeenCalledTimes(1);
    expect(renderer.root.findByType(PublishConfirmationDialog).props.hidden)
      .toBe(true);
    renderer.unmount();
  });

  it("opens publish confirmation when the production preview flow is clean", () => {
    const { renderer, viewModel } = renderPage({
      subject: "Đóng vé TSS-001",
      body: "Nội dung bằng chứng",
      findings: [],
    });

    act(() => {
      renderer.root.findByType(EmailTemplateEditor).props.onPublish();
    });

    expect(viewModel.previewSelected).toHaveBeenCalledTimes(1);
    expect(renderer.root.findByType(PublishConfirmationDialog).props.hidden)
      .toBe(false);
    renderer.unmount();
  });

  it("allows confirmation when preview has warnings but no blocking finding", () => {
    const { renderer } = renderPage({
      subject: "Đóng vé TSS-001",
      body: "Nội dung mẫu",
      findings: [{
        code: "EMAIL_SAMPLE_VALUE_MISSING",
        severity: "warning",
        message: "Biến 'ClosureEvidence' chưa có giá trị trong dữ liệu xem trước.",
      }],
    });

    act(() => {
      renderer.root.findByType(EmailTemplateEditor).props.onPublish();
    });

    expect(renderer.root.findByType(PublishConfirmationDialog).props.hidden)
      .toBe(false);
    renderer.unmount();
  });

  it("keeps confirmation open when publish fails and includes type/version context", async () => {
    const { renderer, viewModel } = renderPage({
      subject: "Đóng vé TSS-001",
      body: "Nội dung bằng chứng",
      findings: [],
    });
    viewModel.publish.mockResolvedValue(false);

    act(() => {
      renderer.root.findByType(EmailTemplateEditor).props.onPublish();
    });
    const dialogBeforePublish =
      renderer.root.findByType(PublishConfirmationDialog);
    expect(dialogBeforePublish.props.message)
      .toContain("Đóng yêu cầu v1");

    await act(async () => {
      dialogBeforePublish.props.onPublish();
      await Promise.resolve();
    });

    expect(viewModel.publish).toHaveBeenCalledTimes(1);
    expect(renderer.root.findByType(PublishConfirmationDialog).props.hidden)
      .toBe(false);
    renderer.unmount();
  });
});

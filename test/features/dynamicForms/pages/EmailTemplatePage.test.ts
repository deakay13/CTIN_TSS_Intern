import * as React from "react";
import type { ReactTestRenderer } from "react-test-renderer";
import { act, create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";
import { initializeIcons } from "@fluentui/react/lib/Icons";
import { EventGroup } from "@fluentui/utilities";
import { Dropdown, ResponsiveMode, setResponsiveMode } from "@fluentui/react";
import type { IEmailTemplate } from "@features/dynamicForms/models/emailTemplate";
import type { IFrmFinding } from "@features/dynamicForms/models/frmFinding";
import { EmailTemplatePage } from "@features/dynamicForms/pages/EmailTemplatePage";
import { PublishConfirmationDialog } from "@features/dynamicForms/components/PublishConfirmationDialog/PublishConfirmationDialog";
import type EmailTemplateService from "@features/dynamicForms/services/EmailTemplateService";
import type TemplatePreviewService from "@features/dynamicForms/services/TemplatePreviewService";
import type { IEmailTemplatePreview } from "@features/dynamicForms/services/TemplatePreviewService";
import { useEmailTemplateVM } from "@features/dynamicForms/viewmodels/useEmailTemplateVM";

jest.mock("@features/dynamicForms/viewmodels/useEmailTemplateVM", () => ({
  useEmailTemplateVM: jest.fn(),
}));

const mockedUseEmailTemplateVM = useEmailTemplateVM as jest.MockedFunction<
  typeof useEmailTemplateVM
>;

beforeAll(() => {
  initializeIcons(undefined, { disableWarnings: true });
  setResponsiveMode(ResponsiveMode.large);
  if (typeof global.requestAnimationFrame === "undefined") {
    global.requestAnimationFrame = (callback: FrameRequestCallback) =>
      setTimeout(callback, 0) as unknown as number;
  }
  if (typeof global.cancelAnimationFrame === "undefined") {
    global.cancelAnimationFrame = (id: number) => clearTimeout(id);
  }
  jest.spyOn(EventGroup.prototype, "on").mockImplementation(() => undefined);
});

const TEMPLATE: IEmailTemplate = {
  templateType: "Closure",
  status: "Draft",
  scope: { type: "Default" },
  priority: 10,
  subject: "Đóng {{TicketNumber}}",
  body: "{{ClosureEvidence}}",
};

const createViewModel = (previewResult: IEmailTemplatePreview) => ({
  archive: jest.fn(async () => undefined),
  canArchive: false,
  canPublish: true,
  dismissMutationError: jest.fn(),
  findings: [] as readonly IFrmFinding[],
  isLoading: false,
  isSaving: false,
  loadError: undefined as string | undefined,
  mutationError: undefined as string | undefined,
  preview: undefined as IEmailTemplatePreview | undefined,
  previewSelected: jest.fn(() => previewResult),
  validateSelected: jest.fn(async () => [] as readonly IFrmFinding[]),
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

  const renderer = create(
    React.createElement(
      MemoryRouter,
      null,
      React.createElement(EmailTemplatePage, {
        service: {} as EmailTemplateService,
        previewService: {} as TemplatePreviewService,
      }),
    ),
  );

  return { renderer, viewModel };
};

describe("EmailTemplatePage FRM-FR-09 Publish Blocking", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it("does not open confirmation dialog when preview has blocking findings", async () => {
    const blockingPreview: IEmailTemplatePreview = {
      subject: "Đóng {{TicketNumber}}",
      body: "Thiếu thông tin",
      findings: [
        {
          code: "UNKNOWN_EMAIL_VARIABLE",
          severity: "blocking",
          message: "Biến '{{InvalidVar}}' không hợp lệ.",
        },
      ],
    };

    const { renderer, viewModel } = renderPage(blockingPreview);

    const publishButton = renderer.root.findAll((node) =>
      node.props.text === "Phát hành" &&
      typeof node.props.onClick === "function")[0];

    await act(async () => {
      publishButton.props.onClick();
    });

    expect(viewModel.previewSelected).toHaveBeenCalledTimes(1);
    const dialogComponent = renderer.root.findByType(PublishConfirmationDialog);
    expect(dialogComponent.props.hidden).toBe(true);

    renderer.unmount();
  });

  it("opens confirmation dialog and publishes when preview has no blocking findings", async () => {
    const safePreview: IEmailTemplatePreview = {
      subject: "Đóng TSS-000123",
      body: "Đã khắc phục sự cố",
      findings: [],
    };

    const { renderer, viewModel } = renderPage(safePreview);

    const publishButton = renderer.root.findAll((node) =>
      node.props.text === "Phát hành" &&
      typeof node.props.onClick === "function")[0];

    await act(async () => {
      publishButton.props.onClick();
    });

    expect(viewModel.previewSelected).toHaveBeenCalledTimes(1);
    const dialogComponent = renderer.root.findByType(PublishConfirmationDialog);
    expect(dialogComponent.props.hidden).toBe(false);

    await act(async () => {
      dialogComponent.props.onPublish();
    });

    expect(viewModel.publish).toHaveBeenCalledTimes(1);

    renderer.unmount();
  });

  it("does not open confirmation dialog when asynchronous scope validation blocks publish", async () => {
    const safePreview: IEmailTemplatePreview = {
      subject: "Đóng TSS-000123",
      body: "Đã khắc phục sự cố",
      findings: [],
    };
    const { renderer, viewModel } = renderPage(safePreview);
    viewModel.validateSelected.mockResolvedValueOnce([{
      code: "EMAIL_SCOPE_VALUE_INACTIVE",
      severity: "blocking",
      fieldCode: "ScopeValueKey",
      message: "Giá trị phạm vi không tồn tại hoặc không còn hoạt động.",
    }]);

    const publishButton = renderer.root.findAll((node) =>
      node.props.text === "Phát hành" &&
      typeof node.props.onClick === "function")[0];
    await act(async () => {
      publishButton.props.onClick();
    });

    expect(viewModel.validateSelected).toHaveBeenCalledTimes(1);
    expect(viewModel.publish).not.toHaveBeenCalled();
    expect(renderer.root.findByType(PublishConfirmationDialog).props.hidden).toBe(true);
    renderer.unmount();
  });

  it("closes confirmation dialog when publish fails after confirmation", async () => {
    const safePreview: IEmailTemplatePreview = {
      subject: "Đóng TSS-000123",
      body: "Đã khắc phục sự cố",
      findings: [],
    };
    const { renderer, viewModel } = renderPage(safePreview);
    viewModel.publish.mockResolvedValueOnce(false);

    const publishButton = renderer.root.findAll((node) =>
      node.props.text === "Phát hành" &&
      typeof node.props.onClick === "function")[0];
    await act(async () => {
      publishButton.props.onClick();
    });
    const dialogComponent = renderer.root.findByType(PublishConfirmationDialog);
    expect(dialogComponent.props.hidden).toBe(false);

    await act(async () => {
      dialogComponent.props.onPublish();
    });
    expect(viewModel.publish).toHaveBeenCalledTimes(1);
    expect(renderer.root.findByType(PublishConfirmationDialog).props.hidden).toBe(true);
    renderer.unmount();
  });

  it("updates preview when changing sample data option", () => {
    const safePreview: IEmailTemplatePreview = {
      subject: "Đóng TSS-000123",
      body: "Đã khắc phục sự cố",
      findings: [],
    };

    const { renderer } = renderPage(safePreview);

    const sampleDropdown = renderer.root.findAllByType(Dropdown)
      .find((dropdown) => dropdown.props.label === "Dữ liệu xem trước");

    expect(sampleDropdown).toBeDefined();
    act(() => {
      sampleDropdown?.props.onChange(undefined, { key: "escalation", text: "Ticket mẫu chuyển cấp" });
    });

    expect(mockedUseEmailTemplateVM).toHaveBeenCalledWith(
      expect.objectContaining({
        sampleValues: expect.objectContaining({
          TicketNumber: "TSS-000456",
        }),
      }),
    );

    renderer.unmount();
  });
});

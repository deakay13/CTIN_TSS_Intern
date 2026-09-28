import * as React from "react";
import type { ReactTestRenderer } from "react-test-renderer";
import { act, create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";
import { initializeIcons } from "@fluentui/react/lib/Icons";
import { EventGroup } from "@fluentui/utilities";
import { Dropdown, ResponsiveMode, setResponsiveMode } from "@fluentui/react";
import { ConfirmDialog } from "@core/ui/fields";
import type { IEmailTemplate } from "@features/dynamicForms/models/emailTemplate";
import type { ITicketSampleQueryPort } from "@features/dynamicForms/contracts/ITicketSampleQueryPort";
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

jest.mock("@core/ui/Toast", () => ({
  useToast: () => ({ success: jest.fn(), error: jest.fn() }),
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
  id: 17,
  name: "Thông báo đóng yêu cầu",
  templateType: "Closure",
  status: "Draft",
  scope: { type: "Default" },
  priority: 10,
  subject: "Đóng {{TicketNumber}}",
  body: "{{Resolution}}",
};

const createViewModel = (previewResult: IEmailTemplatePreview) => ({
  archive: jest.fn(async () => undefined),
  canArchive: false,
  canCreateEditDraft: false,
  canEditIdentity: false,
  canPreview: true,
  canPublish: true,
  createEditDraft: jest.fn(async () => undefined),
  dismissMutationError: jest.fn(),
  findings: [] as readonly IFrmFinding[],
  isLoading: false,
  isDirty: false,
  isPersisted: true,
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
  startDraft: jest.fn(() => true),
  templates: [TEMPLATE],
  updateSelected: jest.fn(),
});

const renderPage = (
  previewResult: IEmailTemplatePreview,
  ticketSamples?: ITicketSampleQueryPort,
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
        ticketSamples,
      }),
    ),
  );

  return { renderer, viewModel };
};

describe("EmailTemplatePage FRM-FR-09 Publish Blocking", () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it("opens confirmation without requiring a Ticket preview", async () => {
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

    expect(viewModel.previewSelected).not.toHaveBeenCalled();
    const dialogComponent = renderer.root.findByType(PublishConfirmationDialog);
    expect(dialogComponent.props.hidden).toBe(false);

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

    expect(viewModel.previewSelected).not.toHaveBeenCalled();
    const dialogComponent = renderer.root.findByType(PublishConfirmationDialog);
    expect(dialogComponent.props.hidden).toBe(false);
    expect(dialogComponent.props.templateLabel).toBe("Thông báo đóng yêu cầu");
    expect(dialogComponent.props.message).toContain("Thông báo đóng yêu cầu");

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

  it("opens Ticket search in Preview and places the selected context there", async () => {
    const safePreview: IEmailTemplatePreview = {
      subject: "Đóng TSS-000123",
      body: "Đã khắc phục sự cố",
      findings: [],
    };

    const ticketSamples: ITicketSampleQueryPort = {
      listSamples: jest.fn().mockResolvedValue([
        { id: 123, ticketCode: "TSS-000123", subject: "Standard", statusKey: "Resolved" },
        { id: 456, ticketCode: "TSS-000456", subject: "Escalation", statusKey: "InProgress" },
      ]),
      getSample: jest.fn(async (ticketId: number) => ticketId === 456
        ? {
          id: 456,
          ticketCode: "TSS-000456",
          subject: "Escalation",
          statusKey: "InProgress",
          description: "Mô tả chi tiết",
          rootCause: "Nguyên nhân",
          resolution: "Giải pháp",
          assigneeName: "Nguyễn Văn Kỹ Sư",
        }
        : undefined),
    };
    const { renderer } = renderPage(safePreview, ticketSamples);

    const initialOutput = JSON.stringify(renderer.toJSON());
    expect(initialOutput).not.toContain("Chọn phiếu yêu cầu thực tế");

    const searchButton = renderer.root.findAll((node) =>
      node.props.text === "Chọn dữ liệu xem trước" &&
      typeof node.props.onClick === "function")[0];
    expect(searchButton.props["aria-expanded"]).toBe(false);

    await act(async () => {
      searchButton.props.onClick();
      await Promise.resolve();
    });

    const sampleDropdown = renderer.root.findAllByType(Dropdown)
      .find((dropdown) => dropdown.props.label === "Phiếu dùng để xem trước email");

    expect(sampleDropdown).toBeDefined();
    expect(sampleDropdown?.props.calloutProps).toEqual(
      expect.objectContaining({ calloutMaxHeight: 280 }),
    );
    expect(sampleDropdown?.props.styles.dropdownItemsWrapper).toEqual(
      expect.objectContaining({ maxHeight: 280, overflowY: "auto" }),
    );
    expect(JSON.stringify(renderer.toJSON()))
      .toContain("Nguồn dữ liệu: danh sách SharePoint TSS_Tickets, không phải TSS_EmailTemplates.");
    const refreshButton = renderer.root.findAll((node) =>
      node.props.text === "Làm mới danh sách" && typeof node.props.onClick === "function")[0];
    const requestsBeforeRefresh = (ticketSamples.listSamples as jest.Mock).mock.calls.length;
    await act(async () => {
      refreshButton.props.onClick();
      await Promise.resolve();
    });
    expect(ticketSamples.listSamples).toHaveBeenCalledTimes(requestsBeforeRefresh + 1);

    await act(async () => {
      sampleDropdown?.props.onChange(undefined, { key: "456", text: "TSS-000456 · Escalation" });
      await Promise.resolve();
    });

    expect(mockedUseEmailTemplateVM).toHaveBeenCalledWith(
      expect.objectContaining({
        sampleValues: expect.objectContaining({
          TicketNumber: "TSS-000456",
        }),
      }),
    );
    const output = JSON.stringify(renderer.toJSON());
    expect(output).toContain("Ngữ cảnh phiếu yêu cầu dùng cho email");
    expect(output.indexOf("Mẫu email"))
      .toBeLessThan(output.indexOf("Ngữ cảnh phiếu yêu cầu dùng cho email"));
    expect(output).not.toContain("Chọn phiếu yêu cầu thực tế");
    expect(output).not.toContain("Trang trước");
    expect(output).not.toContain("Trang sau");
    expect(renderer.root.findAllByProps({ "aria-label": "Phân trang Ticket" }))
      .toHaveLength(0);

    renderer.unmount();
  });

  it("requires confirmation before archiving a Published template", async () => {
    const safePreview: IEmailTemplatePreview = {
      subject: "Đóng TSS-000123",
      body: "Đã khắc phục sự cố",
      findings: [],
    };
    const { renderer, viewModel } = renderPage(safePreview);
    viewModel.selected = { ...TEMPLATE, status: "Published" };
    viewModel.canArchive = true;

    await act(async () => {
      renderer.update(
        React.createElement(
          MemoryRouter,
          null,
          React.createElement(EmailTemplatePage, {
            service: {} as EmailTemplateService,
            previewService: {} as TemplatePreviewService,
          }),
        ),
      );
    });

    const archiveButton = renderer.root.findAll((node) =>
      node.props.text === "Lưu trữ" && typeof node.props.onClick === "function")[0];
    act(() => archiveButton.props.onClick());
    expect(viewModel.archive).not.toHaveBeenCalled();

    const archiveDialog = renderer.root.findAllByType(ConfirmDialog)
      .find((dialog) => dialog.props.title === "Xác nhận lưu trữ");
    expect(archiveDialog?.props.open).toBe(true);
    await act(async () => archiveDialog?.props.onConfirm());
    expect(viewModel.archive).toHaveBeenCalledTimes(1);
    renderer.unmount();
  });
});

import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";
import { useNavigate, useParams } from "react-router-dom";
import type { IFormFieldDefinition } from "@features/dynamicForms/models/formField";
import type { IFrmFinding } from "@features/dynamicForms/models/frmFinding";
import type { IFormTemplateVersion } from "@features/dynamicForms/models/formTemplate";
import { FormTemplateDesignerRoutePage } from "@features/dynamicForms/pages/FormTemplateDesignerRoutePage";
import { UnsavedPreviewConfirmationDialog } from "@features/dynamicForms/components/UnsavedPreviewConfirmationDialog/UnsavedPreviewConfirmationDialog";
import { PublishConfirmationDialog } from "@features/dynamicForms/components/PublishConfirmationDialog/PublishConfirmationDialog";
import { FormTemplateDesigner } from "@features/dynamicForms/components/FormTemplateDesigner/FormTemplateDesigner";
import { ConfirmDialog } from "@core/ui/fields";
import type FieldDefinitionService from "@features/dynamicForms/services/FieldDefinitionService";
import type FormTemplateLifecycleService from "@features/dynamicForms/services/FormTemplateLifecycleService";
import { useFormTemplateDesignerVM } from "@features/dynamicForms/viewmodels/useFormTemplateDesignerVM";

jest.mock("react-router-dom", () => ({
  ...jest.requireActual("react-router-dom"),
  useNavigate: jest.fn(),
  useParams: jest.fn(),
}));

jest.mock("@features/dynamicForms/viewmodels/useFormTemplateDesignerVM", () => ({
  useFormTemplateDesignerVM: jest.fn(),
}));

jest.mock("@core/ui/Toast", () => ({
  useToast: () => ({ success: jest.fn(), error: jest.fn() }),
}));

const mockedUseNavigate = useNavigate as jest.MockedFunction<typeof useNavigate>;
const mockedUseParams = useParams as jest.MockedFunction<typeof useParams>;
const mockedUseFormTemplateDesignerVM = useFormTemplateDesignerVM as jest.MockedFunction<
  typeof useFormTemplateDesignerVM
>;

const TEMPLATE: IFormTemplateVersion = {
  templateCode: "CLOSE-DEFAULT",
  name: "Close form",
  action: "Close",
  scope: { type: "Default" },
  priority: 100,
  version: 1,
  status: "Draft",
};

const FIELDS: readonly IFormFieldDefinition[] = [{
  fieldCode: "RootCause",
  label: "Root cause",
  type: "MultipleLines",
  required: true,
  displayOrder: 1,
}];

const createViewModel = (isDirty: boolean) => ({
  archive: jest.fn(async () => true),
  canArchive: false,
  canManageTemplates: true,
  canPublishTemplates: true,
  canReopenAsDraft: true,
  canStartPublish: true,
  canPublish: true,
  reopenAsDraft: jest.fn(async () => undefined),
  dismissMutationError: jest.fn(),
  fields: FIELDS,
  isDirty,
  isLoading: false,
  isSaving: false,
  loadError: undefined as string | undefined,
  mutationError: undefined as string | undefined,
  publish: jest.fn(async () => true),
  publishFindings: [] as readonly IFrmFinding[],
  publishOpen: false,
  requestPublish: jest.fn(async () => undefined),
  reload: jest.fn(async () => undefined),
  saveFields: jest.fn(async () => true),
  setFields: jest.fn(),
  setPublishOpen: jest.fn(),
  setTemplate: jest.fn(),
  template: TEMPLATE,
  templateFindings: [] as readonly IFrmFinding[],
});

const renderPage = (viewModel: ReturnType<typeof createViewModel>): ReactTestRenderer => {
  mockedUseParams.mockReturnValue({
    templateCode: encodeURIComponent(TEMPLATE.templateCode),
    version: String(TEMPLATE.version),
  });
  mockedUseFormTemplateDesignerVM.mockReturnValue(viewModel as unknown as ReturnType<typeof useFormTemplateDesignerVM>);
  return create(React.createElement(FormTemplateDesignerRoutePage, {
    fieldService: {} as FieldDefinitionService,
    lifecycleService: {} as FormTemplateLifecycleService,
  }));
};

describe("FormTemplateDesignerRoutePage unsaved Preview protection", () => {
  beforeEach(() => {
    mockedUseNavigate.mockReturnValue(jest.fn());
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it("asks to save dirty fields and navigates only after the save succeeds", async () => {
    const viewModel = createViewModel(true);
    const navigate = jest.fn();
    mockedUseNavigate.mockReturnValue(navigate);
    const renderer = renderPage(viewModel);
    const previewButton = renderer.root.findAll((node) =>
      typeof node.props.text === "string" && node.props.text.toLowerCase().includes("xem") &&
      typeof node.props.onClick === "function")[0];

    act(() => {
      previewButton.props.onClick();
    });

    const dialog = renderer.root.findByType(UnsavedPreviewConfirmationDialog);
    expect(dialog.props.hidden).toBe(false);
    expect(navigate).not.toHaveBeenCalled();

    await act(async () => {
      dialog.props.onConfirm();
    });

    expect(viewModel.saveFields).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith(
      "/admin/form-templates/CLOSE-DEFAULT/preview",
    );
    renderer.unmount();
  });

  it("does not navigate when saving the dirty fields fails", async () => {
    const viewModel = createViewModel(true);
    viewModel.saveFields.mockResolvedValueOnce(false);
    const navigate = jest.fn();
    mockedUseNavigate.mockReturnValue(navigate);
    const renderer = renderPage(viewModel);
    const previewButton = renderer.root.findAll((node) =>
      typeof node.props.text === "string" && node.props.text.toLowerCase().includes("xem") &&
      typeof node.props.onClick === "function")[0];

    act(() => {
      previewButton.props.onClick();
    });
    const dialog = renderer.root.findByType(UnsavedPreviewConfirmationDialog);

    await act(async () => {
      dialog.props.onConfirm();
    });

    expect(viewModel.saveFields).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
    expect(renderer.root.findByType(UnsavedPreviewConfirmationDialog).props.hidden)
      .toBe(false);
    renderer.unmount();
  });

  it("returns to the catalog only after publishing succeeds", async () => {
    const viewModel = createViewModel(false);
    viewModel.publishOpen = true;
    const navigate = jest.fn();
    mockedUseNavigate.mockReturnValue(navigate);
    const renderer = renderPage(viewModel);

    const confirmation = renderer.root.findByType(PublishConfirmationDialog)
      .findByType(ConfirmDialog);
    expect(confirmation.props.title).toBe("Xác nhận phát hành");
    expect(confirmation.props.subText).toContain("lịch sử");
    expect(confirmation.props.confirmLabel).toBe("Phát hành");

    await act(async () => {
      renderer.root.findByType(PublishConfirmationDialog).props.onPublish();
      await Promise.resolve();
    });

    expect(viewModel.publish).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith("/admin/form-templates");
    renderer.unmount();
  });

  it("stays in the designer when publishing fails", async () => {
    const viewModel = createViewModel(false);
    viewModel.publishOpen = true;
    viewModel.publish.mockResolvedValueOnce(false);
    const navigate = jest.fn();
    mockedUseNavigate.mockReturnValue(navigate);
    const renderer = renderPage(viewModel);

    await act(async () => {
      renderer.root.findByType(PublishConfirmationDialog).props.onPublish();
      await Promise.resolve();
    });

    expect(navigate).not.toHaveBeenCalled();
    renderer.unmount();
  });

  it("returns to the catalog after archiving succeeds", async () => {
    const viewModel = createViewModel(false);
    viewModel.template = { ...TEMPLATE, status: "Published" };
    viewModel.canArchive = true;
    const navigate = jest.fn();
    mockedUseNavigate.mockReturnValue(navigate);
    const renderer = renderPage(viewModel);

    await act(async () => {
      renderer.root.findByType(FormTemplateDesigner).props.onArchive();
      await Promise.resolve();
    });

    expect(viewModel.archive).toHaveBeenCalledTimes(1);
    expect(navigate).toHaveBeenCalledWith("/admin/form-templates");
    renderer.unmount();
  });

  it("stays in the designer when archiving fails", async () => {
    const viewModel = createViewModel(false);
    viewModel.template = { ...TEMPLATE, status: "Published" };
    viewModel.canArchive = true;
    viewModel.archive.mockResolvedValueOnce(false);
    const navigate = jest.fn();
    mockedUseNavigate.mockReturnValue(navigate);
    const renderer = renderPage(viewModel);

    await act(async () => {
      renderer.root.findByType(FormTemplateDesigner).props.onArchive();
      await Promise.resolve();
    });

    expect(viewModel.archive).toHaveBeenCalledTimes(1);
    expect(navigate).not.toHaveBeenCalled();
    renderer.unmount();
  });

  it("returns to the catalog when the user cancels editing", () => {
    const navigate = jest.fn();
    mockedUseNavigate.mockReturnValue(navigate);
    const renderer = renderPage(createViewModel(false));

    act(() => {
      renderer.root.findByType(FormTemplateDesigner).props.onCancel();
    });

    expect(navigate).toHaveBeenCalledWith("/admin/form-templates");
    renderer.unmount();
  });
});

import * as React from "react";
import { useNavigate } from "react-router-dom";
import { MessageBar, MessageBarType } from "@fluentui/react";
import { PageState } from "@core/ui/page/PageState";
import { ConfirmDialog } from "@core/ui/fields";
import { useToast } from "@core/ui/Toast";
import { EmailTemplateEditor } from "../components/EmailTemplateEditor/EmailTemplateEditor";
import { PublishConfirmationDialog } from "../components/PublishConfirmationDialog/PublishConfirmationDialog";
import { getEmailTemplateTypeLabel } from "../components/frmUiLabels";
import { hasBlockingFindings } from "../models/frmFinding";
import EmailTemplateService from "../services/EmailTemplateService";
import TemplatePreviewService from "../services/TemplatePreviewService";
import type { IFrmScopeCatalogPort } from "../contracts/IFrmScopeCatalogPort";
import type { IFrmTicketSample, ITicketSampleQueryPort } from "../contracts/ITicketSampleQueryPort";
import { emailVariableValuesFromTicket } from "../models/emailTemplate";
import { useEmailTemplateVM } from "../viewmodels/useEmailTemplateVM";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";

export interface IEmailTemplatePageProps {
  service: EmailTemplateService;
  previewService: TemplatePreviewService;
  ticketSamples?: ITicketSampleQueryPort;
}

export const EmailTemplatePage: React.FC<IEmailTemplatePageProps> = ({
  service,
  previewService,
  ticketSamples,
}) => {
  const navigate = useNavigate();
  const toast = useToast();
  const scopeCatalogPort: IFrmScopeCatalogPort | undefined =
    typeof service.getScopeCatalogPort === "function"
      ? service.getScopeCatalogPort()
      : undefined;
  const [previewSample, setPreviewSample] = React.useState<IFrmTicketSample>();
  const sampleValues = React.useMemo(() => previewSample
    ? emailVariableValuesFromTicket({
      ticketCode: previewSample.ticketCode,
      subject: previewSample.subject,
      statusKey: previewSample.statusKey,
      severityCode: previewSample.severityCode,
      requesterName: previewSample.requesterName,
      requesterEmail: previewSample.requesterEmail,
      assigneeName: previewSample.assigneeName,
      assigneeEmail: previewSample.assigneeEmail,
      assigneePhone: previewSample.assigneePhone,
      description: previewSample.description,
      rootCause: previewSample.rootCause,
      workaround: previewSample.workaround,
      resolution: previewSample.resolution,
    })
    : {}, [previewSample]);
  const vm = useEmailTemplateVM({
    service,
    previewService,
    sampleValues,
  });
  const [publishOpen, setPublishOpen] = React.useState(false);
  const [archiveOpen, setArchiveOpen] = React.useState(false);
  const [publishAttempted, setPublishAttempted] = React.useState(false);
  const [openStartDraftRequest, setOpenStartDraftRequest] = React.useState(0);
  React.useEffect(() => {
    if (vm.mutationError) toast.error(vm.mutationError, { title: "Thao tác mẫu email thất bại" });
  }, [toast, vm.mutationError]);
  const requestPublish = async (): Promise<void> => {
    setPublishAttempted(true);
    const validationFindings = await vm.validateSelected();
    if (!hasBlockingFindings(validationFindings)) {
      setPublishAttempted(false);
      setPublishOpen(true);
    }
  };
  const confirmPublish = async (): Promise<void> => {
    const published = await vm.publish();
    if (published) {
      toast.success("Đã phát hành mẫu email.", { title: "Thành công" });
      setPublishOpen(false);
      return;
    }
    setPublishOpen(false);
    setPublishAttempted(true);
  };

  const mobileActions = React.useMemo<readonly IMobileActionItem[]>(() => [
    {
      id: "frm-email-templates:create",
      label: "Thêm mẫu email",
      iconName: "Add",
      intent: "primary",
      disabled: vm.isSaving,
      onInvoke: () => setOpenStartDraftRequest((current) => current + 1),
      ariaLabel: "Thêm mẫu email mới",
    },
    {
      id: "frm-email-templates:refresh",
      label: "Làm mới",
      iconName: "Refresh",
      disabled: vm.isLoading || vm.isSaving,
      loading: vm.isLoading,
      onInvoke: vm.reload,
      ariaLabel: "Làm mới danh sách mẫu email",
    },
    {
      id: "frm-email-templates:save",
      label: "Lưu bản nháp",
      iconName: "Save",
      visible: !!vm.selected?.status && vm.selected.status === "Draft" && vm.isDirty,
      disabled: vm.isSaving,
      loading: vm.isSaving,
      onInvoke: vm.save,
      ariaLabel: "Lưu bản nháp email",
    },
    {
      id: "frm-email-templates:preview",
      label: "Xem trước",
      iconName: "Preview",
      visible: vm.canPreview,
      disabled: vm.isSaving,
      onInvoke: () => { vm.previewSelected(); },
      ariaLabel: "Xem trước mẫu email",
    },
    {
      id: "frm-email-templates:publish",
      label: "Phát hành",
      iconName: "PublishContent",
      intent: "primary",
      visible: vm.canPublish,
      disabled: vm.isSaving,
      onInvoke: () => { void requestPublish(); },
      ariaLabel: "Phát hành mẫu email",
    },
  ], [requestPublish, vm.canPreview, vm.canPublish, vm.isDirty, vm.isLoading, vm.isSaving, vm.previewSelected, vm.reload, vm.save, vm.selected]);
  useRegisterMobileActions("frm-email-templates", mobileActions);

  if (vm.isLoading && vm.templates.length === 0) return <PageState kind="loading" message="Đang tải danh sách mẫu email..." />;
  if (vm.loadError) {
    return (
      <PageState
        kind="error"
        message={vm.loadError}
        action={{ label: "Thử lại", onClick: () => void vm.reload() }}
      />
    );
  }

  return (
    <>
      {vm.mutationError && (
        <MessageBar
          messageBarType={MessageBarType.error}
          onDismiss={vm.dismissMutationError}
          dismissButtonAriaLabel="Đóng thông báo lỗi"
        >
          {vm.mutationError}
        </MessageBar>
      )}
      <EmailTemplateEditor
        templates={vm.templates}
        selected={vm.selected}
        scopeCatalogPort={scopeCatalogPort}
        preview={vm.preview}
        findings={vm.findings}
        focusPreviewFindings={publishAttempted}
        ticketSamples={ticketSamples}
        previewTicket={previewSample}
        onPreviewTicketChange={setPreviewSample}
        isLoading={vm.isLoading}
        isSaving={vm.isSaving}
        isDirty={vm.isDirty}
        canEditIdentity={vm.canEditIdentity}
        canPreview={vm.canPreview}
        canPublish={vm.canPublish}
        canArchive={vm.canArchive}
        canCreateEditDraft={vm.canCreateEditDraft}
        onTemplates={() => navigate("/admin/form-templates")}
        onReload={vm.reload}
        onSelect={(template) => {
          setPublishAttempted(false);
          vm.dismissMutationError();
          vm.setSelected(template);
        }}
        onStartDraft={(name, templateType, scope) => {
          setPublishAttempted(false);
          return vm.startDraft(name, templateType, scope);
        }}
        onArchive={() => setArchiveOpen(true)}
        onCreateEditDraft={() => {
          void vm.createEditDraft();
        }}
        onChange={(changes) => {
          setPublishAttempted(false);
          vm.updateSelected(changes);
        }}
        onSave={() => {
          void vm.save();
        }}
        onPreview={vm.previewSelected}
        onPublish={() => {
          void requestPublish();
        }}
        openStartDraftRequest={openStartDraftRequest}
      />
      <PublishConfirmationDialog
        hidden={!publishOpen}
        templateLabel={vm.selected
          ? vm.selected.name
          : "Mẫu email"}
        message={vm.selected
          ? `Phát hành ${vm.selected.name} (${getEmailTemplateTypeLabel(vm.selected.templateType)}) để áp dụng cho các thông báo phù hợp với phạm vi đã cấu hình?`
          : undefined}
        isPublishing={vm.isSaving}
        onCancel={() => setPublishOpen(false)}
        onPublish={() => {
          void confirmPublish();
        }}
      />
      <ConfirmDialog
        open={archiveOpen}
        title="Xác nhận lưu trữ"
        subText={vm.selected
          ? `Lưu trữ “${vm.selected.name}”? Mẫu này sẽ không còn được chọn để gửi email tự động.`
          : "Mẫu email sẽ không còn được chọn để gửi email tự động."}
        confirmLabel="Lưu trữ"
        cancelLabel="Hủy"
        confirmDisabled={vm.isSaving}
        cancelDisabled={vm.isSaving}
        onConfirm={() => {
          setArchiveOpen(false);
          void vm.archive();
        }}
        onCancel={() => setArchiveOpen(false)}
      />
    </>
  );
};

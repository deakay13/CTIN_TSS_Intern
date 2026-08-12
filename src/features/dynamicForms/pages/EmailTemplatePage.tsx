import * as React from "react";
import { useNavigate } from "react-router-dom";
import { MessageBar, MessageBarType } from "@fluentui/react";
import { PageState } from "@core/ui/page/PageState";
import { ConfirmDialog } from "@core/ui/fields";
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
  const requestPublish = async (): Promise<void> => {
    setPublishAttempted(true);
    const validationFindings = await vm.validateSelected();
    const preview = vm.previewSelected();
    if (
      preview &&
      !hasBlockingFindings(validationFindings) &&
      !hasBlockingFindings(preview.findings)
    ) {
      setPublishAttempted(false);
      setPublishOpen(true);
    }
  };
  const confirmPublish = async (): Promise<void> => {
    const published = await vm.publish();
    if (published) {
      setPublishOpen(false);
      return;
    }
    setPublishOpen(false);
    setPublishAttempted(true);
  };

  if (vm.isLoading) return <PageState kind="loading" message="Đang tải danh sách mẫu email..." />;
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
        previewSamples={[]}
        selectedPreviewSampleKey=""
        hidePreviewSampleSelector
        ticketSamples={ticketSamples}
        previewTicket={previewSample}
        onPreviewTicketChange={setPreviewSample}
        isSaving={vm.isSaving}
        canEditIdentity={vm.canEditIdentity}
        canPreview={vm.canPreview}
        canPublish={vm.canPublish}
        canArchive={vm.canArchive}
        onTemplates={() => navigate("/admin/form-templates")}
        onSelect={(template) => {
          setPublishAttempted(false);
          vm.dismissMutationError();
          vm.setSelected(template);
        }}
        onStartDraft={(name, templateType, scope) => {
          setPublishAttempted(false);
          void vm.startDraft(name, templateType, scope);
        }}
        onArchive={() => setArchiveOpen(true)}
        onPreviewSampleChange={(_key) => {
          setPublishAttempted(false);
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

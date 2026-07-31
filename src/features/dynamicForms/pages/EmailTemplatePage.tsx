import * as React from "react";
import { useNavigate } from "react-router-dom";
import { MessageBar, MessageBarType } from "@fluentui/react";
import { PageState } from "@core/ui/page/PageState";
import { EmailTemplateEditor } from "../components/EmailTemplateEditor/EmailTemplateEditor";
import { PublishConfirmationDialog } from "../components/PublishConfirmationDialog/PublishConfirmationDialog";
import { getEmailTemplateTypeLabel } from "../components/frmUiLabels";
import { hasBlockingFindings } from "../models/frmFinding";
import EmailTemplateService from "../services/EmailTemplateService";
import TemplatePreviewService from "../services/TemplatePreviewService";
import { useEmailTemplateVM } from "../viewmodels/useEmailTemplateVM";

export interface IEmailTemplatePageProps {
  service: EmailTemplateService;
  previewService: TemplatePreviewService;
}

const EMAIL_PREVIEW_SAMPLES = [
  {
    key: "standard",
    text: "Ticket mẫu tiêu chuẩn · TSS-000123",
    values: {
      TicketNumber: "TSS-000123",
      Summary: "Tóm tắt yêu cầu mẫu",
      Status: "InProgress",
      SeverityCode: "SEV-SAMPLE",
      RequesterEmail: "requester@example.com",
      AssigneeEmail: "support@example.com",
      ResolutionSummary: "Kết quả xử lý mẫu",
      ClosureEvidence: "Bằng chứng đóng yêu cầu mẫu",
      EscalationLevel: "L2",
      EscalationReason: "Lý do chuyển cấp mẫu",
    },
  },
  {
    key: "escalation",
    text: "Ticket mẫu chuyển cấp · TSS-000456",
    values: {
      TicketNumber: "TSS-000456",
      Summary: "Yêu cầu cần chuyển cấp",
      Status: "Escalated",
      SeverityCode: "CRITICAL",
      RequesterEmail: "requester@example.com",
      AssigneeEmail: "lead@example.com",
      ResolutionSummary: "",
      ClosureEvidence: "",
      EscalationLevel: "L3",
      EscalationReason: "Vượt khả năng xử lý hiện tại",
    },
  },
] as const;

export const EmailTemplatePage: React.FC<IEmailTemplatePageProps> = ({
  service,
  previewService,
}) => {
  const navigate = useNavigate();
  const [previewSampleKey, setPreviewSampleKey] = React.useState("standard");
  const previewSample = EMAIL_PREVIEW_SAMPLES.find((sample) =>
    sample.key === previewSampleKey) || EMAIL_PREVIEW_SAMPLES[0];
  const vm = useEmailTemplateVM({
    service,
    previewService,
    sampleValues: previewSample.values,
  });
  const [publishOpen, setPublishOpen] = React.useState(false);
  const [publishAttempted, setPublishAttempted] = React.useState(false);
  const requestPublish = (): void => {
    setPublishAttempted(true);
    const preview = vm.previewSelected();
    if (preview && !hasBlockingFindings(preview.findings)) {
      setPublishAttempted(false);
      setPublishOpen(true);
    }
  };
  const confirmPublish = async (): Promise<void> => {
    if (await vm.publish()) {
      setPublishOpen(false);
    }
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
        preview={vm.preview}
        focusPreviewFindings={publishAttempted}
        previewSamples={EMAIL_PREVIEW_SAMPLES.map(({ key, text }) => ({ key, text }))}
        selectedPreviewSampleKey={previewSampleKey}
        isSaving={vm.isSaving}
        canPublish={vm.canPublish}
        onTemplates={() => navigate("/admin/form-templates")}
        onSelect={(template) => {
          setPublishAttempted(false);
          vm.dismissMutationError();
          vm.setSelected(template);
        }}
        onStartDraft={(templateType) => {
          setPublishAttempted(false);
          void vm.startDraft(templateType);
        }}
        onCreateNextDraft={() => {
          setPublishAttempted(false);
          void vm.createNextDraft();
        }}
        onPreviewSampleChange={(key) => {
          setPublishAttempted(false);
          setPreviewSampleKey(key);
        }}
        onChange={(changes) => {
          setPublishAttempted(false);
          vm.updateSelected(changes);
        }}
        onSave={() => {
          void vm.save();
        }}
        onPreview={vm.previewSelected}
        onPublish={requestPublish}
      />
      <PublishConfirmationDialog
        hidden={!publishOpen}
        templateLabel={vm.selected
          ? `${getEmailTemplateTypeLabel(vm.selected.templateType)} v${vm.selected.version}`
          : "Mẫu email"}
        message={vm.selected
          ? `Phát hành ${getEmailTemplateTypeLabel(vm.selected.templateType)} v${vm.selected.version} sẽ áp dụng cho các thông báo mới. Các phiên bản cũ vẫn được giữ để đối chiếu lịch sử.`
          : undefined}
        isPublishing={vm.isSaving}
        onCancel={() => setPublishOpen(false)}
        onPublish={() => {
          void confirmPublish();
        }}
      />
    </>
  );
};

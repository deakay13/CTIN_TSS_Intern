import * as React from "react";
import { useNavigate } from "react-router-dom";
import { MessageBar, MessageBarType } from "@fluentui/react";
import { PageState } from "@core/ui/page/PageState";
import { EmailTemplateEditor } from "../components/EmailTemplateEditor/EmailTemplateEditor";
import { PublishConfirmationDialog } from "../components/PublishConfirmationDialog/PublishConfirmationDialog";
import { hasBlockingFindings } from "../models/frmFinding";
import EmailTemplateService from "../services/EmailTemplateService";
import TemplatePreviewService from "../services/TemplatePreviewService";
import { useEmailTemplateVM } from "../viewmodels/useEmailTemplateVM";

export interface IEmailTemplatePageProps {
  service: EmailTemplateService;
  previewService: TemplatePreviewService;
}

const SAMPLE_VALUES = {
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
};

export const EmailTemplatePage: React.FC<IEmailTemplatePageProps> = ({
  service,
  previewService,
}) => {
  const navigate = useNavigate();
  const vm = useEmailTemplateVM({
    service,
    previewService,
    sampleValues: SAMPLE_VALUES,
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
    await vm.publish();
    setPublishOpen(false);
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
        isSaving={vm.isSaving}
        onTemplates={() => navigate("/admin/form-templates")}
        onSelect={(template) => {
          setPublishAttempted(false);
          vm.dismissMutationError();
          vm.setSelected(template);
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
          ? `${vm.selected.templateType} v${vm.selected.version}`
          : "Mẫu email"}
        message="Phát hành mẫu email này sẽ áp dụng cho các thông báo mới. Các phiên bản cũ vẫn được giữ để đối chiếu lịch sử."
        isPublishing={vm.isSaving}
        onCancel={() => setPublishOpen(false)}
        onPublish={() => {
          void confirmPublish();
        }}
      />
    </>
  );
};

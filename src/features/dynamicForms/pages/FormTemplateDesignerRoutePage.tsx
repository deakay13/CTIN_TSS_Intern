import * as React from "react";
import { Navigate, useNavigate, useParams } from "react-router-dom";
import { MessageBar, MessageBarType } from "@fluentui/react";
import { PageState } from "@core/ui/page/PageState";
import { FormTemplateDesigner } from "../components/FormTemplateDesigner/FormTemplateDesigner";
import { PublishConfirmationDialog } from "../components/PublishConfirmationDialog/PublishConfirmationDialog";
import { UnsavedPreviewConfirmationDialog } from "../components/UnsavedPreviewConfirmationDialog/UnsavedPreviewConfirmationDialog";
import FieldDefinitionService from "../services/FieldDefinitionService";
import FormTemplateLifecycleService from "../services/FormTemplateLifecycleService";
import { useFormTemplateDesignerVM } from "../viewmodels/useFormTemplateDesignerVM";
import { getFormTemplateVersionLabel } from "../components/frmUiLabels";

export interface IFormTemplateDesignerRoutePageProps {
  fieldService: FieldDefinitionService;
  lifecycleService: FormTemplateLifecycleService;
}

export const FormTemplateDesignerRoutePage: React.FC<IFormTemplateDesignerRoutePageProps> = ({
  fieldService,
  lifecycleService,
}) => {
  const navigate = useNavigate();
  const { templateCode = "" } = useParams<{ templateCode: string }>();
  const decodedCode = decodeURIComponent(templateCode);
  const validRoute = !!decodedCode;
  const vm = useFormTemplateDesignerVM({
    templateCode: decodedCode,
    fieldService,
    lifecycleService,
  });
  const [previewConfirmationOpen, setPreviewConfirmationOpen] = React.useState(false);

  const navigateToPreview = (): void => {
    navigate(`/admin/form-templates/${encodeURIComponent(decodedCode)}/preview`);
  };

  const handlePreview = (): void => {
    if (vm.canManageTemplates && vm.isDirty) {
      setPreviewConfirmationOpen(true);
      return;
    }
    navigateToPreview();
  };

  const saveAndPreview = async (): Promise<void> => {
    const saved = await vm.saveFields();
    if (saved) {
      setPreviewConfirmationOpen(false);
      navigateToPreview();
    }
  };

  const publishAndReturnToCatalog = async (): Promise<void> => {
    if (await vm.publish()) navigate("/admin/form-templates");
  };

  const archiveAndReturnToCatalog = async (): Promise<void> => {
    if (await vm.archive()) navigate("/admin/form-templates");
  };

  if (!validRoute) return <Navigate to="/admin/form-templates" replace />;
  if (vm.isLoading) return <PageState kind="loading" message="Đang tải biểu mẫu..." />;
  if (vm.loadError && !vm.template) {
    return (
      <PageState
        kind="error"
        message={vm.loadError}
        action={{ label: "Thử lại", onClick: () => void vm.reload() }}
      />
    );
  }
  if (!vm.template) return <PageState kind="empty" message="Không tìm thấy biểu mẫu." />;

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
      <FormTemplateDesigner
        template={vm.template}
        fields={vm.fields}
        findings={vm.publishFindings}
        isSaving={vm.isSaving}
        isDirty={vm.isDirty}
        canManageTemplates={vm.canManageTemplates}
        canReopenAsDraft={vm.canReopenAsDraft}
        canStartPublish={vm.canStartPublish}
        canPublish={vm.canPublish}
        canArchive={vm.canArchive}
        onFieldsChange={vm.setFields}
        onTemplateChange={vm.setTemplate}
        onSave={() => {
          void vm.saveFields();
        }}
        onCancel={() => navigate("/admin/form-templates")}
        onEmailTemplates={() => navigate("/admin/email-templates")}
        onPreview={handlePreview}
        onPublish={vm.requestPublish}
        onReopenAsDraft={() => {
          void vm.reopenAsDraft();
        }}
        onArchive={() => {
          void archiveAndReturnToCatalog();
        }}
      />
      <PublishConfirmationDialog
        hidden={!vm.publishOpen}
        templateLabel={`${vm.template.templateCode} ${getFormTemplateVersionLabel(vm.template)}`}
        isPublishing={vm.isSaving}
        onCancel={() => vm.setPublishOpen(false)}
        onPublish={() => {
          void publishAndReturnToCatalog();
        }}
      />
      <UnsavedPreviewConfirmationDialog
        hidden={!previewConfirmationOpen}
        isSaving={vm.isSaving}
        onCancel={() => setPreviewConfirmationOpen(false)}
        onConfirm={() => {
          void saveAndPreview();
        }}
      />
    </>
  );
};

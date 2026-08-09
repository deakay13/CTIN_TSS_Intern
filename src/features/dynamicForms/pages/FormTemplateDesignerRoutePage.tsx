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

export interface IFormTemplateDesignerRoutePageProps {
  fieldService: FieldDefinitionService;
  lifecycleService: FormTemplateLifecycleService;
}

export const FormTemplateDesignerRoutePage: React.FC<IFormTemplateDesignerRoutePageProps> = ({
  fieldService,
  lifecycleService,
}) => {
  const navigate = useNavigate();
  const { templateCode = "", version: versionValue = "" } =
    useParams<{ templateCode: string; version: string }>();
  const version = Number(versionValue);
  const decodedCode = decodeURIComponent(templateCode);
  const validRoute = !!decodedCode && Number.isInteger(version) && version > 0;
  const vm = useFormTemplateDesignerVM({
    templateCode: decodedCode,
    version,
    fieldService,
    lifecycleService,
  });
  const [previewConfirmationOpen, setPreviewConfirmationOpen] = React.useState(false);

  const navigateToPreview = (): void => {
    navigate(`/admin/form-templates/${encodeURIComponent(decodedCode)}/${version}/preview`);
  };

  const handlePreview = (): void => {
    if (vm.isDirty) {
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

  if (!validRoute) return <Navigate to="/admin/form-templates" replace />;
  if (vm.isLoading) return <PageState kind="loading" message="Đang tải mẫu biểu mẫu..." />;
  if (vm.loadError && !vm.template) {
    return (
      <PageState
        kind="error"
        message={vm.loadError}
        action={{ label: "Thử lại", onClick: () => void vm.reload() }}
      />
    );
  }
  if (!vm.template) return <PageState kind="empty" message="Không tìm thấy mẫu biểu mẫu." />;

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
        findings={vm.templateFindings}
        isSaving={vm.isSaving}
        canCreateNextDraft={vm.canCreateNextDraft}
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
        onCreateNextDraft={() => {
          void vm.createNextDraft().then((draft) => {
            if (draft) {
              navigate(`/admin/form-templates/${encodeURIComponent(draft.templateCode)}/${draft.version}`);
            }
          });
        }}
        onArchive={() => {
          void vm.archive();
        }}
      />
      <PublishConfirmationDialog
        hidden={!vm.publishOpen}
        templateLabel={`${vm.template.templateCode} v${vm.template.version}`}
        isPublishing={vm.isSaving}
        onCancel={() => vm.setPublishOpen(false)}
        onPublish={() => {
          void vm.publish();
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

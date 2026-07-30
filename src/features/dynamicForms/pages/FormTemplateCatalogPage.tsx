import * as React from "react";
import { useNavigate } from "react-router-dom";
import { MessageBar, MessageBarType } from "@fluentui/react";
import { PageState } from "@core/ui/page/PageState";
import { FormTemplateCatalog } from "../components/FormTemplateCatalog/FormTemplateCatalog";
import { FormTemplateDraftPanel } from "../components/FormTemplateCatalog/FormTemplateDraftPanel";
import type { IFormTemplateVersion } from "../models/formTemplate";
import FormTemplateLifecycleService from "../services/FormTemplateLifecycleService";
import { useFormTemplateCatalogVM } from "../viewmodels/useFormTemplateCatalogVM";

export interface IFormTemplateCatalogPageProps {
  service: FormTemplateLifecycleService;
}

export const FormTemplateCatalogPage: React.FC<IFormTemplateCatalogPageProps> = ({
  service,
}) => {
  const navigate = useNavigate();
  const vm = useFormTemplateCatalogVM({ service });
  const [panelOpen, setPanelOpen] = React.useState(false);
  const [isSaving, setIsSaving] = React.useState(false);
  const [mutationError, setMutationError] = React.useState<string>();

  const createDraft = async (draft: IFormTemplateVersion): Promise<void> => {
    setIsSaving(true);
    setMutationError(undefined);
    try {
      const saved = await service.saveDraft(draft);
      setPanelOpen(false);
      await vm.reload();
      navigate(`/admin/form-templates/${encodeURIComponent(saved.templateCode)}/${saved.version}`);
    } catch (reason) {
      setMutationError(reason instanceof Error ? reason.message : "Không thể tạo bản nháp.");
    } finally {
      setIsSaving(false);
    }
  };

  if (vm.isLoading) return <PageState kind="loading" message="Đang tải danh sách mẫu biểu mẫu..." />;
  if (vm.error) return <PageState kind="error" message={vm.error} />;

  return (
    <>
      {mutationError && (
        <MessageBar messageBarType={MessageBarType.error}>{mutationError}</MessageBar>
      )}
      <FormTemplateCatalog
        templates={vm.templates}
        search={vm.search}
        onSearch={vm.setSearch}
        onOpen={(template) =>
          navigate(`/admin/form-templates/${encodeURIComponent(template.templateCode)}/${template.version}`)}
        onAdd={() => setPanelOpen(true)}
        onEmailTemplates={() => navigate("/admin/email-templates")}
      />
      <FormTemplateDraftPanel
        open={panelOpen}
        isSaving={isSaving}
        onDismiss={() => setPanelOpen(false)}
        onCreate={(draft) => {
          void createDraft(draft);
        }}
      />
    </>
  );
};

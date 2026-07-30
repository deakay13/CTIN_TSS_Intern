import * as React from "react";
import { useNavigate } from "react-router-dom";
import { PageState } from "@core/ui/page/PageState";
import { FormTemplateCatalog } from "../components/FormTemplateCatalog/FormTemplateCatalog";
import { FormTemplateDraftPanel } from "../components/FormTemplateCatalog/FormTemplateDraftPanel";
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

  const createFamily = async (
    draft: Parameters<typeof vm.createFamily>[0],
  ): Promise<void> => {
    const saved = await vm.createFamily(draft);
    if (saved) {
      setPanelOpen(false);
      navigate(`/admin/form-templates/${encodeURIComponent(saved.templateCode)}/${saved.version}`);
    }
  };

  if (vm.isLoading) return <PageState kind="loading" message="Đang tải danh sách mẫu biểu mẫu..." />;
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
      <FormTemplateCatalog
        templates={vm.templates}
        search={vm.search}
        onSearch={vm.setSearch}
        onOpen={(template) =>
          navigate(`/admin/form-templates/${encodeURIComponent(template.templateCode)}/${template.version}`)}
        onAdd={() => {
          vm.dismissMutationError();
          vm.clearDraftFindings();
          setPanelOpen(true);
        }}
        onEmailTemplates={() => navigate("/admin/email-templates")}
      />
      <FormTemplateDraftPanel
        open={panelOpen}
        isSaving={vm.isSaving}
        error={vm.mutationError}
        findings={vm.draftFindings}
        onDismiss={() => {
          vm.clearDraftFindings();
          setPanelOpen(false);
        }}
        onDismissError={vm.dismissMutationError}
        onClearFindings={vm.clearDraftFindings}
        onCreate={(draft) => {
          void createFamily(draft);
        }}
      />
    </>
  );
};

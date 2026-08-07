import * as React from "react";
import { useNavigate } from "react-router-dom";
import { PageState } from "@core/ui/page/PageState";
import { FormTemplateCatalog } from "../components/FormTemplateCatalog/FormTemplateCatalog";
import { FormTemplateDraftPanel } from "../components/FormTemplateCatalog/FormTemplateDraftPanel";
import type { IFrmScopeCatalogPort } from "../contracts/IFrmScopeCatalogPort";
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

  const handleEdit = async (template: typeof vm.templates[number]): Promise<void> => {
    if (template.status === "Draft") {
      navigate(`/admin/form-templates/${encodeURIComponent(template.templateCode)}/${template.version}`);
      return;
    }
    const nextDraft = await vm.createNextDraft(template.templateCode);
    if (nextDraft) {
      navigate(`/admin/form-templates/${encodeURIComponent(nextDraft.templateCode)}/${nextDraft.version}`);
    }
  };

  const handlePreview = (template: typeof vm.templates[number]): void => {
    navigate(`/admin/form-templates/${encodeURIComponent(template.templateCode)}/${template.version}/preview`);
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
        pageIndex={vm.pageIndex}
        pageSize={vm.pageSize}
        totalPages={vm.totalPages}
        totalItems={vm.totalItems}
        onPageChange={vm.setPageIndex}
        onPageSizeChange={vm.setPageSize}
        onSearch={vm.setSearch}
        onOpen={(template) =>
          navigate(`/admin/form-templates/${encodeURIComponent(template.templateCode)}/${template.version}`)}
        onEdit={(template) => void handleEdit(template)}
        onPreview={handlePreview}
        onPublish={(template) => void vm.publishTemplate(template)}
        onArchive={(template) => void vm.archiveTemplate(template)}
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
        scopeCatalogPort={(service as unknown as { scopes?: IFrmScopeCatalogPort }).scopes}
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

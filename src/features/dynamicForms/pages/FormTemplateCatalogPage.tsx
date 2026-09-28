import * as React from "react";
import { useNavigate } from "react-router-dom";
import { MessageBar, MessageBarType } from "@fluentui/react";
import { PageState } from "@core/ui/page/PageState";
import { useIsMobile } from "@core/hooks";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";
import { ConfirmDialog } from "@core/ui/fields";
import { useToast } from "@core/ui/Toast";
import { FormTemplateCatalog } from "../components/FormTemplateCatalog/FormTemplateCatalog";
import { FormTemplateDraftPanel } from "../components/FormTemplateCatalog/FormTemplateDraftPanel";
import { FormTemplateHistoryPanel } from "../components/FormTemplateHistoryPanel/FormTemplateHistoryPanel";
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
  const toast = useToast();
  const vm = useFormTemplateCatalogVM({ service });
  const isMobile = useIsMobile(768);
  const [panelOpen, setPanelOpen] = React.useState(false);
  const [historyTemplate, setHistoryTemplate] = React.useState<typeof vm.templates[number]>();
  const [reopenTemplate, setReopenTemplate] = React.useState<typeof vm.templates[number]>();

  React.useEffect(() => {
    if (vm.mutationError) toast.error(vm.mutationError, { title: "Thao tác biểu mẫu thất bại" });
  }, [toast, vm.mutationError]);

  const createFamily = async (
    draft: Parameters<typeof vm.createFamily>[0],
  ): Promise<void> => {
    const saved = await vm.createFamily(draft);
    if (saved) {
      toast.success("Đã tạo biểu mẫu.", { title: "Thành công" });
      setPanelOpen(false);
      navigate(`/admin/form-templates/${encodeURIComponent(saved.templateCode)}`);
    }
  };

  const handleEdit = async (template: typeof vm.templates[number]): Promise<void> => {
    if (template.status === "Draft") {
      navigate(`/admin/form-templates/${encodeURIComponent(template.templateCode)}`);
      return;
    }
    setReopenTemplate(template);
  };

  const confirmReopen = async (): Promise<void> => {
    if (!reopenTemplate) return;
    const nextDraft = await vm.reopenAsDraft(reopenTemplate.templateCode);
    if (nextDraft) {
      toast.success("Đã chuyển biểu mẫu về bản nháp.", { title: "Thành công" });
      setReopenTemplate(undefined);
      navigate(`/admin/form-templates/${encodeURIComponent(nextDraft.templateCode)}`);
    }
  };

  const handleHistory = (template: typeof vm.templates[number]): void => {
    if (!template.id) return;
    setHistoryTemplate(template);
    void vm.loadHistory(template.id);
  };

  const handlePreview = (template: typeof vm.templates[number]): void => {
    navigate(`/admin/form-templates/${encodeURIComponent(template.templateCode)}/preview`);
  };

  const mobileActions = React.useMemo<readonly IMobileActionItem[]>(() => [
    {
      id: "frm-templates:create",
      label: "Thêm biểu mẫu",
      iconName: "Add",
      intent: "primary",
      visible: vm.canManageTemplates,
      onInvoke: () => {
        vm.dismissMutationError();
        vm.clearDraftFindings();
        setPanelOpen(true);
      },
      ariaLabel: "Thêm biểu mẫu mới",
    },
    {
      id: "frm-templates:refresh",
      label: "Làm mới",
      iconName: "Refresh",
      onInvoke: vm.reload,
      loading: vm.isLoading,
      disabled: vm.isLoading,
      ariaLabel: "Làm mới danh sách biểu mẫu",
    },
  ], [vm.canManageTemplates, vm.clearDraftFindings, vm.dismissMutationError, vm.isLoading, vm.reload]);
  useRegisterMobileActions("frm-templates", mobileActions);

  if (vm.isLoading && vm.templates.length === 0) return <PageState kind="loading" message="Đang tải danh sách biểu mẫu..." />;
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
      {vm.mutationError && !panelOpen && (
        <MessageBar
          messageBarType={MessageBarType.error}
          onDismiss={vm.dismissMutationError}
          dismissButtonAriaLabel="Đóng thông báo lỗi"
        >
          {vm.mutationError}
        </MessageBar>
      )}
      <FormTemplateCatalog
        templates={vm.templates}
        search={vm.search}
        pageIndex={vm.pageIndex}
        pageSize={vm.pageSize}
        totalPages={vm.totalPages}
        totalItems={vm.totalItems}
        isLoading={vm.isLoading}
        isSaving={vm.isSaving}
        onReload={vm.reload}
        onPageChange={vm.setPageIndex}
        onPageSizeChange={vm.setPageSize}
        onSearch={vm.setSearch}
        onOpen={(template) =>
          navigate(`/admin/form-templates/${encodeURIComponent(template.templateCode)}`)}
        onEdit={vm.canManageTemplates
          ? (template) => void handleEdit(template)
          : undefined}
        onPreview={handlePreview}
        onArchive={vm.canManageTemplates
          ? (template) => void vm.archiveTemplate(template).then((archived) => {
            if (archived) toast.success("Đã lưu trữ biểu mẫu.", { title: "Thành công" });
          })
          : undefined}
        onHistory={handleHistory}
        canEditTemplate={vm.canEditTemplate}
        canArchiveTemplate={vm.canArchiveTemplate}
        onAdd={!isMobile && vm.canManageTemplates
          ? () => {
            vm.dismissMutationError();
            vm.clearDraftFindings();
            setPanelOpen(true);
          }
          : undefined}
        onEmailTemplates={() => navigate("/admin/email-templates")}
      />
      {vm.canManageTemplates && (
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
      )}
      <FormTemplateHistoryPanel
        template={historyTemplate}
        revisions={vm.history}
        isLoading={vm.isHistoryLoading}
        error={vm.historyError}
        onDismiss={() => setHistoryTemplate(undefined)}
        onRetry={() => {
          if (historyTemplate?.id) void vm.loadHistory(historyTemplate.id);
        }}
      />
      {vm.canManageTemplates && (
        <ConfirmDialog
          open={!!reopenTemplate}
          title="Chỉnh sửa bản nháp"
          subText="Biểu mẫu sẽ được chuyển về trạng thái Bản nháp và tạm thời không được runtime sử dụng cho tới khi phát hành lại."
          confirmLabel="Chuyển về bản nháp"
          cancelLabel="Hủy"
          onConfirm={() => void confirmReopen()}
          onCancel={() => setReopenTemplate(undefined)}
        />
      )}
    </>
  );
};

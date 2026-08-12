import * as React from "react";
import { useIsMobile, useUnsavedChangesGuard } from "@core/hooks";
import { PageLayout } from "@core/ui/page/PageLayout";
import ActionButton from "@core/ui/buttons/ActionButton";
import { ToastContainer, type IToast } from "@core/ui/Toast";
import { SUPPORT_REGIONS, formatRegionDisplay, type SupportRegion } from "@features/supportCore";
import type { ISupportProject } from "../models/ISupportProject";
import type { ISupportCatalogManagement } from "../models/ISupportCatalogManagement";
import type { ISupportCategory } from "../models/ISupportCategory";
import SupportProjectService from "../services/SupportProjectService";
import { useCatalogEditorVM } from "../viewmodels/useCatalogEditorVM";
import { ExcelImportModal } from "../components/ExcelImportModal";
import CatalogOverflowActions from "../components/CatalogOverflowActions";
import type { ISupportAccess } from "@features/supportAccess";
import { useMdmAccess } from "../ui/MdmAccessContext";
import { MDM_PERMISSION_ACTION_CODES } from "../constants";

import { PaginationControls, usePagination } from "@core/ui/pagination";
import { useProjectForm, EMPTY_DRAFT } from "../viewmodels/useProjectForm";
import { useProjectList } from "../viewmodels/useProjectList";
import { ProjectTable } from "../components/ProjectManager/ProjectTable";
import { ProjectFilterBar } from "../components/ProjectManager/ProjectFilterBar";
import { ProjectFormModal } from "../components/ProjectManager/ProjectFormModal";
import { parseDateFilter, formatDateDisplay } from "../helpers/utils";

export interface ISupportProjectsPageProps {
  projects?: readonly ISupportProject[];
  catalog?: ISupportCatalogManagement;
  access?: ISupportAccess;
}

const ReadOnlyProjects: React.FC<{ projects: readonly ISupportProject[] }> = ({ projects }) => {
  const isMobile = useIsMobile(768);
  const vm = { records: projects };
  const listVM = useProjectList(vm, []);
  const pagination = usePagination<ISupportProject>(listVM.filteredProjects, 10);

  const totalCount = projects.length;
  const activeCount = projects.filter((p) => p.isActive).length;
  const inactiveCount = projects.filter((p) => !p.isActive).length;

  const regionOptions = [{ value: "", label: "Tất cả" }, ...SUPPORT_REGIONS.map((r) => ({ value: r, label: formatRegionDisplay(r as any) }))];
  const statusOptions = [{ value: "all", label: "Tất cả" }, { value: "active", label: "Đang áp dụng" }, { value: "inactive", label: "Ngưng áp dụng" }, { value: "expired", label: "Hết hạn" }];

  return (
    <PageLayout title="Hỗ trợ dự án" description="Quản lý danh sách và thông tin chi tiết của các Dự án hỗ trợ.">
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3, 1fr)", gap: isMobile ? "12px" : "16px", marginBottom: "0px", width: "100%", boxSizing: "border-box" }}>
        <div style={{ background: "#ffffff", padding: "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600 }}>TỔNG SỐ DỰ ÁN</div>
          <div style={{ fontSize: "26px", fontWeight: 700, color: "#0078d4" }}>{totalCount}</div>
        </div>
        <div style={{ background: "#ffffff", padding: "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600 }}>ĐANG ÁP DỤNG</div>
          <div style={{ fontSize: "26px", fontWeight: 700, color: "#107c41" }}>{activeCount}</div>
        </div>
        <div style={{ background: "#ffffff", padding: "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600 }}>NGƯNG ÁP DỤNG</div>
          <div style={{ fontSize: "26px", fontWeight: 700, color: "#a80000" }}>{inactiveCount}</div>
        </div>
      </div>
      <div style={{ background: "#ffffff", padding: isMobile ? "14px" : "20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)", width: "100%", boxSizing: "border-box", overflow: "hidden", marginTop: "16px" }}>
        <ProjectFilterBar isMobile={isMobile} {...listVM} regionOptions={regionOptions} statusOptions={statusOptions} />
        <ProjectTable projects={pagination.paginatedItems} hasManageRole={false} onEdit={() => {}} />
        <PaginationControls
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          pageSize={pagination.pageSize}
          totalItems={listVM.filteredProjects.length}
          onPageChange={pagination.setCurrentPage}
          onPageSizeChange={pagination.setPageSize}
          unit="dự án"
        />
      </div>
    </PageLayout>
  );
};

const ManagedProjects: React.FC<{ catalog: ISupportCatalogManagement, access?: ISupportAccess }> = ({ catalog, access }) => {
  const isMobile = useIsMobile(768);
  const isTablet = useIsMobile(1024) && !isMobile;
  const service = React.useMemo(() => new SupportProjectService(catalog), [catalog]);
  const editor = React.useMemo(() => ({ list: () => catalog.listProjects(), save: (draft: any, id?: number) => service.save(draft, id) }), [catalog, service]);
  const vm = useCatalogEditorVM(editor);

  const [dynamicSlaOptions, setDynamicSlaOptions] = React.useState<any[]>([]);
  const [dynamicSupportTeamOptions, setDynamicSupportTeamOptions] = React.useState<any[]>([]);
  const [dynamicCategories, setDynamicCategories] = React.useState<readonly ISupportCategory[]>([]);

  const { access: mdmAccess } = useMdmAccess();
  const hasManageRole = mdmAccess.can(MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_MANAGE);

  React.useEffect(() => {
    let mounted = true;
    catalog.listCategories().then(c => { if (mounted) setDynamicCategories(c || []); }).catch(() => {});
    if (typeof (catalog as any).getSlaOptions === "function") (catalog as any).getSlaOptions().then((o: any) => { if (mounted && o?.length) setDynamicSlaOptions(o); }).catch(() => {});
    if (typeof (catalog as any).getSupportTeamOptions === "function") (catalog as any).getSupportTeamOptions().then((o: any) => { if (mounted && o?.length) setDynamicSupportTeamOptions(o); }).catch(() => {});
    return () => { mounted = false; };
  }, [catalog]);

  const [toasts, setToasts] = React.useState<IToast[]>([]);
  const addToast = (type: any, title: string, message: string) => setToasts(prev => [...prev, { id: `toast-${Date.now()}`, type, title, message, duration: 4000 }]);
  const removeToast = (id: string) => setToasts(prev => prev.filter(t => t.id !== id));

  const listVM = useProjectList(vm, dynamicCategories as any[]);
  const pagination = usePagination<ISupportProject>(listVM.filteredProjects, 10);
  const formVM = useProjectForm(async (draft, id) => {
    const saved = await vm.save(draft, id);
    if (saved) addToast("success", "Thành công", id ? "Cập nhật thông tin Dự án thành công!" : "Tạo mới Dự án thành công!");
    return saved;
  }, parseDateFilter, formatDateDisplay, dynamicSlaOptions, dynamicSupportTeamOptions, dynamicCategories as any[], true, setDynamicSlaOptions, setDynamicSupportTeamOptions, catalog);

  useUnsavedChangesGuard(formVM.draft, EMPTY_DRAFT, formVM.isModalOpen);

  const totalCount = vm.records.length;
  const activeCount = vm.records.filter((p) => p.isActive).length;
  const inactiveCount = vm.records.filter((p) => !p.isActive).length;

  const regionOptions = [{ value: "", label: "Tất cả" }, ...SUPPORT_REGIONS.map((r) => ({ value: r, label: formatRegionDisplay(r as any) }))];
  const statusOptions = [{ value: "all", label: "Tất cả" }, { value: "active", label: "Đang áp dụng" }, { value: "inactive", label: "Ngưng áp dụng" }, { value: "expired", label: "Hết hạn" }];

  return (
    <PageLayout title="Hỗ trợ dự án" description="Quản lý danh sách và thông tin chi tiết của các Dự án hỗ trợ.">
      <ToastContainer toasts={toasts} position="top-right" onRemoveToast={removeToast} />
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3, 1fr)", gap: isMobile ? "12px" : "16px", marginBottom: "0px", width: "100%", boxSizing: "border-box" }}>
        <div style={{ background: "#ffffff", padding: "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600 }}>TỔNG SỐ DỰ ÁN</div>
          <div style={{ fontSize: "26px", fontWeight: 700, color: "#0078d4" }}>{totalCount}</div>
        </div>
        <div style={{ background: "#ffffff", padding: "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600 }}>ĐANG ÁP DỤNG</div>
          <div style={{ fontSize: "26px", fontWeight: 700, color: "#107c41" }}>{activeCount}</div>
        </div>
        <div style={{ background: "#ffffff", padding: "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600 }}>NGƯNG ÁP DỤNG</div>
          <div style={{ fontSize: "26px", fontWeight: 700, color: "#a80000" }}>{inactiveCount}</div>
        </div>
      </div>
      <div style={{ background: "#ffffff", padding: isMobile ? "14px" : "20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)", width: "100%", boxSizing: "border-box", overflow: "hidden", marginTop: "16px" }}>
        <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: "16px" }}>
          {hasManageRole && <ActionButton variant="full" iconName="Add" label="Thêm dự án mới" onClick={formVM.openAddModal} />}
        </div>
        <ProjectFilterBar isMobile={isMobile} {...listVM} regionOptions={regionOptions} statusOptions={statusOptions} />
        <ProjectTable projects={pagination.paginatedItems} hasManageRole={hasManageRole} onEdit={formVM.openEditModal} />
        <PaginationControls
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          pageSize={pagination.pageSize}
          totalItems={listVM.filteredProjects.length}
          onPageChange={pagination.setCurrentPage}
          onPageSizeChange={pagination.setPageSize}
          unit="dự án"
        />
      </div>
      <ProjectFormModal
        isOpen={formVM.isModalOpen} onClose={() => formVM.setIsModalOpen(false)} editingId={formVM.editingId}
        draft={formVM.draft} setDraft={formVM.setDraft} formError={formVM.formError} vmError={vm.error}
        isSaving={vm.isSaving} onSubmit={formVM.handleSave} isMobile={isMobile} isTablet={isTablet} canActivateProject={true}
        regionOptions={regionOptions} dynamicCategories={dynamicCategories} dynamicSlaOptions={dynamicSlaOptions} dynamicSupportTeamOptions={dynamicSupportTeamOptions}
      />
    </PageLayout>
  );
};

export const SupportProjectsPage: React.FC<ISupportProjectsPageProps> = ({ projects, catalog, access }) => {
  if (catalog) return <ManagedProjects catalog={catalog} access={access} />;
  return <ReadOnlyProjects projects={projects || []} />;
};

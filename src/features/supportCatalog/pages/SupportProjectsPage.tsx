import * as React from "react";
import { useIsMobile, useUnsavedChangesGuard } from "@core/hooks";
import { PageLayout } from "@core/ui/page/PageLayout";
import ActionButton from "@core/ui/buttons/ActionButton";
import { ToastContainer, type IToast } from "@core/ui/Toast";
import type { ISupportProject } from "../models/ISupportProject";
import type { ISupportCatalogManagement } from "../models/ISupportCatalogManagement";
import type { ISupportCategory } from "../models/ISupportCategory";
import SupportProjectService from "../services/SupportProjectService";
import { useCatalogCursorPagedEditorVM } from "../viewmodels/useCatalogCursorPagedEditorVM";
import { ExcelImportModal } from "../components/ExcelImportModal";
import type { ISupportAccess } from "@features/supportAccess";
import { useMdmAccess } from "../ui/MdmAccessContext";
import { MDM_PERMISSION_ACTION_CODES } from "../constants";
import { useMdmContextQuery } from "../viewmodels/useMdmContextQuery";
import { useMdmDestinationAccessVM } from "../viewmodels/useMdmNavigationVM";
import {
  buildAssetsByProjectPath,
  buildCustomerPath,
  type IMdmListContextFilter,
} from "../navigation/mdmNavigation";
import { type MdmGuidedCreationIntent } from "../navigation/mdmGuidedCreation";
import { resolveProjectCustomer } from "../helpers/projectCustomerResolver";
import { useMdmGuidedCreationIntent } from "../viewmodels/useMdmGuidedCreationIntent";
import { InlineAlert } from "@core/ui/InlineAlert";

import { PaginationControls, usePagination } from "@core/ui/pagination";
import { useProjectForm, EMPTY_DRAFT } from "../viewmodels/useProjectForm";
import { useProjectList, useProjectListFilters } from "../viewmodels/useProjectList";
import { CatalogCursorPagination } from "../components/CatalogCursorPagination";
import { ProjectTable } from "../components/ProjectManager/ProjectTable";
import { ProjectFilterBar } from "../components/ProjectManager/ProjectFilterBar";
import { ProjectFormModal } from "../components/ProjectManager/ProjectFormModal";
import { parseDateFilter, formatDateDisplay } from "../helpers/utils";
import { SUPPORT_REGIONS, formatRegionDisplay } from "@features/supportCore";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";

export interface ISupportProjectsPageProps {
  projects?: readonly ISupportProject[];
  catalog?: ISupportCatalogManagement;
  access?: ISupportAccess;
}

interface IProjectNavigationProps {
  readonly contextFilter: IMdmListContextFilter;
  readonly hasContext: boolean;
  readonly onClearContext: () => void;
  readonly canViewAssets: boolean;
  readonly canViewCustomers: boolean;
  readonly canCreateProjects: boolean;
  readonly guidedIntent?: MdmGuidedCreationIntent;
  clearGuidedIntent(): void;
}

const ReadOnlyProjects: React.FC<
  { projects: readonly ISupportProject[] } & IProjectNavigationProps
> = ({
  projects,
  contextFilter,
  hasContext,
  onClearContext,
  canViewAssets,
  canCreateProjects: _canCreateProjects,
  guidedIntent: _guidedIntent,
  clearGuidedIntent: _clearGuidedIntent,
}) => {
  const isMobile = useIsMobile(768);
  const isTablet = useIsMobile(1024) && !isMobile;
  const vm = { records: projects };
  const listVM = useProjectList(vm, [], contextFilter);
  const pagination = usePagination<ISupportProject>(
    listVM.filteredProjects,
    10,
    [
      contextFilter.customerCode,
      contextFilter.projectId,
      contextFilter.invalid,
    ],
  );
  const contextProjectLabel =
    listVM.contextProjectCode || `#${contextFilter.projectId || ""}`;
  const contextMessage =
    contextFilter.customerCode && contextFilter.projectId
      ? `Đang xem Dự án ${contextProjectLabel} của Khách hàng ${contextFilter.customerCode}`
      : contextFilter.customerCode
      ? `Đang xem Dự án của Khách hàng ${contextFilter.customerCode}`
      : `Đang xem Dự án ${contextProjectLabel}`;

  const totalCount = projects.length;

  const regionOptions = [{ value: "", label: "Tất cả" }, ...SUPPORT_REGIONS.map((r) => ({ value: r, label: formatRegionDisplay(r as any) }))];
  const statusOptions = [{ value: "all", label: "Tất cả" }, { value: "active", label: "Đang áp dụng" }, { value: "inactive", label: "Ngưng áp dụng" }, { value: "expired", label: "Hết hạn" }];

  return (
    <PageLayout title="Hỗ trợ dự án" description="Quản lý danh sách và thông tin chi tiết của các Dự án hỗ trợ.">
      <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "16px", marginBottom: "0px", width: "100%", boxSizing: "border-box" }}>
        <div style={{ background: "#ffffff", padding: "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600 }}>TỔNG SỐ DỰ ÁN</div>
          <div style={{ fontSize: "26px", fontWeight: 700, color: "#0078d4" }}>{totalCount}</div>
        </div>
      </div>
      <div style={{ background: "#ffffff", padding: isMobile ? "14px" : "20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)", width: "100%", boxSizing: "border-box", overflow: "hidden", marginTop: "16px" }}>
        <ProjectFilterBar
          isMobile={isMobile}
          contextFilter={
            hasContext
              ? { message: contextMessage, invalid: contextFilter.invalid, hasMatches: listVM.contextMatchCount > 0, onClear: onClearContext }
              : undefined
          }
          searchTerm={listVM.searchTerm}
          setSearchTerm={listVM.setSearchTerm}
          selectedRegion={listVM.selectedRegion}
          setSelectedRegion={listVM.setSelectedRegion}
          regionOptions={regionOptions}
          selectedStatus={listVM.selectedStatus}
          setSelectedStatus={listVM.setSelectedStatus}
          statusOptions={statusOptions}
          startDate={listVM.startDate}
          setStartDate={listVM.setStartDate}
          endDate={listVM.endDate}
          setEndDate={listVM.setEndDate}
        />
        <ProjectTable
          projects={pagination.paginatedItems}
          isMobile={isMobile || isTablet}
          hasManageRole={false}
          onEdit={() => {}}
          getAssetsHref={
            canViewAssets
              ? (project) => buildAssetsByProjectPath(project.id)
              : undefined
          }
          emptyTitle={
            hasContext && listVM.contextMatchCount === 0
              ? "Không tìm thấy dự án theo liên kết"
              : undefined
          }
          emptyDescription={
            hasContext && listVM.contextMatchCount === 0
              ? "Không có Dự án phù hợp trong phạm vi dữ liệu của bạn."
              : undefined
          }
        />
        <PaginationControls
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          pageSize={pagination.pageSize}
          totalItems={listVM.filteredProjects.length}
          onPageChange={pagination.setCurrentPage}
          onPageSizeChange={pagination.setPageSize}
        />
      </div>
    </PageLayout>
  );
};

const ManagedProjects: React.FC<
  { catalog: ISupportCatalogManagement; access?: ISupportAccess } &
    IProjectNavigationProps
> = ({
  catalog,
  access,
  contextFilter,
  hasContext,
  onClearContext,
  canViewAssets,
  canViewCustomers,
  canCreateProjects,
  guidedIntent,
  clearGuidedIntent,
}) => {
  const isMobile = useIsMobile(768);
  const isTablet = useIsMobile(1024) && !isMobile;
  const [dynamicDeviceOptions, setDynamicDeviceOptions] = React.useState<any[]>([]);
  const [dynamicPoOptions, setDynamicPoOptions] = React.useState<any[]>([]);
  const [dynamicVendorOptions, setDynamicVendorOptions] = React.useState<any[]>([]);
  const [dynamicSlaOptions, setDynamicSlaOptions] = React.useState<any[]>([]);
  const [isSlaOptionsLoading, setIsSlaOptionsLoading] = React.useState(false);
  const [slaOptionsError, setSlaOptionsError] = React.useState<string>();
  const [dynamicCategories, setDynamicCategories] = React.useState<readonly ISupportCategory[]>([]);
  const [isCategoriesLoading, setIsCategoriesLoading] = React.useState(false);
  const [categoriesError, setCategoriesError] = React.useState<string>();

  const { access: mdmAccess } = useMdmAccess();
  const hasManageRole = mdmAccess.can(MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_MANAGE);
  const canImport = mdmAccess.can(MDM_PERMISSION_ACTION_CODES.MDM_IMPORT_EXECUTE);
  const service = React.useMemo(
    () => new SupportProjectService(catalog, mdmAccess),
    [catalog, mdmAccess],
  );
  const listFilters = useProjectListFilters(dynamicCategories, contextFilter);
  const editor = React.useMemo(() => ({
    list: () => catalog.listProjects(),
    listPage: catalog.listProjectsPage
      ? (request: { pageSize: number; nextLink?: string }) => catalog.listProjectsPage!({
        ...listFilters.pageRequest,
        ...request,
      })
      : undefined,
    save: (draft: any, id?: number) => service.save(draft, id),
  }), [catalog, listFilters.pageRequest, service]);
  const vm = useCatalogCursorPagedEditorVM(
    editor,
    "Không thể tải danh sách Dự án.",
  );

  const loadCategories = React.useCallback(async (): Promise<boolean> => {
    setIsCategoriesLoading(true);
    setCategoriesError(undefined);
    try {
      setDynamicCategories((await catalog.listCategories()) || []);
      return true;
    } catch {
      setCategoriesError("Không thể tải danh sách Khách hàng để tạo Dự án.");
      return false;
    } finally {
      setIsCategoriesLoading(false);
    }
  }, [catalog]);

  const loadSlaOptions = React.useCallback(async (): Promise<void> => {
    if (!catalog.getSlaOptions) {
      setSlaOptionsError("Không thể tải danh sách SLA mặc định.");
      return;
    }
    setIsSlaOptionsLoading(true);
    setSlaOptionsError(undefined);
    try {
      setDynamicSlaOptions(await catalog.getSlaOptions());
    } catch {
      setSlaOptionsError("Không thể tải danh sách SLA mặc định. Vui lòng thử lại.");
    } finally {
      setIsSlaOptionsLoading(false);
    }
  }, [catalog]);

  React.useEffect(() => {
    let mounted = true;
    loadCategories().then(() => { if (!mounted) return; }).catch(() => {});
    if (typeof (catalog as any).getPoOptions === "function") (catalog as any).getPoOptions().then((o: any) => { if (mounted && o?.length) setDynamicPoOptions(o); }).catch(() => {});
    if (typeof (catalog as any).getVendorOptions === "function") (catalog as any).getVendorOptions().then((o: any) => { if (mounted && o?.length) setDynamicVendorOptions(o); }).catch(() => {});
    loadSlaOptions().catch(() => {});
    return () => { mounted = false; };
  }, [catalog, loadSlaOptions]);

  const [toasts, setToasts] = React.useState<IToast[]>([]);
  const addToast = (type: any, title: string, message: string) => setToasts(prev => [...prev, { id: `toast-${Date.now()}`, type, title, message, duration: 4000 }]);
  const removeToast = (id: string) => setToasts(prev => prev.filter(t => t.id !== id));

  const filteredProjects = React.useMemo(
    () => listFilters.filterRecords(vm.records),
    [listFilters.filterRecords, vm.records],
  );
  const contextMatchCount = listFilters.getContextMatchCount(vm.records);
  const contextProjectCode = listFilters.getContextProjectCode(vm.records);
  const pagination = usePagination<ISupportProject>(
    filteredProjects,
    10,
    [
      contextFilter.customerCode,
      contextFilter.projectId,
      contextFilter.invalid,
    ],
  );
  const contextProjectLabel =
    contextProjectCode || `#${contextFilter.projectId || ""}`;
  const contextMessage =
    contextFilter.customerCode && contextFilter.projectId
      ? `Đang xem Dự án ${contextProjectLabel} của Khách hàng ${contextFilter.customerCode}`
      : contextFilter.customerCode
      ? `Đang xem Dự án của Khách hàng ${contextFilter.customerCode}`
      : `Đang xem Dự án ${contextProjectLabel}`;
  const formVM = useProjectForm(async (draft, id) => {
    const saved = await vm.save(draft, id);
    if (saved) {
      addToast("success", "Thành công", id ? "Cập nhật thông tin Dự án thành công!" : "Tạo mới Dự án thành công!");
    }
    return saved;
  }, parseDateFilter, formatDateDisplay, dynamicDeviceOptions, dynamicPoOptions, dynamicVendorOptions, dynamicCategories as any[], setDynamicDeviceOptions, setDynamicPoOptions, setDynamicVendorOptions, catalog);

  const ensureCategoriesLoaded = React.useCallback(async (): Promise<boolean> => {
    return dynamicCategories.length > 0 || await loadCategories();
  }, [dynamicCategories.length, loadCategories]);

  const openAddProject = React.useCallback(async (): Promise<void> => {
    if (await ensureCategoriesLoaded()) formVM.openAddModal();
  }, [ensureCategoriesLoaded, formVM.openAddModal]);

  const openEditProject = React.useCallback(async (project: ISupportProject): Promise<void> => {
    if (await ensureCategoriesLoaded()) await formVM.openEditModal(project);
  }, [ensureCategoriesLoaded, formVM.openEditModal]);

  const openImportProjects = React.useCallback(async (): Promise<void> => {
    if (await ensureCategoriesLoaded()) formVM.setIsImportModalOpen(true);
  }, [ensureCategoriesLoaded, formVM.setIsImportModalOpen]);
  const projectCreateRef = React.useRef(openAddProject);
  const projectImportRef = React.useRef(openImportProjects);
  const projectReloadRef = React.useRef(vm.reload);
  projectCreateRef.current = openAddProject;
  projectImportRef.current = openImportProjects;
  projectReloadRef.current = vm.reload;
  const mobileCreateProject = React.useCallback(() => projectCreateRef.current(), []);
  const mobileImportProjects = React.useCallback(() => projectImportRef.current(), []);
  const mobileRefreshProjects = React.useCallback(() => projectReloadRef.current(), []);

  const mobileActions = React.useMemo<readonly IMobileActionItem[]>(() => [
    {
      id: "support-projects:create",
      label: "Thêm dự án mới",
      iconName: "Add",
      intent: "primary",
      visible: hasManageRole,
      onInvoke: mobileCreateProject,
      ariaLabel: "Thêm dự án mới",
    },
    {
      id: "support-projects:import",
      label: "Import Excel",
      iconName: "ExcelDocument",
      visible: canImport,
      onInvoke: mobileImportProjects,
      ariaLabel: "Import dự án từ Excel",
    },
    {
      id: "support-projects:refresh",
      label: "Làm mới",
      iconName: "Refresh",
      disabled: vm.isLoading,
      loading: vm.isLoading,
      onInvoke: mobileRefreshProjects,
      ariaLabel: "Làm mới danh sách dự án",
    },
  ], [canImport, hasManageRole, mobileCreateProject, mobileImportProjects, mobileRefreshProjects, vm.isLoading]);
  useRegisterMobileActions("support-projects", mobileActions);

  React.useEffect(() => {
    if (!formVM.isImportModalOpen || dynamicDeviceOptions.length > 0) return;
    if (typeof (catalog as any).getDeviceOptions !== "function") return;
    let mounted = true;
    (catalog as any).getDeviceOptions()
      .then((options: any[]) => { if (mounted && options?.length) setDynamicDeviceOptions(options); })
      .catch(() => {});
    return () => { mounted = false; };
  }, [catalog, dynamicDeviceOptions.length, formVM.isImportModalOpen]);

  React.useEffect(() => {
    if (!guidedIntent || guidedIntent.kind !== "createProjectForCustomer") return;
    if (!canCreateProjects) {
      clearGuidedIntent();
      return;
    }
    if (isCategoriesLoading || categoriesError) return;
    if (dynamicCategories.length === 0) {
      void loadCategories();
      return;
    }
    const normalizedCode = guidedIntent.customerCode.trim().toLowerCase();
    if (
      contextFilter.invalid ||
      contextFilter.customerCode?.trim().toLowerCase() !== normalizedCode
    ) {
      addToast("warning", "Không thể tạo Dự án", "Liên kết tạo Dự án không còn hợp lệ.");
      clearGuidedIntent();
      return;
    }
    const matches = dynamicCategories.filter(
      (customer) =>
        customer.isActive === true &&
        customer.code.trim().toLowerCase() === normalizedCode,
    );
    if (matches.length === 1) formVM.openAddModalForCustomer(matches[0]);
    else addToast("warning", "Không thể tạo Dự án", "Không tìm thấy Khách hàng phù hợp trong phạm vi dữ liệu của bạn.");
    clearGuidedIntent();
  }, [
    canCreateProjects,
    categoriesError,
    clearGuidedIntent,
    contextFilter.customerCode,
    contextFilter.invalid,
    dynamicCategories,
    formVM.openAddModalForCustomer,
    guidedIntent,
    isCategoriesLoading,
    loadCategories,
  ]);

  useUnsavedChangesGuard(formVM.draft, EMPTY_DRAFT, formVM.isModalOpen);

  const totalCount = vm.records.length;

  const existingProjectCodes = React.useMemo(() => {
    const set = new Set<string>();
    vm.records.forEach((r) => set.add(r.code.toLowerCase()));
    return set;
  }, [vm.records]);

  const deviceSerialSet = React.useMemo(() => {
    const set = new Set<string>();
    dynamicDeviceOptions.forEach((d: any) => {
      if (d.serial) set.add(d.serial.trim().toLowerCase());
    });
    return set;
  }, [dynamicDeviceOptions]);

  const customerCodeSet = React.useMemo(() => {
    const set = new Set<string>();
    dynamicCategories.forEach((c) => {
      if (c.code) set.add(c.code.toLowerCase());
      if (c.name) set.add(c.name.toLowerCase());
    });
    return set;
  }, [dynamicCategories]);

  const poCodeSet = React.useMemo(() => {
    const set = new Set<string>();
    dynamicPoOptions.forEach((p: any) => {
      if (p.label) {
        set.add(p.label.split(" - ")[0].trim().toLowerCase());
        set.add(p.label.toLowerCase());
      }
    });
    return set;
  }, [dynamicPoOptions]);

  const vendorCodeSet = React.useMemo(() => {
    const set = new Set<string>();
    dynamicVendorOptions.forEach((s: any) => {
      if (s.vendorID) set.add(s.vendorID.trim().toLowerCase());
      if (s.label) {
        set.add(s.label.split(" - ")[0].trim().toLowerCase());
        set.add(s.label.toLowerCase());
      }
    });
    return set;
  }, [dynamicVendorOptions]);

  const handleImportProjects = async (validRows: any[]) => {
    let successCount = 0; const errorsList: string[] = [];

    const grouped: Record<string, any[]> = {};
    for (const row of validRows) {
      const code = (row.code || "").trim().toLowerCase();
      if (!code) continue;
      if (!grouped[code]) grouped[code] = [];
      grouped[code].push(row);
    }

    for (const [codeLower, rows] of Object.entries(grouped)) {
      const firstRow = rows[0];
      try {
        const saved = await service.import({
          code: firstRow.code || "",
          projectName: firstRow.name || firstRow.projectName || firstRow.code || "",
          customerName: firstRow.customerCode || firstRow.customerName || "",
          customerServiceStartAt: firstRow.serviceStartDate ? new Date(firstRow.serviceStartDate) : new Date(),
          customerServiceEndAt: firstRow.serviceEndDate ? new Date(firstRow.serviceEndDate) : new Date(),
          vendorServiceStartAt: firstRow.vendorServiceStartAt || firstRow.supStartDate ? new Date(firstRow.vendorServiceStartAt || firstRow.supStartDate) : undefined,
          vendorServiceEndAt: firstRow.vendorServiceEndAt || firstRow.supEndDate ? new Date(firstRow.vendorServiceEndAt || firstRow.supEndDate) : undefined,
          deviceSerialNumber: firstRow.deviceSerialNumber || firstRow.serialNumber || "",
          poCode: firstRow.poId || firstRow.poCode || "",
          vendorID: firstRow.vendorId || firstRow.vendorID || "",
          customerWarning: firstRow.customerWarning || "",
          vendorWarning: firstRow.vendorWarning || "",
        });
        if (!saved) throw new Error(vm.error || "Không thể lưu dữ liệu dự án.");
        
        const serialNumbers = rows.map(r => r.deviceSerialNumber || r.serialNumber || "").filter(Boolean);
        if (serialNumbers.length > 0 && catalog.linkDevicesToProject) {
           await catalog.linkDevicesToProject(saved.id, serialNumbers);
        }

        successCount++;
      } catch (err: any) {
        errorsList.push(`Dự án "${firstRow.code || firstRow.name}": ${err.message || String(err)}`);
      }
    }
    await vm.reload();
    if (successCount > 0) {
      addToast("success", "Thành công", `Đã nhập thành công ${successCount} dự án vào hệ thống!`);
    }
    if (errorsList.length > 0) {
      addToast("error", "Lỗi", `Có ${errorsList.length} dự án lỗi: ${errorsList.slice(0, 3).join(", ")}${errorsList.length > 3 ? "..." : ""}`);
    }
  };

  const regionOptions = [{ value: "", label: "Tất cả" }, ...SUPPORT_REGIONS.map((r) => ({ value: r, label: formatRegionDisplay(r as any) }))];
  const statusOptions = [{ value: "all", label: "Tất cả" }, { value: "active", label: "Đang áp dụng" }, { value: "inactive", label: "Ngưng áp dụng" }, { value: "expired", label: "Hết hạn" }];

  return (
    <PageLayout title="Hỗ trợ dự án" description="Quản lý danh sách và thông tin chi tiết của các Dự án hỗ trợ.">
      <ToastContainer toasts={toasts} position="top-right" onRemoveToast={removeToast} />
      {vm.error && !isMobile && (
        <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "16px" }}>
          <InlineAlert type="error" message={vm.error} />
          <ActionButton variant="ghost" iconName="Refresh" label="Thử lại" onClick={vm.reload} />
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: "16px", marginBottom: "0px", width: "100%", boxSizing: "border-box" }}>
        <div style={{ background: "#ffffff", padding: "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600 }}>{vm.isCursorPaging ? "DỰ ÁN ĐANG HIỂN THỊ" : "TỔNG SỐ DỰ ÁN"}</div>
          <div style={{ fontSize: "26px", fontWeight: 700, color: "#0078d4" }}>{totalCount}</div>
        </div>
      </div>
      <div style={{ background: "#ffffff", padding: isMobile ? "14px" : "20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)", width: "100%", boxSizing: "border-box", overflow: "hidden", marginTop: "16px" }}>
        {categoriesError && guidedIntent?.kind === "createProjectForCustomer" && (
          <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "16px" }}>
            <InlineAlert type="error" message={categoriesError} />
            <ActionButton variant="ghost" iconName="Refresh" label="Thử lại" onClick={() => { void loadCategories(); }} />
          </div>
        )}
        <ProjectFilterBar
          isMobile={isMobile}
          contextFilter={
            hasContext
              ? { message: contextMessage, invalid: contextFilter.invalid, hasMatches: contextMatchCount > 0, onClear: onClearContext }
              : undefined
          }
          searchTerm={listFilters.searchTerm}
          setSearchTerm={listFilters.setSearchTerm}
          selectedRegion={listFilters.selectedRegion}
          setSelectedRegion={listFilters.setSelectedRegion}
          regionOptions={regionOptions}
          selectedStatus={listFilters.selectedStatus}
          setSelectedStatus={listFilters.setSelectedStatus}
          statusOptions={statusOptions}
          startDate={listFilters.startDate}
          setStartDate={listFilters.setStartDate}
          endDate={listFilters.endDate}
          setEndDate={listFilters.setEndDate}
          actionButtons={isMobile ? undefined : (
            hasManageRole || canImport ? (
              <>
                <style>{`
                  .excel-import-btn {
                    background-color: #f0fdf4 !important;
                    color: #107c41 !important;
                    border: 1px solid #107c41 !important;
                    font-weight: 600 !important;
                  }
                  .excel-import-btn:hover {
                    background-color: #dcfce7 !important;
                    color: #15803d !important;
                    border-color: #15803d !important;
                  }
                `}</style>
                {canImport && <ActionButton
                  variant="ghost"
                  iconName="ExcelDocument"
                  label="Import Excel"
                  className="excel-import-btn"
                  loading={isCategoriesLoading}
                  onClick={openImportProjects}
                />}
                {hasManageRole && <ActionButton
                  variant="full"
                  iconName="Add"
                  label="Thêm dự án mới"
                  loading={isCategoriesLoading}
                  onClick={openAddProject}
                />}
              </>
            ) : undefined
          )}
        />
        <ProjectTable
          projects={vm.isCursorPaging ? filteredProjects : pagination.paginatedItems}
          isMobile={isMobile || isTablet}
          hasManageRole={hasManageRole}
          loading={vm.isLoading}
          onEdit={openEditProject}
          getAssetsHref={
            canViewAssets
              ? (project) => buildAssetsByProjectPath(project.id)
              : undefined
          }
          getCustomerHref={
            canViewCustomers
              ? (project) => {
                  const customer = resolveProjectCustomer(
                    project,
                    dynamicCategories,
                  );
                  return customer
                    ? buildCustomerPath(customer.code)
                    : project.customerCode
                    ? buildCustomerPath(project.customerCode)
                    : undefined;
                }
              : undefined
          }
          emptyTitle={
            hasContext && contextMatchCount === 0
              ? "Không tìm thấy dự án theo liên kết"
              : undefined
          }
          emptyDescription={
            hasContext && contextMatchCount === 0
              ? "Không có Dự án phù hợp trong phạm vi dữ liệu của bạn."
              : undefined
          }
        />
        {vm.isCursorPaging ? (
          <CatalogCursorPagination
            currentPage={vm.currentPage}
            pageSize={vm.pageSize}
            itemCount={filteredProjects.length}
            isLoading={vm.isLoading}
            canPrevious={vm.canPreviousPage}
            canNext={vm.canNextPage}
            onPrevious={vm.loadPreviousPage}
            onNext={vm.loadNextPage}
            onPageSizeChange={vm.setPageSize}
          />
        ) : (
          <PaginationControls
            currentPage={pagination.currentPage}
            totalPages={pagination.totalPages}
            pageSize={pagination.pageSize}
            totalItems={filteredProjects.length}
            onPageChange={pagination.setCurrentPage}
            onPageSizeChange={pagination.setPageSize}
          />
        )}
      </div>
      <ProjectFormModal
        isOpen={formVM.isModalOpen} onClose={formVM.closeModal} editingId={formVM.editingId}
        draft={formVM.draft} setDraft={formVM.setDraft} formError={formVM.formError} vmError={vm.error}
        isSaving={vm.isSaving} onSubmit={formVM.handleSave} isMobile={isMobile} isTablet={isTablet}
        dynamicCategories={dynamicCategories} dynamicDeviceOptions={dynamicDeviceOptions} dynamicPoOptions={dynamicPoOptions} dynamicVendorOptions={dynamicVendorOptions}
        dynamicSlaOptions={dynamicSlaOptions} isSlaOptionsLoading={isSlaOptionsLoading}
        slaOptionsError={slaOptionsError} onRetrySlaOptions={loadSlaOptions}
        loadDeviceOptions={typeof (catalog as any).searchDeviceOptions === "function"
          ? (keyword: string, selectedIds: readonly string[], nextLink?: string) => (catalog as any).searchDeviceOptions(keyword, selectedIds, nextLink)
          : undefined}
        creationContext={formVM.creationContext}
      />
      <ExcelImportModal
        isOpen={formVM.isImportModalOpen}
        onClose={() => formVM.setIsImportModalOpen(false)}
        entityType="projects"
        existingKeys={existingProjectCodes}
        referencedKeys={customerCodeSet}
        deviceKeys={deviceSerialSet}
        poKeys={poCodeSet}
        vendorKeys={vendorCodeSet}
        onImportConfirm={handleImportProjects}
      />
    </PageLayout>
  );
};

export const SupportProjectsPage: React.FC<ISupportProjectsPageProps> = ({
  projects,
  catalog,
  access,
}) => {
  const query = useMdmContextQuery();
  const { pendingIntent, clearPendingIntent } = useMdmGuidedCreationIntent();
  const {
    canViewDevices,
    canViewCustomers,
    canCreateProjects,
  } = useMdmDestinationAccessVM();
  React.useEffect(() => {
    if (!catalog && pendingIntent) clearPendingIntent();
  }, [catalog, clearPendingIntent, pendingIntent]);
  const navigationProps: IProjectNavigationProps = {
    contextFilter: {
      customerCode: query.customerCode,
      projectId: query.projectId,
      invalid: query.invalidCustomerCode || query.invalidProjectId,
    },
    hasContext:
      Boolean(query.customerCode) ||
      Boolean(query.projectId) ||
      query.invalidCustomerCode ||
      query.invalidProjectId,
    onClearContext: () => query.clear("customerCode", "projectId"),
    canViewAssets: canViewDevices,
    canViewCustomers,
    canCreateProjects,
    guidedIntent: pendingIntent,
    clearGuidedIntent: clearPendingIntent,
  };

  if (catalog) {
    return (
      <ManagedProjects catalog={catalog} access={access} {...navigationProps} />
    );
  }
  return <ReadOnlyProjects projects={projects || []} {...navigationProps} />;
};

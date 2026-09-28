import * as React from "react";
import { useIsMobile, useUnsavedChangesGuard } from "@core/hooks";
import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";
import ActionButton from "@core/ui/buttons/ActionButton";
import { ToastContainer, type IToast } from "@core/ui/Toast";
import type { ISupportProject } from "../../models/ISupportProject";
import type { ISupportCatalogManagement } from "../../models/ISupportCatalogManagement";
import type { ISupportCategory } from "../../models/ISupportCategory";
import SupportProjectService from "../../services/SupportProjectService";
import { useCatalogCursorPagedEditorVM } from "../../viewmodels/useCatalogCursorPagedEditorVM";
import type { ISupportAccess } from "@features/supportAccess";
import { useMdmAccess } from "../../ui/MdmAccessContext";
import { MDM_PERMISSION_ACTION_CODES } from "../../constants";
import { buildAssetsByProjectPath, buildCustomerPath } from "../../navigation/mdmNavigation";
import { resolveProjectCustomer } from "../../helpers/projectCustomerResolver";
import { InlineAlert } from "@core/ui/InlineAlert";
import { PaginationControls, usePagination } from "@core/ui/pagination";
import { useProjectForm, EMPTY_DRAFT } from "../../viewmodels/useProjectForm";
import { useProjectListFilters } from "../../viewmodels/useProjectList";
import { CatalogCursorPagination } from "../CatalogCursorPagination";
import { ProjectTable } from "./ProjectTable";
import { ProjectFilterBar } from "./ProjectFilterBar";
import { ProjectFormModal } from "./ProjectFormModal";
import { ProjectDetailPanel } from "./ProjectDetailPanel";
import { ProjectMetricCards } from "./ProjectMetricCards";
import { parseDateFilter, formatDateDisplay } from "../../helpers/utils";
import {
  SUPPORT_REGIONS,
  formatRegionDisplay,
  isSupportDataAccessError,
  toSupportDataAccessMessage,
} from "@features/supportCore";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";
import type { IProjectNavigationProps } from "./types";

export const ManagedProjects: React.FC<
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
  const [dynamicSlaOptions, setDynamicSlaOptions] = React.useState<any[]>([]);
  const [isSlaOptionsLoading, setIsSlaOptionsLoading] = React.useState(false);
  const [slaOptionsError, setSlaOptionsError] = React.useState<string>();
  const [dynamicCategories, setDynamicCategories] = React.useState<readonly ISupportCategory[]>([]);
  const [isCategoriesLoading, setIsCategoriesLoading] = React.useState(false);
  const [categoriesError, setCategoriesError] = React.useState<string>();
  const [projectTotalCount, setProjectTotalCount] = React.useState<number>();

  const { access: mdmAccess } = useMdmAccess();
  const hasManageRole = mdmAccess.can(MDM_PERMISSION_ACTION_CODES.MDM_PROJECT_MANAGE);
  const service = React.useMemo(
    () => new SupportProjectService(catalog, mdmAccess),
    [catalog, mdmAccess],
  );
  const listFilters = useProjectListFilters(dynamicCategories, contextFilter);
  const hasScopedContext = Boolean(
    contextFilter.customerCode ||
    contextFilter.projectId ||
    contextFilter.deviceId ||
    contextFilter.invalid,
  );
  const requiresCompleteDataset = Boolean(
    contextFilter.deviceId ||
    listFilters.searchTerm ||
    listFilters.selectedRegion ||
    listFilters.selectedStatus !== "all" ||
    listFilters.startDate ||
    listFilters.endDate
  );
  const editor = React.useMemo(() => ({
    list: () => catalog.listProjects(),
    listPage: !requiresCompleteDataset && catalog.listProjectsPage
      ? (request: any) => catalog.listProjectsPage!({ ...request, ...listFilters.pageRequest })
      : undefined,
    save: (draft: any, id?: number) => service.save(draft, id),
  }), [catalog, listFilters.pageRequest, requiresCompleteDataset, service]);
  const vm = useCatalogCursorPagedEditorVM(
    editor,
    "Không thể tải danh sách Dự án.",
    "Dự án",
  );

  const loadCategories = React.useCallback(async (): Promise<boolean> => {
    setIsCategoriesLoading(true);
    setCategoriesError(undefined);
    try {
      setDynamicCategories((await catalog.listCategories()) || []);
      return true;
    } catch (error) {
      setCategoriesError(isSupportDataAccessError(error)
        ? toSupportDataAccessMessage(
          error,
          "Không thể tải danh sách Khách hàng để tạo Dự án.",
          "Khách hàng",
        )
        : "Không thể tải danh sách Khách hàng để tạo Dự án.");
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
    } catch (error) {
      setSlaOptionsError(isSupportDataAccessError(error)
        ? toSupportDataAccessMessage(
          error,
          "Không thể tải danh sách SLA mặc định. Vui lòng thử lại.",
          "Chính sách SLA",
        )
        : "Không thể tải danh sách SLA mặc định. Vui lòng thử lại.");
    } finally {
      setIsSlaOptionsLoading(false);
    }
  }, [catalog]);

  const [projectMetrics, setProjectMetrics] = React.useState<{ totalCount: number; activeCount: number; inactiveCount: number; expiredCount: number }>();
  const [isMetricsLoading, setIsMetricsLoading] = React.useState(true);

  React.useEffect(() => {
    let mounted = true;
    if (typeof (catalog as any).getPoOptions === "function") (catalog as any).getPoOptions().then((o: any) => { if (mounted && o?.length) setDynamicPoOptions(o); }).catch(() => {});
    loadSlaOptions().catch(() => {});
    
    if (hasScopedContext) {
      setProjectMetrics(undefined);
      setProjectTotalCount(undefined);
      setIsMetricsLoading(false);
    } else if (catalog.getProjectMetrics) {
      setIsMetricsLoading(true);
      catalog.getProjectMetrics().then((metrics: any) => {
        if (mounted) {
          setProjectMetrics(metrics);
          setProjectTotalCount(metrics.totalCount);
        }
      }).catch(() => {})
        .finally(() => { if (mounted) setIsMetricsLoading(false); });
    } else if (catalog.getProjectTotalCount) {
      catalog.getProjectTotalCount().then((count: number) => { if (mounted) setProjectTotalCount(count); }).catch(() => {})
        .finally(() => { if (mounted) setIsMetricsLoading(false); });
    } else {
      setIsMetricsLoading(false);
    }
    return () => { mounted = false; };
  }, [catalog, hasScopedContext, loadSlaOptions]);

  const [toasts, setToasts] = React.useState<IToast[]>([]);
  const addToast = (type: any, title: string, message: string) => setToasts(prev => [...prev, { id: `toast-${Date.now()}`, type, title, message, duration: 4000 }]);
  const removeToast = (id: string) => setToasts(prev => prev.filter(t => t.id !== id));

  const [detailProject, setDetailProject] = React.useState<ISupportProject | null>(null);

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
      contextFilter.deviceId,
      contextFilter.invalid,
      requiresCompleteDataset
    ],
  );
  
  const contextProjectLabel =
    contextProjectCode || (contextFilter.projectId ? (vm.isLoading || isCategoriesLoading ? "..." : `#${contextFilter.projectId}`) : "");
  const contextMessage =
    contextFilter.deviceId
      ? `Thiết bị #${contextFilter.deviceId}`
      : contextFilter.customerCode && contextFilter.projectId
      ? `Dự án ${contextProjectLabel} | KH: ${contextFilter.customerCode}`
      : contextFilter.customerCode
      ? `KH: ${contextFilter.customerCode}`
      : `Dự án ${contextProjectLabel}`;
      
  const formVM = useProjectForm(async (draft, id) => {
    const saved = await vm.save(draft, id);
    if (saved) {
      addToast("success", "Thành công", id ? "Cập nhật thông tin Dự án thành công!" : "Tạo mới Dự án thành công!");
    }
    return saved;
  }, parseDateFilter, formatDateDisplay, dynamicDeviceOptions, dynamicPoOptions, dynamicCategories as any[], setDynamicDeviceOptions, setDynamicPoOptions, catalog,
  async (projectId, deviceIds) => {
    const saved = await service.addDeviceIdsToProject(projectId, deviceIds);
    if (saved) {
      await vm.reload();
      addToast("success", "Thành công", "Đã thêm Thiết bị vào Dự án.");
    }
    return saved;
  });

  const ensureCategoriesLoaded = React.useCallback(async (): Promise<boolean> => {
    return dynamicCategories.length > 0 || await loadCategories();
  }, [dynamicCategories.length, loadCategories]);

  const openAddProject = React.useCallback(async (): Promise<void> => {
    if (await ensureCategoriesLoaded()) formVM.openAddModal();
  }, [ensureCategoriesLoaded, formVM.openAddModal]);

  const openEditProject = React.useCallback(async (project: ISupportProject): Promise<void> => {
    if (await ensureCategoriesLoaded()) await formVM.openEditModal(project);
  }, [ensureCategoriesLoaded, formVM.openEditModal]);

  const projectCreateRef = React.useRef(openAddProject);
  const projectReloadRef = React.useRef(vm.reload);
  projectCreateRef.current = openAddProject;
  projectReloadRef.current = vm.reload;
  const mobileCreateProject = React.useCallback(() => projectCreateRef.current(), []);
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
      id: "support-projects:refresh",
      label: "Làm mới",
      iconName: "Refresh",
      disabled: vm.isLoading,
      loading: vm.isLoading,
      onInvoke: mobileRefreshProjects,
      ariaLabel: "Làm mới danh sách dự án",
    },
  ], [hasManageRole, mobileCreateProject, mobileRefreshProjects, vm.isLoading]);
  useRegisterMobileActions("support-projects", mobileActions);

  React.useEffect(() => {
    if (
      !guidedIntent ||
      (guidedIntent.kind !== "createProjectForCustomer" &&
        guidedIntent.kind !== "createProjectForCustomerAndDevice" &&
        guidedIntent.kind !== "createProjectForDevice")
    ) return;
    if (!canCreateProjects) {
      clearGuidedIntent();
      return;
    }
    if (isCategoriesLoading || categoriesError) return;
    if (dynamicCategories.length === 0) {
      void loadCategories();
      return;
    }
    if (guidedIntent.kind === "createProjectForDevice") {
      formVM.openAddModalForDevice(guidedIntent.deviceId);
      clearGuidedIntent();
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
    if (matches.length === 1) {
      if (guidedIntent.kind === "createProjectForCustomer") {
        formVM.openAddModalForCustomer(matches[0]);
      } else {
        formVM.openAddModalForCustomerAndDevice(matches[0], guidedIntent.deviceId);
      }
    }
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
    formVM.openAddModalForCustomerAndDevice,
    formVM.openAddModalForDevice,
    guidedIntent,
    isCategoriesLoading,
    loadCategories,
  ]);

  useUnsavedChangesGuard(formVM.draft, EMPTY_DRAFT, formVM.isModalOpen);

  const getProjectStatus = (project: ISupportProject) => {
    const warning = project.customerWarning?.toLowerCase() || "";
    if (warning.includes("hết hạn") || warning.includes("expired")) return "expired";
    if (warning.includes("ngưng áp dụng") || warning.includes("chưa bắt đầu") || warning.includes("inactive") || !project.isActive || project.status?.toLowerCase() === "draft") return "inactive";
    return "active";
  };

  const usesLocalMetrics = requiresCompleteDataset || hasScopedContext;
  const metricSource = usesLocalMetrics ? filteredProjects : vm.records;
  const totalCount = usesLocalMetrics ? filteredProjects.length : (projectMetrics?.totalCount ?? projectTotalCount ?? vm.records.length);
  const activeCount = usesLocalMetrics
    ? metricSource.filter(p => getProjectStatus(p) === "active").length 
    : (projectMetrics?.activeCount ?? metricSource.filter(p => getProjectStatus(p) === "active").length);
  const inactiveCount = usesLocalMetrics
    ? metricSource.filter(p => getProjectStatus(p) === "inactive").length
    : (projectMetrics?.inactiveCount ?? metricSource.filter(p => getProjectStatus(p) === "inactive").length);
  const expiredCount = usesLocalMetrics
    ? metricSource.filter(p => getProjectStatus(p) === "expired").length
    : (projectMetrics?.expiredCount ?? metricSource.filter(p => getProjectStatus(p) === "expired").length);

  const regionOptions = [{ value: "", label: "Tất cả khu vực" }, ...SUPPORT_REGIONS.map((r) => ({ value: r, label: formatRegionDisplay(r as any) }))];
  const statusOptions = [{ value: "all", label: "Tất cả trạng thái" }, { value: "active", label: "Đang hoạt động" }, { value: "expired", label: "Hết hạn" }];

  const isInitialLoading = (vm.isLoading && (!vm.records || vm.records.length === 0)) || isMetricsLoading;
  const isInitialError = !isInitialLoading && !!vm.error && (!vm.records || vm.records.length === 0);

  return (
    <PageLayout title="Dự án" description="Quản lý danh sách và thông tin chi tiết của các dự án.">
      <ToastContainer toasts={toasts} position="top-right" onRemoveToast={removeToast} />
      {isInitialLoading ? (
        <PageState kind="loading" message="Đang tải danh mục Dự án hỗ trợ..." />
      ) : isInitialError ? (
        <PageState
          kind="error"
          message={vm.error || "Không thể tải danh sách Dự án hỗ trợ."}
          action={{
            label: "Thử lại",
            onClick: () => { void vm.reload(); },
          }}
        />
      ) : (
        <>
          {vm.error && !isMobile && (
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "16px" }}>
              <InlineAlert type="error" message={vm.error} />
              <ActionButton variant="ghost" iconName="Refresh" label="Thử lại" onClick={vm.reload} />
            </div>
          )}
          <ProjectMetricCards
            totalCount={totalCount}
            activeCount={activeCount}
            inactiveCount={inactiveCount}
            expiredCount={expiredCount}
            isLoading={vm.isLoading || isCategoriesLoading || isMetricsLoading}
            activeStatus={listFilters.selectedStatus}
            onStatusClick={(status) => listFilters.setSelectedStatus(listFilters.selectedStatus === status ? "all" : status)}
          />
          <div style={{ background: "#ffffff", padding: isMobile ? "14px" : "20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)", width: "100%", boxSizing: "border-box", overflow: "hidden", marginTop: "0px" }}>
        {categoriesError && (
          guidedIntent?.kind === "createProjectForCustomer" ||
          guidedIntent?.kind === "createProjectForCustomerAndDevice" ||
          guidedIntent?.kind === "createProjectForDevice"
        ) && (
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
            hasManageRole ? <ActionButton
              variant="full"
              iconName="Add"
              label="Thêm dự án mới"
              loading={isCategoriesLoading}
              onClick={openAddProject}
            /> : undefined
          )}
        />
        <ProjectTable
          loading={vm.isLoading || isCategoriesLoading}
          projects={vm.isCursorPaging ? filteredProjects : pagination.paginatedItems}
          isMobile={isMobile || isTablet}
          hasManageRole={hasManageRole}
          onEdit={openEditProject}
          onViewDetails={setDetailProject}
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
        {vm.isCursorPaging ? (() => {
          const isFiltered = Boolean(
            listFilters.searchTerm ||
            listFilters.selectedRegion ||
            (listFilters.selectedStatus && listFilters.selectedStatus !== "all") ||
            listFilters.startDate ||
            listFilters.endDate ||
            contextFilter?.customerCode ||
            contextFilter?.projectId ||
            contextFilter?.invalid
          );
          return (
            <CatalogCursorPagination
              currentPage={vm.currentPage}
              pageSize={vm.pageSize}
              itemCount={filteredProjects.length}
              trueTotalCount={isFiltered ? undefined : totalCount}
            isLoading={vm.isLoading}
            canPrevious={vm.canPreviousPage}
            canNext={vm.canNextPage}
            onPrevious={vm.loadPreviousPage}
            onNext={vm.loadNextPage}
            onPageSizeChange={vm.setPageSize}
          />
          );
        })() : (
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
        </>
      )}
      <ProjectFormModal
        isOpen={formVM.isModalOpen} onClose={formVM.closeModal} editingId={formVM.editingId}
        draft={formVM.draft} setDraft={formVM.setDraft} customerWarning={formVM.customerWarning} formError={formVM.formError} vmError={vm.error}
        isSaving={vm.isSaving} onSubmit={formVM.handleSave} isMobile={isMobile} isTablet={isTablet}
        dynamicCategories={dynamicCategories} dynamicDeviceOptions={dynamicDeviceOptions} dynamicPoOptions={dynamicPoOptions}
        dynamicSlaOptions={dynamicSlaOptions} isSlaOptionsLoading={isSlaOptionsLoading}
        slaOptionsError={slaOptionsError} onRetrySlaOptions={loadSlaOptions}
        loadDeviceOptions={typeof (catalog as any).searchDeviceOptions === "function"
          ? (keyword: string, selectedIds: readonly string[], nextLink?: string) => (catalog as any).searchDeviceOptions(keyword, selectedIds, nextLink)
          : undefined}
        creationContext={formVM.creationContext}
        requiredDeviceId={formVM.requiredDeviceId}
        isConfirmationOpen={formVM.isConfirmationOpen}
        onConfirmSave={formVM.confirmSave}
        onCancelConfirmation={formVM.cancelConfirmation}
      />
      <ProjectDetailPanel
        isOpen={!!detailProject}
        onDismiss={() => setDetailProject(null)}
        project={detailProject}
        loadProjectPos={catalog.listProjectPos ? (projectId) => catalog.listProjectPos!(projectId) : undefined}
        loadSupportPeriods={catalog.listProjectSupportPeriods ? (projectId) => catalog.listProjectSupportPeriods!(projectId) : undefined}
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
      />
    </PageLayout>
  );
};

import * as React from "react";
import { useNavigate } from "react-router-dom";
import { useIsMobile, useUnsavedChangesGuard } from "@core/hooks";
import { PageLayout } from "@core/ui/page/PageLayout";
import ActionButton from "@core/ui/buttons/ActionButton";
import { ToastContainer, type IToast } from "@core/ui/Toast";
import { SUPPORT_REGIONS, formatRegionDisplay } from "@features/supportCore";
import type { ISupportCategory } from "../../models/ISupportCategory";
import type { ISupportCatalogManagement } from "../../models/ISupportCatalogManagement";
import SupportCategoryManagementService from "../../services/SupportCategoryManagementService";
import { useCatalogCursorPagedEditorVM } from "../../viewmodels/useCatalogCursorPagedEditorVM";
import { ExcelImportModal } from "../ExcelImportModal";
import type { ISupportAccess } from "@features/supportAccess";
import { useMdmAccess } from "../../ui/MdmAccessContext";
import { MDM_PERMISSION_ACTION_CODES } from "../../constants";
import { buildCreateDeviceForCustomerNavigation } from "../../navigation/mdmGuidedCreation";
import { MdmNextStepPrompt } from "../../ui/MdmNextStepPrompt";
import { InlineAlert } from "@core/ui/InlineAlert";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";

import { PaginationControls, usePagination } from "@core/ui/pagination";
import { useCategoryForm, EMPTY_DRAFT } from "../../viewmodels/useCategoryForm";
import { useCategoryListFilters } from "../../viewmodels/useCategoryList";
import { CatalogCursorPagination } from "../CatalogCursorPagination";
import { CategoryTable } from "./CategoryTable";
import { CategoryFilterBar } from "./CategoryFilterBar";
import { CategoryFormModal } from "./CategoryFormModal";
import { CategoryMetricCards } from "./CategoryMetricCards";
import type { ICategoryNavigationProps } from "./ReadOnlyCategories";

export const ManagedCategories: React.FC<
  { catalog: ISupportCatalogManagement; access?: ISupportAccess } &
  ICategoryNavigationProps
> = ({
  catalog,
  access,
  contextFilter,
  hasContext,
  onClearContext,
  getProjectsHref,
}) => {
    const isMobile = useIsMobile(768);
    const isTablet = useIsMobile(1024) && !isMobile;
    const [dynamicServiceGroups, setDynamicServiceGroups] = React.useState<readonly string[]>(["Bảo hành", "Sau dự án", "Hỗ trợ"]);
    const [dynamicRegions, setDynamicRegions] = React.useState<readonly string[]>(["Toàn quốc", ...SUPPORT_REGIONS]);

    const { access: mdmAccess } = useMdmAccess();
    const hasManageRole = mdmAccess.can(MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_MANAGE);
    const canCreateDevices = mdmAccess.can(MDM_PERMISSION_ACTION_CODES.MDM_DEVICE_MANAGE);
    const canImport = mdmAccess.can(MDM_PERMISSION_ACTION_CODES.MDM_IMPORT_EXECUTE);
    const service = React.useMemo(
      () => new SupportCategoryManagementService(catalog, mdmAccess),
      [catalog, mdmAccess],
    );
    const listFilters = useCategoryListFilters(contextFilter);
    const editor = React.useMemo(() => ({
      list: () => catalog.listCategories(),
      listPage: catalog.listCategoriesPage
        ? (req: any) => catalog.listCategoriesPage!({ ...req, ...listFilters.pageRequest })
        : undefined,
      save: (draft: any, id?: number) => service.save(draft, id),
    }), [catalog, listFilters.pageRequest, service]);
    const vm = useCatalogCursorPagedEditorVM(
      editor,
      "Không thể tải danh sách Khách hàng.",
    );

    const [isMetricsLoading, setIsMetricsLoading] = React.useState(true);

    React.useEffect(() => {
      let isMounted = true;
      const cat = catalog as any;
      if (typeof cat?.getCategoryServiceGroupChoices === "function") {
        cat.getCategoryServiceGroupChoices().then((items: string[]) => { if (isMounted && items?.length) setDynamicServiceGroups(items); }).catch(() => { });
      }
      if (typeof cat?.getCategoryRegionChoices === "function") {
        cat.getCategoryRegionChoices().then((items: string[]) => { if (isMounted && items?.length) setDynamicRegions(items); }).catch(() => { });
      }

      setIsMetricsLoading(true);
      if (typeof cat?.getCategoryMetrics === "function") {
        cat.getCategoryMetrics().then((metrics: any) => { if (isMounted) setCategoryMetrics(metrics); }).catch(() => { })
          .finally(() => { if (isMounted) setIsMetricsLoading(false); });
      } else if (typeof cat?.getCategoryTotalCount === "function") {
        cat.getCategoryTotalCount().then((count: number) => { if (isMounted) setCategoryTotalCount(count); }).catch(() => { })
          .finally(() => { if (isMounted) setIsMetricsLoading(false); });
      } else {
        setIsMetricsLoading(false);
      }
      return () => { isMounted = false; };
    }, [catalog]);

    const existingCustomerCodes = React.useMemo(() => {
      const set = new Set<string>();
      vm.records.forEach((r) => set.add(r.code.toLowerCase()));
      return set;
    }, [vm.records]);

    const [toasts, setToasts] = React.useState<IToast[]>([]);
    const [nextCustomer, setNextCustomer] = React.useState<ISupportCategory>();
    const [categoryTotalCount, setCategoryTotalCount] = React.useState<number>();
    const [categoryMetrics, setCategoryMetrics] = React.useState<{ totalCount: number, activeCount: number, inactiveCount: number }>();
    const navigate = useNavigate();
    const addToast = (type: any, title: string, message: string) => setToasts(prev => [...prev, { id: `toast-${Date.now()}`, type, title, message, duration: 4000 }]);
    const removeToast = (id: string) => setToasts(prev => prev.filter(t => t.id !== id));

    const handleImportCategories = async (validRows: any[]) => {
      let successCount = 0; const errorsList: string[] = [];
      for (const row of validRows) {
        try {
          const saved = await service.import({
            code: row.code || "", name: row.name || "", phone: row.phone || row.customerPhone || "", email: row.email || row.customerEmail || "",
            region: row.region || "Toàn quốc", serviceGroup: row.serviceGroup || "Bảo hành", isActive: row.status ? row.status.toLowerCase() === "hoạt động" : true,
          });
          if (!saved) throw new Error(vm.error || "Không thể lưu dữ liệu khách hàng.");
          successCount++;
        } catch (err: any) {
          errorsList.push(`Khách hàng "${row.code || row.name}": ${err.message || String(err)}`);
        }
      }
      await vm.reload();
      if (successCount > 0) {
        addToast("success", "Thành công", `Đã nhập thành công ${successCount} bản ghi hợp lệ vào hệ thống!`);
      }
    };

    const requiresCompleteDataset = Boolean(
      contextFilter.customerCode ||
      listFilters.searchTerm.trim() ||
      listFilters.selectedRegion ||
      listFilters.selectedServiceGroup ||
      listFilters.selectedStatus !== "all"
    );

    const filteredCategories = React.useMemo(
      () => listFilters.filterRecords(vm.records),
      [listFilters.filterRecords, vm.records],
    );
    const contextMatchCount = listFilters.getContextMatchCount(vm.records);
    const pagination = usePagination<ISupportCategory>(
      filteredCategories,
      10,
      [contextFilter.customerCode, contextFilter.invalid, requiresCompleteDataset],
    );
    const formVM = useCategoryForm(async (draft, id) => {
      const saved = await vm.save(draft, id);
      if (saved) {
        addToast("success", "Thành công", id ? "Cập nhật thông tin Khách hàng thành công!" : "Tạo mới Khách hàng thành công!");
        if (!id && saved.isActive && canCreateDevices) setNextCustomer(saved);
      }
      return saved;
    }, existingCustomerCodes);
    const categoryAddRef = React.useRef(formVM.openAddModal);
    const categoryReloadRef = React.useRef(vm.reload);
    const categoryImportRef = React.useRef(formVM.setIsImportModalOpen);
    categoryAddRef.current = formVM.openAddModal;
    categoryReloadRef.current = vm.reload;
    categoryImportRef.current = formVM.setIsImportModalOpen;
    const mobileCreateCategory = React.useCallback(() => categoryAddRef.current(), []);
    const mobileImportCategory = React.useCallback(() => categoryImportRef.current(true), []);
    const mobileRefreshCategories = React.useCallback(() => categoryReloadRef.current(), []);

    const mobileActions = React.useMemo<readonly IMobileActionItem[]>(() => [
      {
        id: "support-categories:create",
        label: "Thêm khách hàng mới",
        iconName: "Add",
        intent: "primary",
        visible: hasManageRole,
        onInvoke: mobileCreateCategory,
        ariaLabel: "Thêm khách hàng mới",
      },
      {
        id: "support-categories:import",
        label: "Import Excel",
        iconName: "ExcelDocument",
        visible: canImport,
        onInvoke: mobileImportCategory,
        ariaLabel: "Import khách hàng từ Excel",
      },
      {
        id: "support-categories:refresh",
        label: "Làm mới",
        iconName: "Refresh",
        disabled: vm.isLoading,
        loading: vm.isLoading,
        onInvoke: mobileRefreshCategories,
        ariaLabel: "Làm mới danh mục khách hàng",
      },
    ], [canImport, hasManageRole, mobileCreateCategory, mobileImportCategory, mobileRefreshCategories, vm.isLoading]);
    useRegisterMobileActions("support-categories", mobileActions);

    const continueToDevice = React.useCallback(() => {
      if (!nextCustomer) return;
      const target = buildCreateDeviceForCustomerNavigation(nextCustomer.code);
      setNextCustomer(undefined);
      if (target) navigate(target.path, { state: target.state });
    }, [navigate, nextCustomer]);

    const createDeviceForCustomer = React.useCallback((customer: ISupportCategory) => {
      const target = buildCreateDeviceForCustomerNavigation(customer.code);
      if (target) navigate(target.path, { state: target.state });
    }, [navigate]);

    useUnsavedChangesGuard(formVM.draft, EMPTY_DRAFT, formVM.isModalOpen);

    const totalCount = requiresCompleteDataset ? filteredCategories.length : (categoryMetrics?.totalCount ?? categoryTotalCount ?? vm.records.length);
    const activeCount = requiresCompleteDataset 
      ? filteredCategories.filter((c) => c.isActive).length 
      : (categoryMetrics?.activeCount ?? vm.records.filter((c) => c.isActive).length);
    const inactiveCount = requiresCompleteDataset 
      ? filteredCategories.filter((c) => !c.isActive).length 
      : (categoryMetrics?.inactiveCount ?? vm.records.filter((c) => !c.isActive).length);

    const regionOptions = [{ value: "", label: "Tất cả" }, ...dynamicRegions.map((r) => ({ value: r, label: formatRegionDisplay(r as any) }))];
    const serviceGroupOptions = [{ value: "", label: "Tất cả" }, ...dynamicServiceGroups.map((g) => ({ value: g, label: g }))];
    const regionFormOptions = dynamicRegions.map((r) => ({ value: r, label: r }));
    const serviceGroupFormOptions = dynamicServiceGroups.map((g) => ({ value: g, label: g }));
    const statusOptions = [{ value: "all", label: "Tất cả" }, { value: "active", label: "Hoạt động" }, { value: "inactive", label: "Không hoạt động" }];

    return (
      <PageLayout title="Danh mục Khách hàng" description="Quản lý chi tiết Mã Khách hàng, Tên Khách hàng, Khu vực, Nhóm dịch vụ và Trạng thái.">
        <ToastContainer toasts={toasts} position="top-right" onRemoveToast={removeToast} />
        {vm.error && !isMobile && (
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <InlineAlert type="error" message={vm.error} />
            <ActionButton variant="ghost" iconName="Refresh" label="Thử lại" onClick={vm.reload} />
          </div>
        )}
        <CategoryMetricCards 
          totalCount={totalCount} 
          activeCount={activeCount} 
          inactiveCount={inactiveCount} 
          isCursorPaging={vm.isCursorPaging && !requiresCompleteDataset} 
          isLoading={vm.isLoading || isMetricsLoading}
          activeStatus={listFilters.selectedStatus}
          onStatusClick={(status) => listFilters.setSelectedStatus(listFilters.selectedStatus === status ? "all" : status)}
        />
        <div style={{ background: "#ffffff", padding: isMobile ? "14px" : "20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)", width: "100%", boxSizing: "border-box", overflow: "hidden", marginTop: "0px" }}>
          {nextCustomer && (
            <MdmNextStepPrompt
              step={1}
              recordLabel={`Khách hàng ${nextCustomer.code} đã được tạo.`}
              actionLabel="Tạo Thiết bị"
              onContinue={continueToDevice}
              onDismiss={() => {
                setNextCustomer(undefined);
                addToast(
                  "info",
                  "Đã lưu Khách hàng",
                  "Bạn có thể tiếp tục thêm Thiết bị từ menu Thao tác của Khách hàng.",
                );
              }}
            />
          )}
          <CategoryFilterBar
            isMobile={isMobile}
            {...listFilters}
            regionOptions={regionOptions}
            serviceGroupOptions={serviceGroupOptions}
            statusOptions={statusOptions}
            contextFilter={
              hasContext
                ? { message: `Khách hàng: ${contextFilter.customerCode || ""}`, invalid: contextFilter.invalid, hasMatches: contextMatchCount > 0, onClear: onClearContext }
                : undefined
            }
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
                  {canImport && <ActionButton variant="ghost" iconName="ExcelDocument" label="Import Excel" className="excel-import-btn" onClick={() => formVM.setIsImportModalOpen(true)} />}
                  {hasManageRole && <ActionButton variant="full" iconName="Add" label="Thêm khách hàng mới" onClick={formVM.openAddModal} />}
                </>
              ) : undefined
            )}
          />
          <CategoryTable
            categories={vm.isCursorPaging ? filteredCategories : pagination.paginatedItems}
            isMobile={isMobile || isTablet}
            hasManageRole={hasManageRole}
            canCreateDevices={canCreateDevices}
            loading={vm.isLoading}
            onEdit={formVM.openEditModal}
            onCreateDevice={createDeviceForCustomer}
            getProjectsHref={getProjectsHref}
            emptyTitle={
              hasContext && contextMatchCount === 0
                ? "Không tìm thấy khách hàng theo liên kết"
                : undefined
            }
            emptyDescription={
              hasContext && contextMatchCount === 0
                ? "Khách hàng không tồn tại trong phạm vi dữ liệu của bạn."
                : undefined
            }
          />
          {vm.isCursorPaging ? (() => {
            const isFiltered = Boolean(
              listFilters.searchTerm ||
              listFilters.selectedRegion ||
              listFilters.selectedServiceGroup ||
              (listFilters.selectedStatus && listFilters.selectedStatus !== "all") ||
              contextFilter?.customerCode ||
              contextFilter?.invalid
            );
            return (
              <CatalogCursorPagination
                currentPage={vm.currentPage}
                pageSize={vm.pageSize}
                itemCount={filteredCategories.length}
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
              totalItems={filteredCategories.length}
              onPageChange={pagination.setCurrentPage}
              onPageSizeChange={pagination.setPageSize}
            />
          )}
        </div>

        <ExcelImportModal isOpen={formVM.isImportModalOpen} onClose={() => formVM.setIsImportModalOpen(false)} entityType="customers" existingKeys={existingCustomerCodes} onImportConfirm={handleImportCategories} />

        <CategoryFormModal
          isOpen={formVM.isModalOpen} onClose={() => formVM.setIsModalOpen(false)} editingId={formVM.editingId}
          draft={formVM.draft} setDraft={formVM.setDraft} formError={formVM.formError} vmError={vm.error}
          isSaving={vm.isSaving} onSubmit={formVM.handleSave} isMobile={isMobile} isTablet={isTablet}
          regionFormOptions={regionFormOptions} serviceGroupFormOptions={serviceGroupFormOptions}
        />
      </PageLayout>
    );
};

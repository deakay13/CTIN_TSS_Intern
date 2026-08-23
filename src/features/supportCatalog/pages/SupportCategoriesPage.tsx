import * as React from "react";
import { useNavigate } from "react-router-dom";
import { useIsMobile, useUnsavedChangesGuard } from "@core/hooks";
import { PageLayout } from "@core/ui/page/PageLayout";
import ActionButton from "@core/ui/buttons/ActionButton";
import { ToastContainer, type IToast } from "@core/ui/Toast";
import { SUPPORT_REGIONS, formatRegionDisplay } from "@features/supportCore";
import type { ISupportCategory } from "../models/ISupportCategory";
import type { ISupportCatalogManagement } from "../models/ISupportCatalogManagement";
import SupportCategoryManagementService from "../services/SupportCategoryManagementService";
import { useCatalogCursorPagedEditorVM } from "../viewmodels/useCatalogCursorPagedEditorVM";
import { ExcelImportModal } from "../components/ExcelImportModal";
import type { ISupportAccess } from "@features/supportAccess";
import { useMdmAccess } from "../ui/MdmAccessContext";
import { MDM_PERMISSION_ACTION_CODES } from "../constants";
import { useMdmContextQuery } from "../viewmodels/useMdmContextQuery";
import { useMdmDestinationAccessVM } from "../viewmodels/useMdmNavigationVM";
import {
  buildProjectsByCustomerPath,
  type IMdmListContextFilter,
} from "../navigation/mdmNavigation";
import { buildCreateProjectForCustomerNavigation } from "../navigation/mdmGuidedCreation";
import { MdmNextStepPrompt } from "../ui/MdmNextStepPrompt";
import { InlineAlert } from "@core/ui/InlineAlert";
import { useRegisterMobileActions } from "@features/layout/dynamicActions";
import type { IMobileActionItem } from "@features/layout/dynamicActions";

import { PaginationControls, usePagination } from "@core/ui/pagination";
import { useCategoryForm, EMPTY_DRAFT } from "../viewmodels/useCategoryForm";
import { useCategoryList, useCategoryListFilters } from "../viewmodels/useCategoryList";
import { CatalogCursorPagination } from "../components/CatalogCursorPagination";
import { CategoryTable } from "../components/CategoryManager/CategoryTable";
import { CategoryFilterBar } from "../components/CategoryManager/CategoryFilterBar";
import { CategoryFormModal } from "../components/CategoryManager/CategoryFormModal";

export interface ISupportCategoriesPageProps {
  categories?: readonly ISupportCategory[];
  catalog?: ISupportCatalogManagement;
  access?: ISupportAccess;
}

interface ICategoryNavigationProps {
  readonly contextFilter: IMdmListContextFilter;
  readonly hasContext: boolean;
  readonly onClearContext: () => void;
  readonly getProjectsHref?: (
    category: ISupportCategory,
  ) => string | undefined;
  readonly canCreateProjects: boolean;
}

const ReadOnlyCategories: React.FC<
  { categories: readonly ISupportCategory[] } & ICategoryNavigationProps
> = ({
  categories,
  contextFilter,
  hasContext,
  onClearContext,
  getProjectsHref,
  canCreateProjects: _canCreateProjects,
}) => {
  const isMobile = useIsMobile(768);
  const isTablet = useIsMobile(1024) && !isMobile;
  const vm = { records: categories };
  const listVM = useCategoryList(vm, contextFilter);
  const pagination = usePagination<ISupportCategory>(
    listVM.filteredCategories,
    10,
    [contextFilter.customerCode, contextFilter.invalid],
  );

  const totalCount = categories.length;
  const activeCount = categories.filter((c) => c.isActive).length;
  const inactiveCount = categories.filter((c) => !c.isActive).length;

  const regionOptions = [{ value: "", label: "Tất cả" }, { value: "Toàn quốc", label: "Toàn quốc" }, ...SUPPORT_REGIONS.map((r) => ({ value: r, label: formatRegionDisplay(r as any) }))];
  const serviceGroupOptions = [{ value: "", label: "Tất cả" }, { value: "Bảo hành", label: "Bảo hành" }, { value: "Sau dự án", label: "Sau dự án" }, { value: "Hỗ trợ", label: "Hỗ trợ" }];
  const statusOptions = [{ value: "all", label: "Tất cả" }, { value: "active", label: "Hoạt động" }, { value: "inactive", label: "Không hoạt động" }];

  return (
    <PageLayout title="Danh mục Khách hàng" description="Quản lý chi tiết Mã Khách hàng, Tên Khách hàng, Khu vực, Nhóm dịch vụ và Trạng thái.">
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3, 1fr)", gap: isMobile ? "12px" : "16px", marginBottom: "0px", width: "100%", boxSizing: "border-box" }}>
        <div style={{ background: "#ffffff", padding: "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600 }}>TỔNG SỐ KHÁCH HÀNG</div>
          <div style={{ fontSize: "26px", fontWeight: 700, color: "#0078d4" }}>{totalCount}</div>
        </div>
        <div style={{ background: "#ffffff", padding: "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600 }}>HOẠT ĐỘNG</div>
          <div style={{ fontSize: "26px", fontWeight: 700, color: "#107c41" }}>{activeCount}</div>
        </div>
        <div style={{ background: "#ffffff", padding: "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600 }}>KHÔNG HOẠT ĐỘNG</div>
          <div style={{ fontSize: "26px", fontWeight: 700, color: "#a80000" }}>{inactiveCount}</div>
        </div>
      </div>
      <div style={{ background: "#ffffff", padding: isMobile ? "14px" : "20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)", width: "100%", boxSizing: "border-box", overflow: "hidden", marginTop: "0px" }}>
        <CategoryFilterBar
          isMobile={isMobile}
          {...listVM}
          regionOptions={regionOptions}
          serviceGroupOptions={serviceGroupOptions}
          statusOptions={statusOptions}
          contextFilter={
            hasContext
              ? { message: `Đang xem Khách hàng ${contextFilter.customerCode || ""}`, invalid: contextFilter.invalid, hasMatches: listVM.contextMatchCount > 0, onClear: onClearContext }
              : undefined
          }
        />
        <CategoryTable
          categories={pagination.paginatedItems}
          isMobile={isMobile || isTablet}
          hasManageRole={false}
          onEdit={() => {}}
          getProjectsHref={getProjectsHref}
          emptyTitle={
            hasContext && listVM.contextMatchCount === 0
              ? "Không tìm thấy khách hàng theo liên kết"
              : undefined
          }
          emptyDescription={
            hasContext && listVM.contextMatchCount === 0
              ? "Khách hàng không tồn tại trong phạm vi dữ liệu của bạn."
              : undefined
          }
        />
        <PaginationControls
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          pageSize={pagination.pageSize}
          totalItems={listVM.filteredCategories.length}
          onPageChange={pagination.setCurrentPage}
          onPageSizeChange={pagination.setPageSize}
        />
      </div>
    </PageLayout>
  );
};

const ManagedCategories: React.FC<
  { catalog: ISupportCatalogManagement; access?: ISupportAccess } &
    ICategoryNavigationProps
> = ({
  catalog,
  access,
  contextFilter,
  hasContext,
  onClearContext,
  getProjectsHref,
  canCreateProjects,
}) => {
  const isMobile = useIsMobile(768);
  const isTablet = useIsMobile(1024) && !isMobile;
  const [dynamicServiceGroups, setDynamicServiceGroups] = React.useState<readonly string[]>(["Bảo hành", "Sau dự án", "Hỗ trợ"]);
  const [dynamicRegions, setDynamicRegions] = React.useState<readonly string[]>(["Toàn quốc", ...SUPPORT_REGIONS]);

  const { access: mdmAccess } = useMdmAccess();
  const hasManageRole = mdmAccess.can(MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_MANAGE);
  const canImport = mdmAccess.can(MDM_PERMISSION_ACTION_CODES.MDM_IMPORT_EXECUTE);
  const service = React.useMemo(
    () => new SupportCategoryManagementService(catalog, mdmAccess),
    [catalog, mdmAccess],
  );
  const listFilters = useCategoryListFilters(contextFilter);
  const editor = React.useMemo(() => ({
    list: () => catalog.listCategories(),
    listPage: catalog.listCategoriesPage
      ? (request: { pageSize: number; nextLink?: string }) => catalog.listCategoriesPage!({
        ...listFilters.pageRequest,
        ...request,
      })
      : undefined,
    save: (draft: any, id?: number) => service.save(draft, id),
  }), [catalog, listFilters.pageRequest, service]);
  const vm = useCatalogCursorPagedEditorVM(
    editor,
    "Không thể tải danh sách Khách hàng.",
  );

  React.useEffect(() => {
    let isMounted = true;
    const cat = catalog as any;
    if (typeof cat?.getCategoryServiceGroupChoices === "function") {
      cat.getCategoryServiceGroupChoices().then((items: string[]) => { if (isMounted && items?.length) setDynamicServiceGroups(items); }).catch(() => {});
    }
    if (typeof cat?.getCategoryRegionChoices === "function") {
      cat.getCategoryRegionChoices().then((items: string[]) => { if (isMounted && items?.length) setDynamicRegions(items); }).catch(() => {});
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

  const filteredCategories = React.useMemo(
    () => listFilters.filterRecords(vm.records),
    [listFilters.filterRecords, vm.records],
  );
  const contextMatchCount = listFilters.getContextMatchCount(vm.records);
  const pagination = usePagination<ISupportCategory>(
    filteredCategories,
    10,
    [contextFilter.customerCode, contextFilter.invalid],
  );
  const formVM = useCategoryForm(async (draft, id) => {
    const saved = await vm.save(draft, id);
    if (saved) {
      addToast("success", "Thành công", id ? "Cập nhật thông tin Khách hàng thành công!" : "Tạo mới Khách hàng thành công!");
      if (!id && saved.isActive && canCreateProjects) setNextCustomer(saved);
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

  const continueToProject = React.useCallback(() => {
    if (!nextCustomer) return;
    const target = buildCreateProjectForCustomerNavigation(nextCustomer.code);
    setNextCustomer(undefined);
    if (target) navigate(target.path, { state: target.state });
  }, [navigate, nextCustomer]);

  useUnsavedChangesGuard(formVM.draft, EMPTY_DRAFT, formVM.isModalOpen);

  const totalCount = vm.records.length;
  const activeCount = vm.records.filter((c) => c.isActive).length;
  const inactiveCount = vm.records.filter((c) => !c.isActive).length;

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
      <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3, 1fr)", gap: isMobile ? "12px" : "16px", marginBottom: "0px", width: "100%", boxSizing: "border-box" }}>
        <div style={{ background: "#ffffff", padding: "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600 }}>{vm.isCursorPaging ? "KHÁCH HÀNG ĐANG HIỂN THỊ" : "TỔNG SỐ KHÁCH HÀNG"}</div>
          <div style={{ fontSize: "26px", fontWeight: 700, color: "#0078d4" }}>{totalCount}</div>
        </div>
        <div style={{ background: "#ffffff", padding: "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600 }}>{vm.isCursorPaging ? "HOẠT ĐỘNG TRANG NÀY" : "HOẠT ĐỘNG"}</div>
          <div style={{ fontSize: "26px", fontWeight: 700, color: "#107c41" }}>{activeCount}</div>
        </div>
        <div style={{ background: "#ffffff", padding: "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600 }}>{vm.isCursorPaging ? "KHÔNG HOẠT ĐỘNG TRANG NÀY" : "KHÔNG HOẠT ĐỘNG"}</div>
          <div style={{ fontSize: "26px", fontWeight: 700, color: "#a80000" }}>{inactiveCount}</div>
        </div>
      </div>
      <div style={{ background: "#ffffff", padding: isMobile ? "14px" : "20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)", width: "100%", boxSizing: "border-box", overflow: "hidden", marginTop: "0px" }}>
        {nextCustomer && (
          <MdmNextStepPrompt
            step={1}
            recordLabel={`Khách hàng ${nextCustomer.code} đã được tạo.`}
            actionLabel="Tạo Dự án"
            onContinue={continueToProject}
            onDismiss={() => setNextCustomer(undefined)}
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
              ? { message: `Đang xem Khách hàng ${contextFilter.customerCode || ""}`, invalid: contextFilter.invalid, hasMatches: contextMatchCount > 0, onClear: onClearContext }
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
          loading={vm.isLoading}
          onEdit={formVM.openEditModal}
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
        {vm.isCursorPaging ? (
          <CatalogCursorPagination
            currentPage={vm.currentPage}
            pageSize={vm.pageSize}
            itemCount={filteredCategories.length}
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

export const SupportCategoriesPage: React.FC<ISupportCategoriesPageProps> = ({
  categories,
  catalog,
  access,
}) => {
  const query = useMdmContextQuery();
  const { canViewProjects, canCreateProjects } = useMdmDestinationAccessVM();
  const navigationProps: ICategoryNavigationProps = {
    contextFilter: {
      customerCode: query.customerCode,
      invalid: query.invalidCustomerCode,
    },
    hasContext: Boolean(query.customerCode) || query.invalidCustomerCode,
    onClearContext: () => query.clear("customerCode"),
    getProjectsHref: canViewProjects
      ? (category) => buildProjectsByCustomerPath(category.code)
      : undefined,
    canCreateProjects,
  };

  if (catalog) {
    return (
      <ManagedCategories
        catalog={catalog}
        access={access}
        {...navigationProps}
      />
    );
  }
  return <ReadOnlyCategories categories={categories || []} {...navigationProps} />;
};

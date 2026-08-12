import * as React from "react";
import { useIsMobile, useUnsavedChangesGuard } from "@core/hooks";
import { PageLayout } from "@core/ui/page/PageLayout";
import ActionButton from "@core/ui/buttons/ActionButton";
import { ToastContainer, type IToast } from "@core/ui/Toast";
import { SUPPORT_REGIONS, formatRegionDisplay } from "@features/supportCore";
import type { ISupportCategory } from "../models/ISupportCategory";
import type { ISupportCatalogManagement } from "../models/ISupportCatalogManagement";
import SupportCategoryManagementService from "../services/SupportCategoryManagementService";
import { useCatalogEditorVM } from "../viewmodels/useCatalogEditorVM";
import { ExcelImportModal } from "../components/ExcelImportModal";
import type { ISupportAccess } from "@features/supportAccess";
import { useMdmAccess } from "../ui/MdmAccessContext";
import { MDM_PERMISSION_ACTION_CODES } from "../constants";

import { PaginationControls, usePagination } from "@core/ui/pagination";
import { useCategoryForm, EMPTY_DRAFT } from "../viewmodels/useCategoryForm";
import { useCategoryList } from "../viewmodels/useCategoryList";
import { CategoryTable } from "../components/CategoryManager/CategoryTable";
import { CategoryFilterBar } from "../components/CategoryManager/CategoryFilterBar";
import { CategoryFormModal } from "../components/CategoryManager/CategoryFormModal";

export interface ISupportCategoriesPageProps {
  categories?: readonly ISupportCategory[];
  catalog?: ISupportCatalogManagement;
  access?: ISupportAccess;
}

const ReadOnlyCategories: React.FC<{ categories: readonly ISupportCategory[] }> = ({ categories }) => {
  const isMobile = useIsMobile(768);
  const vm = { records: categories };
  const listVM = useCategoryList(vm);
  const pagination = usePagination<ISupportCategory>(listVM.filteredCategories, 10);

  const totalCount = categories.length;
  const activeCount = categories.filter((c) => c.isActive).length;
  const inactiveCount = categories.filter((c) => !c.isActive).length;

  const regionOptions = [{ value: "", label: "Tất cả" }, { value: "Toàn quốc", label: "Toàn quốc" }, ...SUPPORT_REGIONS.map((r) => ({ value: r, label: formatRegionDisplay(r as any) }))];
  const serviceGroupOptions = [{ value: "", label: "Tất cả" }, { value: "Warranty", label: "Warranty" }, { value: "Post-project", label: "Post-project" }, { value: "Support", label: "Support" }];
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
      <div style={{ background: "#ffffff", padding: isMobile ? "14px" : "20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)", width: "100%", boxSizing: "border-box", overflow: "hidden", marginTop: "16px" }}>
        <CategoryFilterBar isMobile={isMobile} {...listVM} regionOptions={regionOptions} serviceGroupOptions={serviceGroupOptions} statusOptions={statusOptions} />
        <CategoryTable categories={pagination.paginatedItems} hasManageRole={false} onEdit={() => {}} />
        <PaginationControls
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          pageSize={pagination.pageSize}
          totalItems={listVM.filteredCategories.length}
          onPageChange={pagination.setCurrentPage}
          onPageSizeChange={pagination.setPageSize}
          unit="khách hàng"
        />
      </div>
    </PageLayout>
  );
};

const ManagedCategories: React.FC<{ catalog: ISupportCatalogManagement, access?: ISupportAccess }> = ({ catalog, access }) => {
  const isMobile = useIsMobile(768);
  const isTablet = useIsMobile(1024) && !isMobile;
  const service = React.useMemo(() => new SupportCategoryManagementService(catalog), [catalog]);
  const editor = React.useMemo(() => ({ list: () => catalog.listCategories(), save: (draft: any, id?: number) => service.save(draft, id) }), [catalog, service]);
  const vm = useCatalogEditorVM(editor);

  const [dynamicServiceGroups, setDynamicServiceGroups] = React.useState<readonly string[]>(["Warranty", "Post-project", "Support"]);
  const [dynamicRegions, setDynamicRegions] = React.useState<readonly string[]>(["Toàn quốc", ...SUPPORT_REGIONS]);

  const { access: mdmAccess } = useMdmAccess();
  const hasManageRole = mdmAccess.can(MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_MANAGE);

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
  const addToast = (type: any, title: string, message: string) => setToasts(prev => [...prev, { id: `toast-${Date.now()}`, type, title, message, duration: 4000 }]);
  const removeToast = (id: string) => setToasts(prev => prev.filter(t => t.id !== id));

  const handleImportCategories = async (validRows: any[]) => {
    let successCount = 0; const errorsList: string[] = [];
    for (const row of validRows) {
      try {
        const saved = await vm.save({
          code: row.code || "", name: row.name || "", phone: row.phone || row.customerPhone || "", email: row.email || row.customerEmail || "",
          region: row.region || "Toàn quốc", serviceGroup: row.serviceGroup || "Warranty", isActive: row.status ? row.status.toLowerCase() === "hoạt động" : true,
        });
        if (!saved) throw new Error(vm.error || "Không thể lưu dữ liệu khách hàng.");
        successCount++;
      } catch (err: any) {
        errorsList.push(`Khách hàng "${row.code || row.name}": ${err.message || String(err)}`);
      }
    }
    await vm.reload();
    if (errorsList.length > 0) addToast("warning", "Kết quả Import Khách hàng", `Đã nhập thành công ${successCount}/${validRows.length} Khách hàng. Chi tiết lỗi: ${errorsList.join("; ")}`);
    else addToast("success", "Import thành công", `Đã nhập thành công ${successCount} Khách hàng vào hệ thống!`);
  };

  const listVM = useCategoryList(vm);
  const pagination = usePagination<ISupportCategory>(listVM.filteredCategories, 10);
  const formVM = useCategoryForm(async (draft, id) => {
    const saved = await vm.save(draft, id);
    if (saved) addToast("success", "Thành công", id ? "Cập nhật thông tin Khách hàng thành công!" : "Tạo mới Khách hàng thành công!");
    return saved;
  }, existingCustomerCodes);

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
      <div style={{ background: "#ffffff", padding: isMobile ? "14px" : "20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)", width: "100%", boxSizing: "border-box", overflow: "hidden", marginTop: "16px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "20px", borderBottom: "1px solid #edebe9", paddingBottom: "16px" }}>
          <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 600 }}>Danh sách Khách hàng & Nhóm dịch vụ</h3>
          {hasManageRole && (
            <div style={{ display: "flex", gap: "8px" }}>
              <ActionButton variant="ghost" iconName="ExcelDocument" label="Import Excel" onClick={() => formVM.setIsImportModalOpen(true)} />
              <ActionButton variant="full" iconName="Add" label="Thêm khách hàng mới" onClick={formVM.openAddModal} />
            </div>
          )}
        </div>
        <CategoryFilterBar isMobile={isMobile} {...listVM} regionOptions={regionOptions} serviceGroupOptions={serviceGroupOptions} statusOptions={statusOptions} />
        <CategoryTable categories={pagination.paginatedItems} hasManageRole={hasManageRole} onEdit={formVM.openEditModal} />
        <PaginationControls
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          pageSize={pagination.pageSize}
          totalItems={listVM.filteredCategories.length}
          onPageChange={pagination.setCurrentPage}
          onPageSizeChange={pagination.setPageSize}
          unit="khách hàng"
        />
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

export const SupportCategoriesPage: React.FC<ISupportCategoriesPageProps> = ({ categories, catalog, access }) => {
  if (catalog) return <ManagedCategories catalog={catalog} access={access} />;
  return <ReadOnlyCategories categories={categories || []} />;
};

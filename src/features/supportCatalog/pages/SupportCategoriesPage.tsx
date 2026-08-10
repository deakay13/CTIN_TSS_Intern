import * as React from "react";

import { useIsMobile, useDebounce, useResetScroll } from "@core/hooks";
import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";
import DataTable, { Column } from "@core/ui/table/DataTable";
import SearchBox from "@core/ui/SearchBox/SearchBox";
import DropdownField from "@core/ui/fields/DropdownField";
import FeatureDropdownField from "../components/FeatureDropdownField";
import CustomTextField from "@core/ui/fields/CustomTextField";
import EditButton from "@core/ui/buttons/EditButton";
import ActionButton from "@core/ui/buttons/ActionButton";
import DateField from "@core/ui/DateField/DateField";
import { CustomCheckbox } from "@core/ui/Checkbox/CustomCheckbox";
import Modal from "@core/ui/Modal/Modal";
import { InlineAlert } from "@core/ui/InlineAlert";
import { ToastContainer, type IToast } from "@core/ui/Toast";
import { PaginationControls, usePagination } from "@core/ui/pagination";
import { SUPPORT_REGIONS, formatRegionDisplay, isRegionMatch } from "@features/supportCore";

import type { ISupportCategory } from "../models/ISupportCategory";
import type { ISupportCatalogManagement, ISupportCategoryDraft } from "../models/ISupportCatalogManagement";
import SupportCategoryManagementService from "../services/SupportCategoryManagementService";
import CatalogOverflowActions from "../components/CatalogOverflowActions";
import { useCatalogEditorVM } from "../viewmodels/useCatalogEditorVM";
import { ExcelImportModal } from "../components/ExcelImportModal";
import CatalogExcelTemplateService from "../services/CatalogExcelTemplateService";
import type { ISupportAccess } from "@features/supportAccess";
import { useMdmAccess } from "../ui/MdmAccessContext";
import { MDM_PERMISSION_ACTION_CODES } from "../constants";

const ENG_L1 = "L1";
const TL_L1 = "RegionalLead";

export interface ISupportCategoriesPageProps {
  categories?: readonly ISupportCategory[];
  catalog?: ISupportCatalogManagement;
  access?: ISupportAccess;
}

interface ICategoryFormValues {
  code: string;
  name: string;
  phone: string;
  email: string;
  region: string;
  serviceGroup: string;
  isActive: boolean;
}

const EMPTY_DRAFT: ICategoryFormValues = {
  code: "",
  name: "",
  phone: "",
  email: "",
  region: "Toàn quốc",
  serviceGroup: "Warranty",
  isActive: true,
};

const useResponsiveLayout = () => {
  const isMobile = useIsMobile(768);
  const isTabletOrMobile = useIsMobile(1024);
  const isTablet = isTabletOrMobile && !isMobile;
  const isDesktop = !isTabletOrMobile;
  return { isMobile, isTablet, isDesktop };
};

const parseDateFilter = (val?: string): Date | null => {
  if (!val || !val.trim()) return null;
  if (val.includes("/")) {
    const parts = val.split("/").map(Number);
    if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
      return new Date(parts[2], parts[1] - 1, parts[0]);
    }
  }
  const d = new Date(val);
  return isNaN(d.getTime()) ? null : d;
};

const ReadOnlyCategories: React.FC<{ categories: readonly ISupportCategory[] }> = ({ categories }) => {
  const { isMobile, isTablet } = useResponsiveLayout();
  const [searchTerm, setSearchTerm] = React.useState("");
  const [selectedRegion, setSelectedRegion] = React.useState("");
  const [selectedServiceGroup, setSelectedServiceGroup] = React.useState("");
  const [selectedStatus, setSelectedStatus] = React.useState("all");

  const totalCount = categories.length;
  const activeCount = categories.filter((c) => c.isActive).length;
  const inactiveCount = categories.filter((c) => !c.isActive).length;

  const filteredCategories = React.useMemo(() => {
    return categories.filter((category) => {
      const matchSearch =
        !searchTerm.trim() ||
        category.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        category.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (!!category.phone && category.phone.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (!!category.email && category.email.toLowerCase().includes(searchTerm.toLowerCase()));

      const matchRegion = isRegionMatch(category.region, selectedRegion);

      const matchServiceGroup = !selectedServiceGroup || (category.serviceGroup && category.serviceGroup.toLowerCase() === selectedServiceGroup.toLowerCase());

      const matchStatus =
        selectedStatus === "all"
          ? true
          : selectedStatus === "active"
          ? category.isActive
          : !category.isActive;

      return matchSearch && matchRegion && matchServiceGroup && matchStatus;
    });
  }, [categories, searchTerm, selectedRegion, selectedServiceGroup, selectedStatus]);

  const columns: Column<ISupportCategory>[] = [
    {
      id: "code",
      title: "Mã Khách hàng",
      width: "150px",
      sortAccessor: (item) => item.code,
      render: (item) => (
        <span style={{ fontWeight: 600, color: "#0078d4" }}>
          {item.code}
        </span>
      ),
    },
    {
      id: "name",
      title: "Tên Khách hàng",
      width: "220px",
      sortAccessor: (item) => item.name,
      render: (item) => item.name,
    },
    {
      id: "phone",
      title: "Số điện thoại",
      width: "140px",
      sortAccessor: (item) => item.phone || "",
      render: (item) => item.phone || "—",
    },
    {
      id: "email",
      title: "Email",
      width: "180px",
      sortAccessor: (item) => item.email || "",
      render: (item) => item.email || "—",
    },
    {
      id: "region",
      title: "Khu vực",
      width: "140px",
      sortAccessor: (item) => item.region || "",
      render: (item) => (
        <span style={{ padding: "4px 8px", borderRadius: "4px", backgroundColor: "#f3f2f1", fontSize: "13px" }}>
          {item.region || "Toàn quốc"}
        </span>
      ),
    },
    {
      id: "serviceGroup",
      title: "Nhóm dịch vụ",
      width: "180px",
      sortAccessor: (item) => item.serviceGroup || "",
      render: (item) => item.serviceGroup || "Warranty",
    },
    {
      id: "isActive",
      title: "Trạng thái",
      width: "140px",
      sortAccessor: (item) => (item.isActive ? "Active" : "Inactive"),
      render: (item) => (
        <span
          style={{
            display: "inline-block",
            padding: "4px 10px",
            borderRadius: "12px",
            fontSize: "12px",
            fontWeight: 600,
            color: item.isActive ? "#107c41" : "#a80000",
            backgroundColor: item.isActive ? "#dff6dd" : "#fde7e9",
            whiteSpace: "nowrap",
          }}
        >
          {item.isActive ? "Hoạt động" : "Không hoạt động"}
        </span>
      ),
    },
  ];

  const regionOptions = [
    { value: "", label: "Tất cả" },
    { value: "Toàn quốc", label: "Toàn quốc" },
    ...SUPPORT_REGIONS.map((r) => ({ value: r, label: formatRegionDisplay(r) })),
  ];

  const serviceGroupOptions = [
    { value: "", label: "Tất cả" },
    { value: "Warranty", label: "Warranty" },
    { value: "Post-project", label: "Post-project" },
    { value: "Support", label: "Support" },
  ];

  const statusOptions = [
    { value: "all", label: "Tất cả" },
    { value: "active", label: "Hoạt động" },
    { value: "inactive", label: "Không hoạt động" },
  ];

  return (
    <PageLayout
      title="Danh mục Khách hàng"
      description="Quản lý chi tiết Mã Khách hàng, Tên Khách hàng, Khu vực, Nhóm dịch vụ và Trạng thái."
    >
      {/* Summary Cards Grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: isMobile ? "1fr" : isTablet ? "repeat(2, 1fr)" : "repeat(3, 1fr)",
          gap: isMobile ? "12px" : "16px",
          marginBottom: "0px",
          width: "100%",
          maxWidth: "100%",
          boxSizing: "border-box",
        }}
      >
        <div style={{ background: "#ffffff", padding: isMobile ? "12px 16px" : "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px" }}>TỔNG SỐ KHÁCH HÀNG</div>
          <div style={{ fontSize: isMobile ? "22px" : "26px", fontWeight: 700, color: "#0078d4", marginTop: "4px" }}>{totalCount}</div>
        </div>
        <div style={{ background: "#ffffff", padding: isMobile ? "12px 16px" : "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px" }}>HOẠT ĐỘNG</div>
          <div style={{ fontSize: isMobile ? "22px" : "26px", fontWeight: 700, color: "#107c41", marginTop: "4px" }}>{activeCount}</div>
        </div>
        <div style={{ background: "#ffffff", padding: isMobile ? "12px 16px" : "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px" }}>KHÔNG HOẠT ĐỘNG</div>
          <div style={{ fontSize: isMobile ? "22px" : "26px", fontWeight: 700, color: "#a80000", marginTop: "4px" }}>{inactiveCount}</div>
        </div>
      </div>

      {/* Main Content Card Container */}
      <div
        style={{
          background: "#ffffff",
          padding: isMobile ? "14px" : "20px",
          borderRadius: "8px",
          border: "1px solid #e1dfdd",
          boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)",
          width: "100%",
          maxWidth: "100%",
          boxSizing: "border-box",
          overflow: "hidden",
        }}
      >
        {/* Filter toolbar */}
        <div
          style={{
            display: "flex",
            flexDirection: isMobile ? "column" : "row",
            flexWrap: isMobile ? "wrap" : "nowrap",
            gap: "8px",
            marginBottom: "16px",
            alignItems: isMobile ? "stretch" : "flex-end",
            width: "100%",
            maxWidth: "100%",
            boxSizing: "border-box",
            overflowX: "auto",
          }}
        >
          <div style={{ flex: isMobile ? "1 1 100%" : "1 1 200px", minWidth: isMobile ? "100%" : "200px" }}>
            <SearchBox
              value={searchTerm}
              onChange={setSearchTerm}
              placeholder="Mã khách hàng và tên khách hàng"
            />
          </div>
          <div style={{ flex: isMobile ? "1 1 100%" : "0 0 120px", minWidth: isMobile ? "100%" : "120px" }}>
            <FeatureDropdownField
              searchable
              label="Khu vực"
              value={selectedRegion}
              options={regionOptions}
              onChange={setSelectedRegion}
            />
          </div>
          <div style={{ flex: isMobile ? "1 1 100%" : "0 0 120px", minWidth: isMobile ? "100%" : "120px" }}>
            <FeatureDropdownField
              searchable
              label="Nhóm dịch vụ"
              value={selectedServiceGroup}
              options={serviceGroupOptions}
              onChange={setSelectedServiceGroup}
            />
          </div>
          <div style={{ flex: isMobile ? "1 1 100%" : "0 0 120px", minWidth: isMobile ? "100%" : "120px" }}>
            <FeatureDropdownField
              searchable
              label="Trạng thái"
              value={selectedStatus}
              options={statusOptions}
              onChange={setSelectedStatus}
            />
          </div>
        </div>

        {/* Active Filter Tags */}
        {(!!searchTerm.trim() || !!selectedRegion || !!selectedServiceGroup || selectedStatus !== "all") && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "8px",
              marginBottom: "16px",
              padding: "8px 12px",
              backgroundColor: "#faf9f8",
              borderRadius: "8px",
              border: "1px solid #f3f2f1",
              fontSize: "13px",
            }}
          >
            <span style={{ color: "#605e5c", fontWeight: 600, marginRight: "4px" }}>Đang lọc theo:</span>
            
            {searchTerm.trim() && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
                Từ khóa: <strong>"{searchTerm}"</strong>
                <button onClick={() => setSearchTerm("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa từ khóa">✕</button>
              </span>
            )}

            {selectedRegion && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
                Khu vực: <strong>{formatRegionDisplay(selectedRegion)}</strong>
                <button onClick={() => setSelectedRegion("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa khu vực">✕</button>
              </span>
            )}

            {selectedStatus !== "all" && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
                Trạng thái: <strong>{selectedStatus === "active" ? "Hoạt động" : "Không hoạt động"}</strong>
                <button onClick={() => setSelectedStatus("all")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa trạng thái">✕</button>
              </span>
            )}

            <button
              onClick={() => { setSearchTerm(""); setSelectedRegion(""); setSelectedStatus("all"); }}
              style={{
                display: "inline-flex",
                alignItems: "center",
                padding: "4px 12px",
                borderRadius: "16px",
                border: "1px solid #fde7e9",
                backgroundColor: "#fdf2f2",
                color: "#d13438",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
                marginLeft: "auto",
              }}
            >
              Xóa tất cả
            </button>
          </div>
        )}

        <DataTable
          items={filteredCategories}
          columns={columns}
          emptyTitle="Không tìm thấy khách hàng nào"
          emptyDescription="Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc khu vực/trạng thái."
        />
      </div>
    </PageLayout>
  );
};

const ManagedCategories: React.FC<{ catalog: ISupportCatalogManagement, access?: ISupportAccess }> = ({ catalog, access }) => {
  const { isMobile, isTablet } = useResponsiveLayout();
  const service = React.useMemo(() => new SupportCategoryManagementService(catalog), [catalog]);
  const editor = React.useMemo(
    () => ({
      list: () => catalog.listCategories(),
      save: (draft: ISupportCategoryDraft, id?: number) => service.save(draft, id),
    }),
    [catalog, service]
  );
  const vm = useCatalogEditorVM(editor);

  const [draft, setDraft] = React.useState<ICategoryFormValues>(EMPTY_DRAFT);
  const [editingId, setEditingId] = React.useState<number>();
  const [formError, setFormError] = React.useState<string>();
  const [isModalOpen, setIsModalOpen] = React.useState<boolean>(false);
  const [isImportModalOpen, setIsImportModalOpen] = React.useState<boolean>(false);

  const { access: mdmAccess } = useMdmAccess();

  const hasManageRole = React.useMemo(() => {
    return mdmAccess.can(MDM_PERMISSION_ACTION_CODES.MDM_CUSTOMER_MANAGE);
  }, [mdmAccess]);

  const existingCustomerCodes = React.useMemo(() => {
    const set = new Set<string>();
    vm.records.forEach((r) => set.add(r.code.toLowerCase()));
    return set;
  }, [vm.records]);

  const handleImportCategories = async (validRows: readonly Record<string, string>[]): Promise<void> => {
    let successCount = 0;
    const errorsList: string[] = [];

    for (const row of validRows) {
      try {
        const saved = await vm.save({
          code: row.code || "",
          name: row.name || "",
          phone: row.phone || row.customerPhone || "",
          email: row.email || row.customerEmail || "",
          region: row.region || "Toàn quốc",
          serviceGroup: row.serviceGroup || "Warranty",
          isActive: row.status ? row.status.toLowerCase() === "hoạt động" : true,
        });

        if (!saved) {
          throw new Error(vm.error || "Không thể lưu dữ liệu khách hàng.");
        }
        successCount++;
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        console.error("[Import Category Error]:", row.code, errMsg);
        errorsList.push(`Khách hàng "${row.code || row.name}": ${errMsg}`);
      }
    }

    await vm.reload();

    if (errorsList.length > 0) {
      addToast("warning", "Kết quả Import Khách hàng", `Đã nhập thành công ${successCount}/${validRows.length} Khách hàng. Chi tiết lỗi: ${errorsList.join("; ")}`);
    } else {
      addToast("success", "Import thành công", `Đã nhập thành công ${successCount} Khách hàng vào hệ thống!`);
    }
  };

  // Toast Notifications State
  const [toasts, setToasts] = React.useState<IToast[]>([]);
  const addToast = React.useCallback((type: "success" | "error" | "warning" | "info", title: string, message: string) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    setToasts((prev) => [...prev, { id, type, title, message, duration: 4000 }]);
  }, []);
  const removeToast = React.useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Filters state
  const [searchTerm, setSearchTerm] = React.useState("");
  const debouncedSearchTerm = useDebounce(searchTerm, 300);
  const [selectedRegion, setSelectedRegion] = React.useState("");
  const [selectedServiceGroup, setSelectedServiceGroup] = React.useState("");
  const [selectedStatus, setSelectedStatus] = React.useState("all");

  const totalCount = vm.records.length;
  const activeCount = vm.records.filter((c) => c.isActive).length;
  const inactiveCount = vm.records.filter((c) => !c.isActive).length;

  const submit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const isEditMode = !!editingId;
    if (!draft.code.trim()) {
      setFormError("Vui lòng nhập Mã khách hàng.");
      return;
    }
    if (!draft.name.trim()) {
      setFormError("Vui lòng nhập Tên khách hàng.");
      return;
    }
    if (!draft.region) {
      setFormError("Vui lòng chọn Khu vực.");
      return;
    }
    const cleanCode = draft.code.trim().toUpperCase();
    if (cleanCode.length < 3 || cleanCode.length > 30) {
      setFormError("Mã khách hàng phải từ 3 đến 30 ký tự.");
      return;
    }
    if (!isEditMode && existingCustomerCodes.has(cleanCode.toLowerCase())) {
      setFormError(`Mã khách hàng "${cleanCode}" đã tồn tại trên hệ thống!`);
      return;
    }
    setFormError(undefined);
    try {
      const saved = await vm.save(
        {
          code: cleanCode,
          name: draft.name.trim(),
          phone: draft.phone.trim() || undefined,
          email: draft.email.trim() || undefined,
          region: draft.region,
          serviceGroup: draft.serviceGroup.trim() || undefined,
          isActive: draft.isActive,
        },
        editingId
      );
      if (saved) {
        setDraft(EMPTY_DRAFT);
        setEditingId(undefined);
        setIsModalOpen(false);
        addToast("success", "Thành công", isEditMode ? "Cập nhật thông tin Khách hàng thành công!" : "Tạo mới Khách hàng thành công!");
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    }
  };

  const edit = (category: ISupportCategory): void => {
    setDraft({
      code: category.code,
      name: category.name,
      phone: category.phone || "",
      email: category.email || "",
      region: category.region || "Toàn quốc",
      serviceGroup: category.serviceGroup || "Warranty",
      isActive: category.isActive,
    });
    setEditingId(category.id);
    setFormError(undefined);
    setIsModalOpen(true);
  };

  const closeModal = (): void => {
    setDraft(EMPTY_DRAFT);
    setEditingId(undefined);
    setFormError(undefined);
    setIsModalOpen(false);
  };

  const filteredCategories = React.useMemo(() => {
    return vm.records.filter((category) => {
      const matchSearch =
        !debouncedSearchTerm.trim() ||
        category.name.toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
        category.code.toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
        (!!category.phone && category.phone.toLowerCase().includes(debouncedSearchTerm.toLowerCase())) ||
        (!!category.email && category.email.toLowerCase().includes(debouncedSearchTerm.toLowerCase()));

      const matchRegion = isRegionMatch(category.region, selectedRegion);

      const matchServiceGroup = !selectedServiceGroup || (category.serviceGroup && category.serviceGroup.toLowerCase() === selectedServiceGroup.toLowerCase());

      const matchStatus =
        selectedStatus === "all"
          ? true
          : selectedStatus === "active"
          ? category.isActive
          : !category.isActive;

      return matchSearch && matchRegion && matchServiceGroup && matchStatus;
    });
  }, [vm.records, debouncedSearchTerm, selectedRegion, selectedServiceGroup, selectedStatus]);

  const columns: Column<ISupportCategory>[] = [
    {
      id: "code",
      title: "Mã Khách hàng",
      width: "150px",
      sortAccessor: (item) => item.code,
      render: (item) => (
        <span style={{ fontWeight: 600, color: "#0078d4" }}>
          {item.code}
        </span>
      ),
    },
    {
      id: "name",
      title: "Tên Khách hàng",
      width: "220px",
      sortAccessor: (item) => item.name,
      render: (item) => item.name,
    },
    {
      id: "phone",
      title: "Số điện thoại",
      width: "140px",
      sortAccessor: (item) => item.phone || "",
      render: (item) => item.phone || "—",
    },
    {
      id: "email",
      title: "Email",
      width: "180px",
      sortAccessor: (item) => item.email || "",
      render: (item) => item.email || "—",
    },
    {
      id: "region",
      title: "Khu vực",
      width: "140px",
      sortAccessor: (item) => formatRegionDisplay(item.region),
      render: (item) => (
        <span style={{ padding: "4px 8px", borderRadius: "4px", backgroundColor: "#f3f2f1", fontSize: "13px" }}>
          {formatRegionDisplay(item.region)}
        </span>
      ),
    },
    {
      id: "serviceGroup",
      title: "Nhóm dịch vụ",
      width: "180px",
      sortAccessor: (item) => item.serviceGroup || "",
      render: (item) => item.serviceGroup || "Warranty",
    },
    {
      id: "isActive",
      title: "Trạng thái",
      width: "140px",
      sortAccessor: (item) => (item.isActive ? "Active" : "Inactive"),
      render: (item) => (
        <span
          style={{
            display: "inline-block",
            padding: "4px 10px",
            borderRadius: "12px",
            fontSize: "12px",
            fontWeight: 600,
            color: item.isActive ? "#107c41" : "#a80000",
            backgroundColor: item.isActive ? "#dff6dd" : "#fde7e9",
            whiteSpace: "nowrap",
          }}
        >
          {item.isActive ? "Hoạt động" : "Không hoạt động"}
        </span>
      ),
    },
    ...(hasManageRole ? [{
      id: "actions",
      title: "Thao tác",
      width: "100px",
      align: "center",
      sticky: "right",
      render: (item: ISupportCategory) => (
        <div style={{ display: "flex", justifyContent: "center" }}>
          <CatalogOverflowActions
            actions={[
              {
                key: "edit",
                text: "Chỉnh sửa",
                iconName: "Edit",
                onClick: () => edit(item),
              }
            ]}
            ariaLabel="Thao tác khách hàng"
          />
        </div>
      ),
    } as Column<ISupportCategory>] : []),
  ];

  const [dynamicServiceGroups, setDynamicServiceGroups] = React.useState<readonly string[]>(SERVICE_GROUPS);
  const [dynamicRegions, setDynamicRegions] = React.useState<readonly string[]>(["Toàn quốc", ...SUPPORT_REGIONS]);

  React.useEffect(() => {
    let isMounted = true;
    const cat = catalog as any;
    if (typeof cat?.getCategoryServiceGroupChoices === "function") {
      cat.getCategoryServiceGroupChoices().then((items: string[]) => {
        if (isMounted && items && items.length > 0) {
          setDynamicServiceGroups(items);
        }
      }).catch(() => {});
    }
    if (typeof cat?.getCategoryRegionChoices === "function") {
      cat.getCategoryRegionChoices().then((items: string[]) => {
        if (isMounted && items && items.length > 0) {
          setDynamicRegions(items);
        }
      }).catch(() => {});
    }
    return () => { isMounted = false; };
  }, [catalog]);

  const regionOptions = [
    { value: "", label: "Tất cả" },
    ...dynamicRegions.map((r) => ({ value: r, label: formatRegionDisplay(r) })),
  ];

  const serviceGroupOptions = [
    { value: "", label: "Tất cả" },
    ...dynamicServiceGroups.map((g) => ({ value: g, label: g })),
  ];

  const regionFormOptions = [
    ...dynamicRegions.map((r) => ({ value: r, label: r })),
  ];

  const statusOptions = [
    { value: "all", label: "Tất cả" },
    { value: "active", label: "Hoạt động" },
    { value: "inactive", label: "Không hoạt động" },
  ];

  const serviceGroupFormOptions = [
    ...dynamicServiceGroups.map((g) => ({ value: g, label: g })),
  ];

  const categoryPagination = usePagination(filteredCategories, 10);

  return (
    <PageLayout
      title="Danh mục Khách hàng"
      description="Quản lý chi tiết Mã Khách hàng, Tên Khách hàng, Khu vực, Nhóm dịch vụ và Trạng thái."
    >
      {/* Summary Cards Grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: isMobile ? "1fr" : isTablet ? "repeat(2, 1fr)" : "repeat(3, 1fr)",
          gap: isMobile ? "12px" : "16px",
          marginBottom: "0px",
          width: "100%",
          maxWidth: "100%",
          boxSizing: "border-box",
        }}
      >
        <div style={{ background: "#ffffff", padding: isMobile ? "12px 16px" : "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px" }}>TỔNG SỐ KHÁCH HÀNG</div>
          <div style={{ fontSize: isMobile ? "22px" : "26px", fontWeight: 700, color: "#0078d4", marginTop: "4px" }}>{totalCount}</div>
        </div>
        <div style={{ background: "#ffffff", padding: isMobile ? "12px 16px" : "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px" }}>HOẠT ĐỘNG</div>
          <div style={{ fontSize: isMobile ? "22px" : "26px", fontWeight: 700, color: "#107c41", marginTop: "4px" }}>{activeCount}</div>
        </div>
        <div style={{ background: "#ffffff", padding: isMobile ? "12px 16px" : "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px" }}>KHÔNG HOẠT ĐỘNG</div>
          <div style={{ fontSize: isMobile ? "22px" : "26px", fontWeight: 700, color: "#a80000", marginTop: "4px" }}>{inactiveCount}</div>
        </div>
      </div>

      {/* Main Content Card Container */}
      <div
        style={{
          background: "#ffffff",
          padding: isMobile ? "14px" : "20px",
          borderRadius: "8px",
          border: "1px solid #e1dfdd",
          boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)",
          width: "100%",
          maxWidth: "100%",
          boxSizing: "border-box",
          overflow: "hidden",
        }}
      >
        {/* Header Action Bar */}
        <div
          style={{
            display: "flex",
            flexDirection: isMobile ? "column" : "row",
            flexWrap: "wrap",
            justifyContent: "space-between",
            alignItems: isMobile ? "stretch" : "center",
            gap: "12px",
            marginBottom: "20px",
            borderBottom: "1px solid #edebe9",
            paddingBottom: "16px",
            width: "100%",
            maxWidth: "100%",
            boxSizing: "border-box",
          }}
        >
          <div>
            <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 600, color: "#323130" }}>Danh sách Khách hàng & Nhóm dịch vụ</h3>
          </div>
          {hasManageRole && (
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <ActionButton
                variant="ghost"
                iconName="ExcelDocument"
                label="Import Excel"
                onClick={() => setIsImportModalOpen(true)}
              />
              <ActionButton
                variant="full"
                iconName="Add"
                label="Thêm khách hàng mới"
                onClick={() => {
                  setDraft(EMPTY_DRAFT);
                  setEditingId(undefined);
                  setFormError(undefined);
                  setIsModalOpen(true);
                }}
              />
            </div>
          )}
        </div>

        {/* Modal Import Excel Khách hàng */}
        <ExcelImportModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          entityType="customers"
          existingKeys={existingCustomerCodes}
          onImportConfirm={handleImportCategories}
        />

        {/* Toast Container Portal */}
        <ToastContainer toasts={toasts} position="top-right" onRemoveToast={removeToast} />

        {/* Filter toolbar */}
        <div
          style={{
            display: "flex",
            flexDirection: isMobile ? "column" : "row",
            flexWrap: isMobile ? "wrap" : "nowrap",
            gap: "8px",
            marginBottom: "16px",
            alignItems: isMobile ? "stretch" : "flex-end",
            width: "100%",
            maxWidth: "100%",
            boxSizing: "border-box",
            overflowX: "auto",
          }}
        >
          <div style={{ flex: isMobile ? "1 1 100%" : "1 1 200px", minWidth: isMobile ? "100%" : "200px" }}>
            <SearchBox
              value={searchTerm}
              onChange={setSearchTerm}
              placeholder="Mã khách hàng và tên khách hàng"
            />
          </div>
          <div style={{ flex: isMobile ? "1 1 100%" : "0 0 120px", minWidth: isMobile ? "100%" : "120px" }}>
            <FeatureDropdownField
              searchable
              label="Khu vực"
              value={selectedRegion}
              options={regionOptions}
              onChange={setSelectedRegion}
            />
          </div>
          <div style={{ flex: isMobile ? "1 1 100%" : "0 0 120px", minWidth: isMobile ? "100%" : "120px" }}>
            <FeatureDropdownField
              searchable
              label="Nhóm dịch vụ"
              value={selectedServiceGroup}
              options={serviceGroupOptions}
              onChange={setSelectedServiceGroup}
            />
          </div>
          <div style={{ flex: isMobile ? "1 1 100%" : "0 0 120px", minWidth: isMobile ? "100%" : "120px" }}>
            <FeatureDropdownField
              searchable
              label="Trạng thái"
              value={selectedStatus}
              options={statusOptions}
              onChange={setSelectedStatus}
            />
          </div>
        </div>

        {/* Active Filter Tags */}
        {(!!searchTerm.trim() || !!selectedRegion || !!selectedServiceGroup || selectedStatus !== "all") && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              flexWrap: "wrap",
              gap: "8px",
              marginBottom: "16px",
              padding: "8px 12px",
              backgroundColor: "#faf9f8",
              borderRadius: "8px",
              border: "1px solid #f3f2f1",
              fontSize: "13px",
            }}
          >
            <span style={{ color: "#605e5c", fontWeight: 600, marginRight: "4px" }}>Đang lọc theo:</span>
            
            {searchTerm.trim() && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
                Từ khóa: <strong>"{searchTerm}"</strong>
                <button onClick={() => setSearchTerm("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa từ khóa">✕</button>
              </span>
            )}

            {selectedRegion && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
                Khu vực: <strong>{formatRegionDisplay(selectedRegion)}</strong>
                <button onClick={() => setSelectedRegion("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa khu vực">✕</button>
              </span>
            )}

            {selectedServiceGroup && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
                Nhóm dịch vụ: <strong>{selectedServiceGroup}</strong>
                <button onClick={() => setSelectedServiceGroup("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa nhóm dịch vụ">✕</button>
              </span>
            )}

            {selectedStatus !== "all" && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
                Trạng thái: <strong>{selectedStatus === "active" ? "Hoạt động" : "Không hoạt động"}</strong>
                <button onClick={() => setSelectedStatus("all")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa trạng thái">✕</button>
              </span>
            )}

            <button
              onClick={() => { setSearchTerm(""); setSelectedRegion(""); setSelectedServiceGroup(""); setSelectedStatus("all"); }}
              style={{
                display: "inline-flex",
                alignItems: "center",
                padding: "4px 12px",
                borderRadius: "16px",
                border: "1px solid #fde7e9",
                backgroundColor: "#fdf2f2",
                color: "#d13438",
                fontSize: "12px",
                fontWeight: 600,
                cursor: "pointer",
                marginLeft: "auto",
              }}
            >
              Xóa tất cả
            </button>
          </div>
        )}

        {/* DataTable */}
        <DataTable
          items={categoryPagination.paginatedItems}
          columns={columns}
          loading={vm.isLoading}
          emptyTitle="Không tìm thấy thông tin khách hàng nào"
          emptyDescription="Chưa có thông tin phù hợp với bộ lọc hoặc từ khóa tìm kiếm của bạn."
        />

        <PaginationControls
          currentPage={categoryPagination.currentPage}
          totalPages={categoryPagination.totalPages}
          pageSize={categoryPagination.pageSize}
          totalItems={filteredCategories.length}
          pageSizeOptions={[10, 20, 50, 100]}
          onPageChange={categoryPagination.setCurrentPage}
          onPageSizeChange={categoryPagination.setPageSize}
          unit="khách hàng"
        />
      </div>

      {/* Modal Dialog Popup cho Thêm / Sửa khách hàng */}
      <Modal
        isOpen={isModalOpen}
        onClose={closeModal}
        title={editingId ? "Cập nhật thông tin khách hàng" : "Thêm thông tin khách hàng mới"}
        size={isMobile ? "fullscreen" : "medium"}
        headerIcon={editingId ? "Edit" : "Add"}
        closeOnOverlayClick={false}
        footer={
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", width: "100%" }}>
            <ActionButton
              variant="full"
              iconName="Save"
              label={vm.isSaving ? "Đang lưu..." : editingId ? "Cập nhật" : "Tạo khách hàng"}
              disabled={vm.isSaving}
              buttonType="submit"
              onClick={() => {
                const form = document.getElementById("support-category-modal-form") as HTMLFormElement;
                if (form) form.requestSubmit();
              }}
            />
          </div>
        }
      >
        {(formError || vm.error) && (
          <div style={{ marginBottom: "16px" }}>
            <InlineAlert type="error" message={formError || vm.error} />
          </div>
        )}

        <form id="support-category-modal-form" onSubmit={(event) => { void submit(event); }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "16px", marginBottom: "16px" }}>
            <CustomTextField
              label="Mã Khách hàng"
              required
              value={draft.code}
              placeholder="VD: KH-VNPT hoặc KH-MOBIFONE"
              onChange={(val) => setDraft((curr) => ({ ...curr, code: val }))}
            />
            <CustomTextField
              label="Tên Khách hàng"
              required
              value={draft.name}
              placeholder="VD: Tập đoàn VNPT hoặc Tổng Công ty Viễn thông Mobifone"
              onChange={(val) => setDraft((curr) => ({ ...curr, name: val }))}
            />
            <CustomTextField
              label="Số điện thoại"
              value={draft.phone}
              placeholder="VD: 0901234567"
              onChange={(val) => setDraft((curr) => ({ ...curr, phone: val }))}
            />
            <CustomTextField
              label="Email"
              value={draft.email}
              placeholder="VD: contact@vnpt.vn"
              onChange={(val) => setDraft((curr) => ({ ...curr, email: val }))}
            />
            <FeatureDropdownField
              label="Khu vực"
              searchable
              value={draft.region}
              options={regionFormOptions}
              onChange={(val) => setDraft((curr) => ({ ...curr, region: val }))}
            />
            <FeatureDropdownField
              label="Nhóm dịch vụ"
              required
              searchable
              value={draft.serviceGroup}
              options={serviceGroupFormOptions}
              onChange={(val) => setDraft((curr) => ({ ...curr, serviceGroup: val }))}
            />
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: "4px" }}>
              <CustomCheckbox
                checked={draft.isActive}
                onChange={(_, checked) => setDraft((curr) => ({ ...curr, isActive: !!checked }))}
              />
              <span style={{ fontSize: "14px", fontWeight: 500 }}>Kích hoạt hồ sơ khách hàng (Hoạt động)</span>
            </div>
          </div>
        </form>
      </Modal>
    </PageLayout>
  );
};

export const SERVICE_GROUPS = [
  "Warranty",
  "Post-project",
  "Support",
] as const;

export const SupportCategoriesPage: React.FC<ISupportCategoriesPageProps> = ({ categories, catalog, access }) => {
  if (catalog) return <ManagedCategories catalog={catalog} access={access} />;
  return <ReadOnlyCategories categories={categories || []} />;
};

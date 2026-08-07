import * as React from "react";

import { useIsMobile, useDebounce, useUnsavedChangesGuard } from "@core/hooks";
import { PageLayout } from "@core/ui/page/PageLayout";
import { PageState } from "@core/ui/page/PageState";
import DataTable, { Column } from "@core/ui/table/DataTable";
import SearchBox from "@core/ui/SearchBox/SearchBox";
import DropdownField from "@core/ui/fields/DropdownField";
import FeatureDropdownField from "../components/FeatureDropdownField";
import CustomTextField from "@core/ui/fields/CustomTextField";
import DateField from "@core/ui/DateField/DateField";
import EditButton from "@core/ui/buttons/EditButton";
import ActionButton from "@core/ui/buttons/ActionButton";
import { CustomCheckbox } from "@core/ui/Checkbox/CustomCheckbox";
import Modal from "@core/ui/Modal/Modal";
import { InlineAlert } from "@core/ui/InlineAlert";
import { ToastContainer, type IToast } from "@core/ui/Toast";
import { PaginationControls, usePagination } from "@core/ui/pagination";
import { SUPPORT_REGIONS, formatRegionDisplay, isRegionMatch, type SupportRegion } from "@features/supportCore";
import type { ISupportCategory } from "../models/ISupportCategory";
import type { ISupportProject } from "../models/ISupportProject";
import type { ISupportCatalogManagement, ISupportProjectDraft } from "../models/ISupportCatalogManagement";
import SupportProjectService from "../services/SupportProjectService";
import { useCatalogEditorVM } from "../viewmodels/useCatalogEditorVM";
import { ExcelImportModal } from "../components/ExcelImportModal";
import CatalogExcelTemplateService from "../services/CatalogExcelTemplateService";
import CatalogOverflowActions from "../components/CatalogOverflowActions";
import type { ISupportAccess } from "@features/supportAccess";
import { useAdmAccess, ADM_COORDINATOR_SET_CODE } from "@features/supportAccess";

const ENG_L1 = "L1";
const TL_L1 = "RegionalLead";

export interface ISupportProjectsPageProps {
  projects?: readonly ISupportProject[];
  catalog?: ISupportCatalogManagement;
  access?: ISupportAccess;
}

interface IProjectFormValues {
  code: string;
  projectName: string;
  customerName: string;
  owningRegion: "" | SupportRegion;
  customerServiceStartAt: string;
  customerServiceEndAt: string;
  slaPolicy: string;
  supportTeam: string;
  isActive: boolean;
  status: string;
}

const EMPTY_DRAFT: IProjectFormValues = {
  code: "",
  projectName: "",
  customerName: "",
  owningRegion: "",
  customerServiceStartAt: "",
  customerServiceEndAt: "",
  slaPolicy: "",
  supportTeam: "",
  isActive: false,
  status: "Active",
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

const toDateValue = (date: Date | string | undefined): string => {
  if (!date) return "";
  const d = typeof date === "string" ? new Date(date) : date;
  if (isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
};

const formatDateDisplay = (date: Date | string | undefined): string => {
  if (!date) return "-";
  const d = typeof date === "string" ? new Date(date) : date;
  if (isNaN(d.getTime())) return "-";
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
};

const useResponsiveLayout = () => {
  const isMobile = useIsMobile(768);
  const isTabletOrMobile = useIsMobile(1024);
  const isTablet = isTabletOrMobile && !isMobile;
  const isDesktop = !isTabletOrMobile;
  return { isMobile, isTablet, isDesktop };
};

const ReadOnlyProjects: React.FC<{ projects: readonly ISupportProject[] }> = ({ projects }) => {
  const { isMobile, isTablet } = useResponsiveLayout();
  const [searchTerm, setSearchTerm] = React.useState("");
  const [selectedRegion, setSelectedRegion] = React.useState("");
  const [selectedSla, setSelectedSla] = React.useState("");
  const [selectedStatus, setSelectedStatus] = React.useState("all");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");

  const totalCount = projects.length;
  const activeCount = projects.filter((p) => p.isActive).length;
  const inactiveCount = projects.filter((p) => !p.isActive).length;

  const filteredProjects = React.useMemo(() => {
    return projects.filter((project) => {
      const matchSearch =
        !searchTerm.trim() ||
        project.customerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        project.code.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (project.projectName && project.projectName.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (project.supportTeam && project.supportTeam.toLowerCase().includes(searchTerm.toLowerCase()));

      const matchRegion = isRegionMatch(project.owningRegion, selectedRegion);

      const matchSla =
        !selectedSla ||
        (project.slaPolicy && project.slaPolicy.toLowerCase().includes(selectedSla.toLowerCase())) ||
        (!project.slaPolicy && "sla standard 24/7".toLowerCase().includes(selectedSla.toLowerCase()));

      const matchStatus =
        selectedStatus === "all"
          ? true
          : selectedStatus === "active"
          ? project.isActive
          : !project.isActive;

      const filterStart = parseDateFilter(startDate);
      const filterEnd = parseDateFilter(endDate);

      const projectStart = project.customerServiceStartAt ? new Date(project.customerServiceStartAt) : null;
      const projectEnd = project.customerServiceEndAt ? new Date(project.customerServiceEndAt) : null;

      const matchStartDate = !filterStart || (projectEnd ? projectEnd >= filterStart : true);
      const matchEndDate = !filterEnd || (projectEnd ? projectEnd <= new Date(filterEnd.getFullYear(), filterEnd.getMonth(), filterEnd.getDate(), 23, 59, 59) : true);

      return matchSearch && matchRegion && matchSla && matchStatus && matchStartDate && matchEndDate;
    });
  }, [projects, searchTerm, selectedRegion, selectedSla, selectedStatus, startDate, endDate]);

  const columns: Column<ISupportProject>[] = [
    {
      id: "code",
      title: "Mã Dự án",
      width: "140px",
      sortAccessor: (item) => item.code,
      render: (item) => (
        <span style={{ fontWeight: 600, color: "#0078d4" }}>
          {item.code}
        </span>
      ),
    },
    {
      id: "projectName",
      title: "Tên Dự án",
      width: "200px",
      sortAccessor: (item) => item.projectName || item.code,
      render: (item) => item.projectName || item.code,
    },
    {
      id: "customerName",
      title: "Khách hàng",
      width: "180px",
      sortAccessor: (item) => item.customerName,
      render: (item) => item.customerName,
    },
    {
      id: "owningRegion",
      title: "Khu vực",
      width: "140px",
      sortAccessor: (item) => item.owningRegion,
      render: (item) => (
        <span style={{ padding: "4px 8px", borderRadius: "4px", backgroundColor: "#f3f2f1", fontSize: "13px" }}>
          {item.owningRegion}
        </span>
      ),
    },
    {
      id: "servicePeriod",
      title: "Thời hạn Service",
      width: "180px",
      sortAccessor: (item) => item.customerServiceStartAt,
      render: (item) => (
        <div style={{ fontSize: "13px", lineHeight: "1.5" }}>
          <div>Từ {formatDateDisplay(item.customerServiceStartAt)}</div>
          <div style={{ color: "#605e5c" }}>đến {formatDateDisplay(item.customerServiceEndAt)}</div>
        </div>
      ),
    },
    {
      id: "slaPolicy",
      title: "SLA áp dụng",
      width: "150px",
      sortAccessor: (item) => item.slaPolicy || "",
      render: (item) => item.slaPolicy || "Chưa gắn SLA",
    },
    {
      id: "supportTeam",
      title: "Nhóm hỗ trợ",
      width: "160px",
      sortAccessor: (item) => item.supportTeam || "",
      render: (item) => item.supportTeam || "Chưa phân công nhóm",
    },
    {
      id: "isActive",
      title: "Trạng thái",
      width: "130px",
      sortAccessor: (item) => item.status || (item.isActive ? "Active" : "Inactive"),
      render: (item) => {
        const today = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
        const isExpiredByDate = item.customerServiceEndAt && new Date(item.customerServiceEndAt) < today;

        let label = "Đang áp dụng";
        let color = "#107c41";
        let bg = "#dff6dd";

        if (isExpiredByDate) {
          label = "Hết hạn";
          color = "#b45309";
          bg = "#fef3c7";
        } else if (!item.isActive) {
          label = "Ngưng áp dụng";
          color = "#a80000";
          bg = "#fde7e9";
        } else {
          label = "Đang áp dụng";
          color = "#107c41";
          bg = "#dff6dd";
        }

        return (
          <span
            style={{
              display: "inline-block",
              padding: "4px 10px",
              borderRadius: "12px",
              fontSize: "12px",
              fontWeight: 600,
              color,
              backgroundColor: bg,
              whiteSpace: "nowrap",
            }}
          >
            {label}
          </span>
        );
      },
    },
  ];

  const regionOptions = [
    { value: "", label: "Tất cả" },
    ...SUPPORT_REGIONS.map((r) => ({ value: r, label: formatRegionDisplay(r) })),
  ];

  const statusOptions = [
    { value: "all", label: "Tất cả" },
    { value: "active", label: "Đang áp dụng" },
    { value: "inactive", label: "Ngưng áp dụng" },
    { value: "draft", label: "Bản nháp" },
    { value: "expired", label: "Hết hạn" },
  ];

  return (
    <PageLayout
      title="Dự Án"
      description="Quản lý chi tiết Mã Dự án, Tên Dự án, Khách hàng, Khu vực, Thời hạn Service, SLA áp dụng, Nhóm hỗ trợ và Trạng thái."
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
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px" }}>TỔNG SỐ DỰ ÁN</div>
          <div style={{ fontSize: isMobile ? "22px" : "26px", fontWeight: 700, color: "#0078d4", marginTop: "4px" }}>{totalCount}</div>
        </div>
        <div style={{ background: "#ffffff", padding: isMobile ? "12px 16px" : "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px" }}>ĐANG ÁP DỤNG</div>
          <div style={{ fontSize: isMobile ? "22px" : "26px", fontWeight: 700, color: "#107c41", marginTop: "4px" }}>{activeCount}</div>
        </div>
        <div style={{ background: "#ffffff", padding: isMobile ? "12px 16px" : "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px" }}>NGƯNG ÁP DỤNG</div>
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
        {/* Filter Toolbar */}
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
          <div style={{ flex: isMobile ? "1 1 100%" : "1 1 150px", minWidth: isMobile ? "100%" : "150px" }}>
            <SearchBox
              value={searchTerm}
              onChange={setSearchTerm}
              placeholder="Mã dự án, tên dự án, khách hàng, nhóm hỗ trợ"
            />
          </div>
          <div style={{ flex: isMobile ? "1 1 100%" : "0 0 100px", minWidth: isMobile ? "100%" : "100px" }}>
            <FeatureDropdownField
              searchable
              label="Khu vực"
              value={selectedRegion}
              options={regionOptions}
              onChange={setSelectedRegion}
            />
          </div>
          <div style={{ flex: isMobile ? "1 1 100%" : "0 0 100px", minWidth: isMobile ? "100%" : "100px" }}>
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
        {(!!searchTerm.trim() || !!selectedRegion || selectedStatus !== "all") && (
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
                Trạng thái: <strong>{selectedStatus === "active" ? "Đang áp dụng" : "Ngưng áp dụng"}</strong>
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
          items={filteredProjects}
          columns={columns}
          emptyTitle="Không tìm thấy dự án nào"
          emptyDescription="Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc khu vực/trạng thái."
        />
      </div>
    </PageLayout>
  );
};

const ManagedProjects: React.FC<{ catalog: ISupportCatalogManagement, access?: ISupportAccess }> = ({ catalog, access }) => {
  const { isMobile, isTablet } = useResponsiveLayout();
  const service = React.useMemo(() => new SupportProjectService(catalog), [catalog]);
  const editor = React.useMemo(
    () => ({
      list: () => catalog.listProjects(),
      save: (draft: ISupportProjectDraft, id?: number) => service.save(draft, id),
    }),
    [catalog, service]
  );
  const vm = useCatalogEditorVM(editor);

  const [draft, setDraft] = React.useState<IProjectFormValues>(EMPTY_DRAFT);
  const [editingId, setEditingId] = React.useState<number>();
  const [formError, setFormError] = React.useState<string>();
  const [isModalOpen, setIsModalOpen] = React.useState<boolean>(false);
  const [isImportModalOpen, setIsImportModalOpen] = React.useState<boolean>(false);

  const existingProjectCodes = React.useMemo(() => {
    const set = new Set<string>();
    vm.records.forEach((r) => set.add(r.code.toLowerCase()));
    return set;
  }, [vm.records]);

  const hasEngineerRole = React.useMemo(() => {
    if (!access || !access.isActive) return false;
    return access.roles.some((r: string) => r === "ENG_L1" || r === "TL_L1" || r === "OperationsManager");
  }, [access]);

  const hasCoordinatorRole = React.useMemo(() => {
    if (!access || !access.isActive) return false;
    return access.roles.some((r: string) => r === "TL_L1" || r === "OperationsManager");
  }, [access]);

  const handleActivateProject = async (item: ISupportProject) => {
    try {
      const draft: ISupportProjectDraft = {
        code: item.code,
        projectName: item.projectName,
        customerName: item.customerName || "",
        owningRegion: item.owningRegion,
        customerServiceStartAt: item.customerServiceStartAt,
        customerServiceEndAt: item.customerServiceEndAt,
        slaPolicy: item.slaPolicy || "",
        supportTeam: item.supportTeam || "",
        isActive: true,
        status: "Active",
      };
      await service.save(draft, item.id);
      vm.reload();
    } catch (e) {
      console.error(e);
    }
  };

  const handleDeactivateProject = async (item: ISupportProject) => {
    try {
      const draft: ISupportProjectDraft = {
        code: item.code,
        projectName: item.projectName,
        customerName: item.customerName || "",
        owningRegion: item.owningRegion,
        customerServiceStartAt: item.customerServiceStartAt,
        customerServiceEndAt: item.customerServiceEndAt,
        slaPolicy: item.slaPolicy || "",
        supportTeam: item.supportTeam || "",
        isActive: false,
        status: "Inactive",
      };
      await service.save(draft, item.id);
      vm.reload();
    } catch (e) {
      console.error(e);
    }
  };

const parseExcelDate = (val: any): Date => {
  if (!val) return new Date();
  if (val instanceof Date && !isNaN(val.getTime())) return val;
  const str = String(val).trim();
  const d = new Date(str);
  if (!isNaN(d.getTime())) return d;

  const dmYMatch = str.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/);
  if (dmYMatch) {
    const day = Number(dmYMatch[1]);
    const month = Number(dmYMatch[2]);
    const year = Number(dmYMatch[3]);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12 && year >= 1900) {
      const parsed = new Date(Date.UTC(year, month - 1, day));
      if (!isNaN(parsed.getTime())) return parsed;
    }
  }

  const yMdMatch = str.match(/^(\d{4})[\/-](\d{1,2})[\/-](\d{1,2})$/);
  if (yMdMatch) {
    const year = Number(yMdMatch[1]);
    const month = Number(yMdMatch[2]);
    const day = Number(yMdMatch[3]);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12 && year >= 1900) {
      const parsed = new Date(Date.UTC(year, month - 1, day));
      if (!isNaN(parsed.getTime())) return parsed;
    }
  }

  return new Date();
};

  const handleImportProjects = async (validRows: readonly Record<string, string>[]): Promise<void> => {
    let successCount = 0;
    const errorsList: string[] = [];

    let latestCategories = dynamicCategories;
    if (latestCategories.length === 0 && catalog) {
      try {
        latestCategories = await catalog.listCategories();
        setDynamicCategories(latestCategories);
      } catch {
        // ignore
      }
    }

    let latestSlaOptions = dynamicSlaOptions;
    if (latestSlaOptions.length === 0 && typeof (catalog as any)?.getSlaOptions === "function") {
      try {
        latestSlaOptions = await (catalog as any).getSlaOptions();
        setDynamicSlaOptions(latestSlaOptions);
      } catch {}
    }

    let latestTeamOptions = dynamicSupportTeamOptions;
    if (latestTeamOptions.length === 0 && typeof (catalog as any)?.getSupportTeamOptions === "function") {
      try {
        latestTeamOptions = await (catalog as any).getSupportTeamOptions();
        setDynamicSupportTeamOptions(latestTeamOptions);
      } catch {}
    }

    for (const row of validRows) {
      try {
        const startDate = parseExcelDate(row.serviceStartDate);
        const endDate = row.serviceEndDate ? parseExcelDate(row.serviceEndDate) : new Date(startDate.getTime() + 365 * 86400000);

        let regionVal: SupportRegion = "North";
        if (row.owningRegion) {
          const r = row.owningRegion.toLowerCase();
          if (r.includes("toàn quốc") || r.includes("all") || r.includes("việt nam")) regionVal = "All";
          else if (r.includes("trung") || r.includes("central")) regionVal = "Central";
          else if (r.includes("nam") || r.includes("south")) regionVal = "South";
          else regionVal = "North";
        }

        let custVal = row.customerCode || row.customerName || "";
        const foundCategory = latestCategories.find(
          (c) =>
            (c.code && c.code.toLowerCase() === custVal.trim().toLowerCase()) ||
            (c.name && c.name.toLowerCase() === custVal.trim().toLowerCase()) ||
            (c.name && custVal.trim().toLowerCase().includes(c.name.toLowerCase())) ||
            (c.code && custVal.trim().toLowerCase().includes(c.code.toLowerCase())) ||
            String(c.id) === custVal.trim()
        );
        if (foundCategory) {
          custVal = String(foundCategory.id);
        }

        let slaVal = row.slaPolicy ? row.slaPolicy.trim() : "";
        if (slaVal && latestSlaOptions.length > 0) {
          const foundSla = latestSlaOptions.find(
            (s) =>
              (s.value && s.value.toLowerCase() === slaVal.toLowerCase()) ||
              (s.label && s.label.toLowerCase() === slaVal.toLowerCase()) ||
              (s.label && s.label.toLowerCase().includes(slaVal.toLowerCase())) ||
              (s.value && slaVal.toLowerCase().includes(s.value.toLowerCase()))
          );
          if (foundSla) {
            slaVal = foundSla.value;
          }
        }

        let teamVal = row.supportTeam ? row.supportTeam.trim() : "";
        if (teamVal && latestTeamOptions.length > 0) {
          const foundTeam = latestTeamOptions.find(
            (t) =>
              (t.value && t.value.toLowerCase() === teamVal.toLowerCase()) ||
              (t.label && t.label.toLowerCase() === teamVal.toLowerCase()) ||
              (t.label && t.label.toLowerCase().includes(teamVal.toLowerCase())) ||
              (t.value && teamVal.toLowerCase().includes(t.value.toLowerCase()))
          );
          if (foundTeam) {
            teamVal = foundTeam.value;
          }
        }

        let isActive = true;
        let statusStr = "Active";
        if (row.status) {
          const s = row.status.toLowerCase();
          if (s.includes("ngưng")) { isActive = false; statusStr = "Inactive"; }
          else if (s.includes("nháp")) { isActive = true; statusStr = "Draft"; }
          else if (s.includes("hết hạn")) { isActive = true; statusStr = "Expired"; }
        }

        const saved = await vm.save({
          code: row.code || "",
          projectName: row.name || row.code || "",
          customerName: custVal,
          owningRegion: regionVal,
          customerServiceStartAt: startDate,
          customerServiceEndAt: endDate,
          slaPolicy: slaVal,
          supportTeam: teamVal,
          isActive: isActive,
          status: statusStr,
        } as any);

        if (!saved) {
          throw new Error(vm.error || "Không thể lưu dữ liệu dự án lên hệ thống.");
        }
        successCount++;
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : String(err);
        console.error("[Import Project Error]:", row.code, errMsg);
        errorsList.push(`Dự án "${row.code || 'không mã'}": ${errMsg}`);
      }
    }

    await vm.reload();

    if (errorsList.length > 0) {
      addToast("warning", "Kết quả Import Dự án", `Đã nhập thành công ${successCount}/${validRows.length} Dự án. Chi tiết lỗi: ${errorsList.join("; ")}`);
    } else {
      addToast("success", "Import thành công", `Đã nhập thành công ${successCount} Dự án vào hệ thống!`);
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
  const [selectedRegion, setSelectedRegion] = React.useState("");
  const [selectedSla, setSelectedSla] = React.useState("");
  const [selectedStatus, setSelectedStatus] = React.useState("all");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");

  const totalCount = vm.records.length;
  const activeCount = vm.records.filter((p) => p.isActive).length;
  const inactiveCount = vm.records.filter((p) => !p.isActive).length;

  const submit = async (event: React.FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const isEditMode = !!editingId;
    if (!draft.code.trim()) {
      setFormError("Vui lòng nhập Mã dự án.");
      return;
    }
    if (!draft.customerName.trim()) {
      setFormError("Vui lòng chọn Khách hàng.");
      return;
    }
    if (!draft.owningRegion) {
      setFormError("Vui lòng chọn Khu vực.");
      return;
    }
    if (!draft.customerServiceStartAt) {
      setFormError("Vui lòng chọn Thời hạn Service (Bắt đầu).");
      return;
    }
    if (!draft.customerServiceEndAt) {
      setFormError("Vui lòng chọn Thời hạn Service (Kết thúc).");
      return;
    }
    if (!isEditMode && !draft.slaPolicy.trim()) {
      setFormError("Vui lòng chọn Quy định SLA khi tạo mới dự án.");
      return;
    }
    if (!isEditMode && !draft.supportTeam.trim()) {
      setFormError("Vui lòng chọn Nhóm hỗ trợ khi tạo mới dự án.");
      return;
    }
    const startObj = parseDateFilter(draft.customerServiceStartAt);
    const endObj = parseDateFilter(draft.customerServiceEndAt);
    const todayObj = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());

    if (startObj && startObj < todayObj && !isEditMode) {
      setFormError("Ngày bắt đầu thời hạn Service phải từ ngày hiện tại trở đi.");
      return;
    }

    if (startObj && endObj) {
      if (startObj >= endObj) {
        setFormError("Thời hạn Service: Ngày bắt đầu không được lớn hơn hoặc bằng ngày kết thúc, và ngược lại.");
        return;
      }
    }
    setFormError(undefined);
    try {
      const saved = await vm.save(
        {
          code: draft.code.trim(),
          projectName: draft.projectName.trim() || draft.code.trim(),
          customerName: draft.customerName.trim(),
          owningRegion: draft.owningRegion,
          customerServiceStartAt: parseDateFilter(draft.customerServiceStartAt) || new Date(),
          customerServiceEndAt: parseDateFilter(draft.customerServiceEndAt) || new Date(),
          slaPolicy: draft.slaPolicy.trim() || undefined,
          supportTeam: draft.supportTeam.trim() || undefined,
          isActive: canActivateProject ? draft.isActive : false,
          status: !(canActivateProject ? draft.isActive : false) ? "Inactive" : "Active",
        },
        editingId
      );
      if (saved) {
        setDraft(EMPTY_DRAFT);
        setEditingId(undefined);
        setIsModalOpen(false);
        addToast("success", "Thành công", isEditMode ? "Cập nhật thông tin Dự án thành công!" : "Tạo mới Dự án thành công!");
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : String(err));
    }
  };

  const openModal = (project?: ISupportProject) => {
    if (project) {
        edit(project);
    } else {
        setDraft(EMPTY_DRAFT);
        setEditingId(undefined);
        setFormError(undefined);
        setIsModalOpen(true);
    }
  };

  const edit = async (project: ISupportProject): Promise<void> => {
    let currentSlas = dynamicSlaOptions;
    if (currentSlas.length === 0 && typeof (catalog as any)?.getSlaOptions === "function") {
      try {
        currentSlas = await (catalog as any).getSlaOptions();
        setDynamicSlaOptions(currentSlas);
      } catch {}
    }

    let currentTeams = dynamicSupportTeamOptions;
    if (currentTeams.length === 0 && typeof (catalog as any)?.getSupportTeamOptions === "function") {
      try {
        currentTeams = await (catalog as any).getSupportTeamOptions();
        setDynamicSupportTeamOptions(currentTeams);
      } catch {}
    }

    let matchedCustomerId = project.customerName || "";
    if (matchedCustomerId) {
      const idMatch = /^Khách hàng #(\d+)$/i.exec(matchedCustomerId.trim());
      if (idMatch) {
        matchedCustomerId = idMatch[1];
      } else {
        const foundCat = dynamicCategories.find(
          (c) =>
            String(c.id) === matchedCustomerId ||
            (c.code && c.code.toLowerCase() === matchedCustomerId.toLowerCase()) ||
            (c.name && c.name.toLowerCase() === matchedCustomerId.toLowerCase()) ||
            (c.name && matchedCustomerId.toLowerCase().includes(c.name.toLowerCase())) ||
            (c.code && matchedCustomerId.toLowerCase().includes(c.code.toLowerCase()))
        );
        if (foundCat) {
          matchedCustomerId = String(foundCat.id);
        }
      }
    }

    let matchedSlaVal = project.slaPolicy || "";
    if (matchedSlaVal && currentSlas.length > 0) {
      const foundSla = currentSlas.find(
        (s) =>
          (s.value && s.value.toLowerCase() === matchedSlaVal.toLowerCase()) ||
          (s.label && s.label.toLowerCase() === matchedSlaVal.toLowerCase()) ||
          (s.label && s.label.toLowerCase().includes(matchedSlaVal.toLowerCase())) ||
          (s.value && matchedSlaVal.toLowerCase().includes(s.value.toLowerCase()))
      );
      if (foundSla) {
        matchedSlaVal = foundSla.value;
      }
    }

    let matchedTeamVal = project.supportTeam || "";
    if (matchedTeamVal && currentTeams.length > 0) {
      const foundTeam = currentTeams.find(
        (t) =>
          (t.value && t.value.toLowerCase() === matchedTeamVal.toLowerCase()) ||
          (t.label && t.label.toLowerCase() === matchedTeamVal.toLowerCase()) ||
          (t.label && t.label.toLowerCase().includes(matchedTeamVal.toLowerCase())) ||
          (t.value && matchedTeamVal.toLowerCase().includes(t.value.toLowerCase()))
      );
      if (foundTeam) {
        matchedTeamVal = foundTeam.value;
      }
    }

    setDraft({
      code: project.code,
      projectName: project.projectName || project.code,
      customerName: matchedCustomerId,
      owningRegion: project.owningRegion,
      customerServiceStartAt: formatDateDisplay(project.customerServiceStartAt),
      customerServiceEndAt: formatDateDisplay(project.customerServiceEndAt),
      slaPolicy: matchedSlaVal,
      supportTeam: matchedTeamVal,
      isActive: project.isActive,
      status: project.status || (project.isActive ? "Active" : "Inactive"),
    });
    setEditingId(project.id);
    setFormError(undefined);
    setIsModalOpen(true);
  };

  const closeModal = (): void => {
    setDraft(EMPTY_DRAFT);
    setEditingId(undefined);
    setFormError(undefined);
    setIsModalOpen(false);
  };

  const debouncedSearchTerm = useDebounce(searchTerm, 300);

  useUnsavedChangesGuard(draft, EMPTY_DRAFT, isModalOpen);

  const filteredProjects = React.useMemo(() => {
    return vm.records.filter((project) => {
      const matchSearch =
        !debouncedSearchTerm.trim() ||
        project.customerName.toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
        project.code.toLowerCase().includes(debouncedSearchTerm.toLowerCase()) ||
        (project.projectName && project.projectName.toLowerCase().includes(debouncedSearchTerm.toLowerCase())) ||
        (project.supportTeam && project.supportTeam.toLowerCase().includes(debouncedSearchTerm.toLowerCase()));

      const matchRegion = isRegionMatch(project.owningRegion, selectedRegion);

      const matchSla =
        !selectedSla ||
        (project.slaPolicy && project.slaPolicy.toLowerCase().includes(selectedSla.toLowerCase())) ||
        (!project.slaPolicy && "sla standard 24/7".toLowerCase().includes(selectedSla.toLowerCase()));

      let computedStatus = "active";
      const today = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
      const isExpiredByDate = project.customerServiceEndAt && new Date(project.customerServiceEndAt) < today;

      if (isExpiredByDate) {
        computedStatus = "expired";
      } else if (!project.isActive) {
        computedStatus = "inactive";
      } else if (project.status?.toLowerCase() === "draft") {
        computedStatus = "draft";
      } else {
        computedStatus = "active";
      }

      const matchStatus = selectedStatus === "all" || selectedStatus === computedStatus;

      const filterStart = parseDateFilter(startDate);
      const filterEnd = parseDateFilter(endDate);
      const filterEndDay = filterEnd ? new Date(filterEnd.getFullYear(), filterEnd.getMonth(), filterEnd.getDate(), 23, 59, 59) : null;

      const projectStart = project.customerServiceStartAt ? new Date(project.customerServiceStartAt) : null;
      const projectEnd = project.customerServiceEndAt ? new Date(project.customerServiceEndAt) : null;

      const matchStartDate = !filterStart || (projectEnd ? projectEnd >= filterStart : true);
      const matchEndDate = !filterEndDay || (projectEnd ? projectEnd <= filterEndDay : true);

      return matchSearch && matchRegion && matchSla && matchStatus && matchStartDate && matchEndDate;
    });
  }, [vm.records, debouncedSearchTerm, selectedRegion, selectedSla, selectedStatus, startDate, endDate]);

  const projectPagination = usePagination(filteredProjects, 10);

  // Exact column titles requested: Mã Dự án, Tên Dự án, Khách hàng, Khu vực, Thời hạn Service, SLA áp dụng, Nhóm hỗ trợ, Trạng thái, Thao tác
  const columns: Column<ISupportProject>[] = [
    {
      id: "code",
      title: "Mã Dự án",
      width: "140px",
      sortAccessor: (item) => item.code,
      render: (item) => (
        <span style={{ fontWeight: 600, color: "#0078d4" }}>
          {item.code}
        </span>
      ),
    },
    {
      id: "projectName",
      title: "Tên Dự án",
      width: "200px",
      sortAccessor: (item) => item.projectName || item.code,
      render: (item) => item.projectName || item.code,
    },
    {
      id: "customerName",
      title: "Khách hàng",
      width: "180px",
      sortAccessor: (item) => item.customerName,
      render: (item) => item.customerName,
    },
    {
      id: "owningRegion",
      title: "Khu vực",
      width: "140px",
      sortAccessor: (item) => formatRegionDisplay(item.owningRegion),
      render: (item) => (
        <span style={{ padding: "4px 8px", borderRadius: "4px", backgroundColor: "#f3f2f1", fontSize: "13px" }}>
          {formatRegionDisplay(item.owningRegion)}
        </span>
      ),
    },
    {
      id: "servicePeriod",
      title: "Thời hạn Service",
      width: "180px",
      sortAccessor: (item) => item.customerServiceStartAt,
      render: (item) => (
        <div style={{ fontSize: "13px", lineHeight: "1.5" }}>
          <div>Từ {formatDateDisplay(item.customerServiceStartAt)}</div>
          <div style={{ color: "#605e5c" }}>đến {formatDateDisplay(item.customerServiceEndAt)}</div>
        </div>
      ),
    },
    {
      id: "slaPolicy",
      title: "SLA áp dụng",
      width: "150px",
      sortAccessor: (item) => item.slaPolicy || "",
      render: (item) => item.slaPolicy || "Chưa gắn SLA",
    },
    {
      id: "supportTeam",
      title: "Nhóm hỗ trợ",
      width: "160px",
      sortAccessor: (item) => item.supportTeam || "",
      render: (item) => item.supportTeam || "Chưa phân công nhóm",
    },
    {
      id: "isActive",
      title: "Trạng thái",
      width: "130px",
      sortAccessor: (item) => item.status || (item.isActive ? "Active" : "Inactive"),
      render: (item) => {
        const today = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
        const isExpiredByDate = item.customerServiceEndAt && new Date(item.customerServiceEndAt) < today;

        let label = "Đang áp dụng";
        let color = "#107c41";
        let bg = "#dff6dd";

        if (isExpiredByDate) {
          label = "Hết hạn";
          color = "#b45309";
          bg = "#fef3c7";
        } else if (!item.isActive) {
          label = "Ngưng áp dụng";
          color = "#a80000";
          bg = "#fde7e9";
        } else {
          label = "Đang áp dụng";
          color = "#107c41";
          bg = "#dff6dd";
        }

        return (
          <span
            style={{
              display: "inline-block",
              padding: "4px 10px",
              borderRadius: "12px",
              fontSize: "12px",
              fontWeight: 600,
              color,
              backgroundColor: bg,
              whiteSpace: "nowrap",
            }}
          >
            {label}
          </span>
        );
      },
    },
    ...(hasEngineerRole || hasCoordinatorRole ? [{
      id: "actions",
      title: "Thao tác",
      width: "120px",
      sticky: "right",
      render: (item: ISupportProject) => (
        <div style={{ display: "flex", justifyContent: "center" }}>
          <CatalogOverflowActions
            actions={[
              ...(hasEngineerRole ? [{
                key: "edit",
                text: "Chỉnh sửa",
                iconName: "Edit",
                onClick: () => openModal(item),
              }] : []),
              ...(!item.isActive && hasCoordinatorRole ? [{
                key: "activate",
                text: "Kích hoạt",
                iconName: "Play",
                onClick: () => { void handleActivateProject(item); },
              }] : []),
              ...(item.isActive && hasCoordinatorRole ? [{
                key: "deactivate",
                text: "Ngưng kích hoạt",
                iconName: "Pause",
                onClick: () => { void handleDeactivateProject(item); },
              }] : []),
            ]}
          />
        </div>
      ),
    } as Column<ISupportProject>] : []),
  ];

  const [dynamicRegions, setDynamicRegions] = React.useState<readonly string[]>(["Toàn quốc", "Miền Bắc", "Miền Trung", "Miền Nam"]);
  const [dynamicSlaOptions, setDynamicSlaOptions] = React.useState<{ value: string; label: string }[]>([]);
  const [dynamicSupportTeamOptions, setDynamicSupportTeamOptions] = React.useState<{ value: string; label: string }[]>([]);
  const [dynamicCategories, setDynamicCategories] = React.useState<readonly ISupportCategory[]>([]);

  React.useEffect(() => {
    let isMounted = true;
    if (catalog) {
      catalog.listCategories().then((items) => {
        if (isMounted && items) {
          setDynamicCategories(items);
        }
      }).catch(() => {});
    }

    const cat = catalog as any;
    if (typeof cat?.getProjectRegionChoices === "function") {
      cat.getProjectRegionChoices().then((items: string[]) => {
        if (isMounted && items && items.length > 0) {
          setDynamicRegions(items);
        }
      }).catch(() => {});
    }
    if (typeof cat?.getSlaOptions === "function") {
      cat.getSlaOptions().then((items: { value: string; label: string }[]) => {
        if (isMounted && items) {
          setDynamicSlaOptions(items);
        }
      }).catch(() => {});
    }
    if (typeof cat?.getSupportTeamOptions === "function") {
      cat.getSupportTeamOptions().then((items: { value: string; label: string }[]) => {
        if (isMounted && items) {
          setDynamicSupportTeamOptions(items);
        }
      }).catch(() => {});
    }
    return () => { isMounted = false; };
  }, [catalog]);

  const regionOptions = [
    { value: "", label: "Tất cả" },
    ...dynamicRegions.map((r) => ({ value: r, label: formatRegionDisplay(r) })),
  ];

  const statusOptions = [
    { value: "all", label: "Tất cả" },
    { value: "active", label: "Đang áp dụng" },
    { value: "inactive", label: "Ngưng áp dụng" },
    { value: "draft", label: "Bản nháp" },
    { value: "expired", label: "Hết hạn" },
  ];

  const regionFormOptions = [
    { value: "", label: "Chọn khu vực" },
    ...dynamicRegions.map((r) => {
      let val = "North";
      if (/toàn quốc|toan quoc|all|national|việt nam/i.test(r)) val = "All";
      else if (/nam|south|hcm|hồ chí minh|mn/i.test(r)) val = "South";
      else if (/trung|central|đà nẵng|mt/i.test(r)) val = "Central";
      else if (/bắc|north|hn|hà nội|mb/i.test(r)) val = "North";
      return { value: val, label: r };
    }),
  ];

  // Chỉ lấy Khách hàng ở trạng thái Active (isActive = true)
  const activeCategories = dynamicCategories.filter((c) => c.isActive !== false);

  const existingCustomerKeys = React.useMemo(() => {
    const set = new Set<string>();
    dynamicCategories.forEach((c) => {
      if (c.code) set.add(c.code.toLowerCase());
      if (c.name) set.add(c.name.toLowerCase());
      set.add(String(c.id).toLowerCase());
    });
    return set;
  }, [dynamicCategories]);

  const customerFormOptions = React.useMemo(() => {
    const opts = activeCategories.map((c) => ({ value: String(c.id), label: `${c.name} (${c.code})` }));
    if (draft.customerName && !opts.some((o) => o.value === draft.customerName)) {
      const cat = dynamicCategories.find((c) => c.name === draft.customerName || c.code === draft.customerName || String(c.id) === draft.customerName);
      if (cat) {
        opts.unshift({ value: String(cat.id), label: `${cat.name} (${cat.code})` });
      } else {
        opts.unshift({ value: draft.customerName, label: draft.customerName });
      }
    }
    return [{ value: "", label: "Chọn khách hàng" }, ...opts];
  }, [activeCategories, dynamicCategories, draft.customerName]);

  const supportTeamFormOptions = React.useMemo(() => {
    const opts = [...dynamicSupportTeamOptions];
    if (draft.supportTeam && !opts.some((o) => o.value === draft.supportTeam)) {
      opts.unshift({ value: draft.supportTeam, label: draft.supportTeam });
    }
    return [{ value: "", label: "Chọn đội hỗ trợ" }, ...opts];
  }, [dynamicSupportTeamOptions, draft.supportTeam]);

  const existingSlaKeys = React.useMemo(() => {
    const set = new Set<string>();
    dynamicSlaOptions.forEach((opt) => {
      if (opt.value) set.add(opt.value.toLowerCase());
      if (opt.label) set.add(opt.label.toLowerCase());
    });
    return set;
  }, [dynamicSlaOptions]);

  const existingTeamKeys = React.useMemo(() => {
    const set = new Set<string>();
    dynamicSupportTeamOptions.forEach((opt) => {
      if (opt.value) set.add(opt.value.toLowerCase());
      if (opt.label) set.add(opt.label.toLowerCase());
    });
    return set;
  }, [dynamicSupportTeamOptions]);

  const slaFormOptions = React.useMemo(() => {
    const opts = [...dynamicSlaOptions].sort((a, b) => a.label.localeCompare(b.label, 'vi'));
    if (draft.slaPolicy && !opts.some((o) => o.value === draft.slaPolicy)) {
      opts.unshift({ value: draft.slaPolicy, label: draft.slaPolicy });
    }
    return [{ value: "", label: "Chọn quy định SLA" }, ...opts];
  }, [dynamicSlaOptions, draft.slaPolicy]);

  const slaOptions = React.useMemo(() => {
    const opts = dynamicSlaOptions.map((o) => ({ value: o.value || o.label, label: o.label })).sort((a, b) => a.label.localeCompare(b.label, 'vi'));
    if (opts.length === 0) {
      return [
        { value: "", label: "Tất cả" },
        { value: "SLA Premium 8x5", label: "SLA Premium 8x5" },
        { value: "SLA Standard", label: "SLA Standard" },
        { value: "SLA Standard 24/7", label: "SLA Standard 24/7" },
      ];
    }
    return [{ value: "", label: "Tất cả" }, ...opts];
  }, [dynamicSlaOptions]);

  const hasActiveFilters =
    !!searchTerm.trim() ||
    !!selectedRegion ||
    !!selectedSla ||
    selectedStatus !== "all" ||
    !!startDate ||
    !!endDate;

  const handleClearAllFilters = () => {
    setSearchTerm("");
    setSelectedRegion("");
    setSelectedSla("");
    setSelectedStatus("all");
    setStartDate("");
    setEndDate("");
  };

  const isExpired = React.useMemo(() => {
    if (!draft.customerServiceEndAt) return false;
    const endObj = parseDateFilter(draft.customerServiceEndAt);
    if (!endObj) return false;
    const today = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
    return endObj < today;
  }, [draft.customerServiceEndAt]);

  const canActivateProject = Boolean(
    draft.customerName && draft.customerName.trim() !== "" &&
    draft.slaPolicy && draft.slaPolicy.trim() !== "" &&
    draft.supportTeam && draft.supportTeam.trim() !== "" &&
    !isExpired
  );

  return (
    <PageLayout
      title="Dự Án"
      description="Quản lý chi tiết Mã Dự án, Tên Dự án, Khách hàng, Khu vực, Thời hạn Service, SLA áp dụng, Nhóm hỗ trợ và Trạng thái."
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
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px" }}>TỔNG SỐ DỰ ÁN</div>
          <div style={{ fontSize: isMobile ? "22px" : "26px", fontWeight: 700, color: "#0078d4", marginTop: "4px" }}>{totalCount}</div>
        </div>
        <div style={{ background: "#ffffff", padding: isMobile ? "12px 16px" : "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px" }}>ĐANG ÁP DỤNG</div>
          <div style={{ fontSize: isMobile ? "22px" : "26px", fontWeight: 700, color: "#107c41", marginTop: "4px" }}>{activeCount}</div>
        </div>
        <div style={{ background: "#ffffff", padding: isMobile ? "12px 16px" : "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px" }}>NGƯNG ÁP DỤNG</div>
          <div style={{ fontSize: isMobile ? "22px" : "26px", fontWeight: 700, color: "#a80000", marginTop: "4px" }}>{inactiveCount}</div>
        </div>
      </div>

      {/* Toast Container Portal */}
      <ToastContainer toasts={toasts} position="top-right" onRemoveToast={removeToast} />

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
            <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 600, color: "#323130" }}>Danh sách Dự án Hỗ trợ Kỹ thuật</h3>
          </div>

          {hasEngineerRole && (
            <div style={{ display: "flex", gap: "8px" }}>
              <ActionButton
                variant="ghost"
                iconName="ExcelDocument"
                label="Import Excel"
                onClick={() => setIsImportModalOpen(true)}
              />
              <ActionButton
                variant="full"
                iconName="Add"
                label="Thêm dự án mới"
                onClick={() => openModal()}
              />
            </div>
          )}
        </div>

        {/* Modal Import Excel Dự án */}
        <ExcelImportModal
          isOpen={isImportModalOpen}
          onClose={() => setIsImportModalOpen(false)}
          entityType="projects"
          existingKeys={existingProjectCodes}
          referencedKeys={existingCustomerKeys}
          slaKeys={existingSlaKeys}
          teamKeys={existingTeamKeys}
          onImportConfirm={handleImportProjects}
          dynamicOptions={{
            slaPolicy: dynamicSlaOptions.map((s) => s.label).filter(Boolean),
            supportTeam: dynamicSupportTeamOptions.map((t) => t.label).filter(Boolean),
          }}
        />

        {/* Filter Toolbar */}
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
          <div style={{ flex: isMobile ? "1 1 100%" : "1 1 150px", minWidth: isMobile ? "100%" : "150px" }}>
            <SearchBox
              value={searchTerm}
              onChange={setSearchTerm}
              placeholder="Mã dự án, tên dự án, khách hàng, nhóm hỗ trợ"
            />
          </div>
          <div style={{ flex: isMobile ? "1 1 100%" : "0 0 110px", minWidth: isMobile ? "100%" : "110px" }}>
            <FeatureDropdownField
              searchable
              label="Khu vực"
              value={selectedRegion}
              options={regionOptions}
              onChange={setSelectedRegion}
            />
          </div>
          <div style={{ flex: isMobile ? "1 1 100%" : "0 0 110px", minWidth: isMobile ? "100%" : "110px" }}>
            <FeatureDropdownField
              searchable
              label="SLA áp dụng"
              value={selectedSla}
              options={slaOptions}
              onChange={setSelectedSla}
            />
          </div>
          <div style={{ flex: isMobile ? "1 1 100%" : "0 0 110px", minWidth: isMobile ? "100%" : "110px" }}>
            <FeatureDropdownField
              searchable
              label="Trạng thái"
              value={selectedStatus}
              options={statusOptions}
              onChange={setSelectedStatus}
            />
          </div>
          <div style={{ flex: isMobile ? "1 1 100%" : "0 0 110px", minWidth: isMobile ? "100%" : "110px" }}>
            <DateField
              label="Từ ngày"
              value={startDate}
              onChange={setStartDate}
            />
          </div>
          <div style={{ flex: isMobile ? "1 1 100%" : "0 0 110px", minWidth: isMobile ? "100%" : "110px" }}>
            <DateField
              label="Đến ngày"
              value={endDate}
              onChange={setEndDate}
            />
          </div>
        </div>

        {/* Active Filter Tags Bar */}
        {hasActiveFilters && (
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

            {selectedSla && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
                SLA: <strong>{selectedSla}</strong>
                <button onClick={() => setSelectedSla("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa SLA">✕</button>
              </span>
            )}

            {selectedStatus !== "all" && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
                Trạng thái: <strong>{statusOptions.find(o => o.value === selectedStatus)?.label}</strong>
                <button onClick={() => setSelectedStatus("all")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa trạng thái">✕</button>
              </span>
            )}

            {startDate && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
                Từ ngày: <strong>{startDate}</strong>
                <button onClick={() => setStartDate("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa từ ngày">✕</button>
              </span>
            )}

            {endDate && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
                Đến ngày: <strong>{endDate}</strong>
                <button onClick={() => setEndDate("")} style={{ background: "none", border: "none", color: "#0078d4", cursor: "pointer", fontSize: "12px", padding: 0 }} title="Xóa đến ngày">✕</button>
              </span>
            )}

            <button
              onClick={handleClearAllFilters}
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
          items={projectPagination.paginatedItems}
          columns={columns}
          loading={vm.isLoading}
          emptyTitle="Không tìm thấy dự án nào"
          emptyDescription="Chưa có dự án nào phù hợp với bộ lọc hoặc từ khóa tìm kiếm của bạn."
        />

        <PaginationControls
          currentPage={projectPagination.currentPage}
          totalPages={projectPagination.totalPages}
          pageSize={projectPagination.pageSize}
          totalItems={filteredProjects.length}
          pageSizeOptions={[10, 20, 50, 100]}
          onPageChange={projectPagination.setCurrentPage}
          onPageSizeChange={projectPagination.setPageSize}
          unit="dự án"
        />
      </div>

      {/* Modal Dialog Popup cho Thêm / Sửa dự án hỗ trợ */}
      <Modal
        isOpen={isModalOpen}
        onClose={closeModal}
        title={editingId ? "Cập nhật thông tin dự án" : "Thêm dự án hỗ trợ mới"}
        size={isMobile ? "fullscreen" : isTablet ? "medium" : "large"}
        headerIcon={editingId ? "Edit" : "Add"}
        closeOnOverlayClick={false}
        footer={
          <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", width: "100%" }}>
            <ActionButton
              variant="full"
              iconName="Save"
              label={vm.isSaving ? "Đang lưu..." : editingId ? "Cập nhật" : "Tạo dự án"}
              disabled={vm.isSaving}
              buttonType="submit"
              onClick={() => {
                const form = document.getElementById("support-project-modal-form") as HTMLFormElement;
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

        <form id="support-project-modal-form" onSubmit={(event) => { void submit(event); }}>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: isMobile ? "1fr" : "repeat(2, 1fr)",
              gap: "16px",
              marginBottom: "16px",
            }}
          >
            <CustomTextField
              label="Mã Dự án"
              required
              value={draft.code}
              placeholder="VD: DA-2026-001 hoặc HTKT-NORTH-01"
              onChange={(val) => setDraft((curr) => ({ ...curr, code: val }))}
            />
            <CustomTextField
              label="Tên Dự án"
              required
              value={draft.projectName}
              placeholder="VD: Dự án Bảo trì Hệ thống Mạng VNPT 2026"
              onChange={(val) => setDraft((curr) => ({ ...curr, projectName: val }))}
            />
            <FeatureDropdownField
              label="Khách hàng"
              required
              searchable
              value={draft.customerName}
              options={customerFormOptions}
              onChange={(val) => setDraft((curr) => ({ ...curr, customerName: val }))}
            />
            <FeatureDropdownField
              label="Khu vực"
              required
              searchable
              value={draft.owningRegion}
              options={regionFormOptions}
              onChange={(val) => setDraft((curr) => ({ ...curr, owningRegion: val as SupportRegion }))}
            />
            <DateField
              label="Thời hạn Service (Bắt đầu)"
              required
              value={draft.customerServiceStartAt}
              minDate={editingId ? undefined : new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())}
              onChange={(val) => setDraft((curr) => ({ ...curr, customerServiceStartAt: val }))}
            />
            <DateField
              label="Thời hạn Service (Kết thúc)"
              required
              value={draft.customerServiceEndAt}
              minDate={
                parseDateFilter(draft.customerServiceStartAt) 
                  ? new Date(parseDateFilter(draft.customerServiceStartAt)!.getTime() + 86400000) 
                  : new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())
              }
              onChange={(val) => setDraft((curr) => ({ ...curr, customerServiceEndAt: val }))}
            />
            <FeatureDropdownField
              label="SLA áp dụng"
              required={!editingId}
              searchable
              value={draft.slaPolicy}
              options={slaFormOptions}
              onChange={(val) => setDraft((curr) => ({ ...curr, slaPolicy: val }))}
            />
            <FeatureDropdownField
              label="Nhóm hỗ trợ"
              required={!editingId}
              searchable
              value={draft.supportTeam}
              options={supportTeamFormOptions}
              onChange={(val) => setDraft((curr) => ({ ...curr, supportTeam: val }))}
            />

          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: "6px", marginTop: "14px", padding: "10px 12px", background: canActivateProject ? "#f3f9f4" : "#faf9f8", border: `1px solid ${canActivateProject ? "#bad80a" : "#edebe9"}`, borderRadius: "6px" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <CustomCheckbox
                checked={canActivateProject ? draft.isActive : false}
                disabled={!canActivateProject}
                onChange={(_, checked) => {
                  if (canActivateProject) {
                    setDraft((curr) => ({ ...curr, isActive: !!checked }));
                  }
                }}
              />
              <span style={{ fontSize: "14px", fontWeight: 600, color: canActivateProject ? "#107c41" : "#a19f9d" }}>
                Kích hoạt dự án
              </span>
            </div>
            {!canActivateProject && (
              <span style={{ fontSize: "12px", color: "#a80000", fontStyle: "italic", marginLeft: "24px" }}>
                *(Lưu ý: Dự án phải chưa hết hạn thời gian Service và đã điền đầy đủ Khách hàng, Quy định SLA, Nhóm hỗ trợ thì mới được kích hoạt)*
              </span>
            )}
          </div>
        </form>
      </Modal>
    </PageLayout>
  );
};

export const SupportProjectsPage: React.FC<ISupportProjectsPageProps> = ({ projects, catalog, access }) => {
  if (catalog) return <ManagedProjects catalog={catalog} access={access} />;
  return <ReadOnlyProjects projects={projects || []} />;
};

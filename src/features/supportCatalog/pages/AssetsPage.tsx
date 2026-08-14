import * as React from "react";

import { useIsMobile } from "@core/hooks";
import { PageLayout } from "@core/ui/page/PageLayout";
import DataTable, { Column } from "@core/ui/table/DataTable";
import SearchBox from "@core/ui/SearchBox/SearchBox";
import DropdownField from "../components/FeatureDropdownFieldWithSearch";
import DateField from "@core/ui/DateField/DateField";
import formControlStyles from "@core/ui/styles/FormControls.module.scss";
import { PaginationControls, usePagination } from "@core/ui/pagination";
import { ASSET_STATUSES, type AssetStatus, type IAsset } from "../models/IAsset";
import type { IAssetRmaCase, IAssetRmaEvent, AssetRmaStatus } from "../../assets";
import { RmaCasePanel } from "../../assets";
import type { ISupportCatalogManagement } from "../models/ISupportCatalogManagement";
import { AssetCatalogManager } from "../components/AssetCatalogManager";
import { MdmContextFilter } from "../ui/MdmContextFilter";
import { MdmRecordLink } from "../ui/MdmRecordLink";
import { useMdmContextQuery } from "../viewmodels/useMdmContextQuery";
import { useMdmDestinationAccessVM } from "../viewmodels/useMdmNavigationVM";
import { useMdmGuidedCreationIntent } from "../viewmodels/useMdmGuidedCreationIntent";
import {
  buildProjectPath,
  type IMdmListContextFilter,
} from "../navigation/mdmNavigation";

import type { ISupportAccess } from "@features/supportAccess";

export interface IAssetsPageProps {
  assets?: readonly IAsset[];
  rmaCases?: readonly IAssetRmaCase[];
  rmaEventsByCaseId?: Readonly<Record<number, readonly IAssetRmaEvent[]>>;
  onTransitionRma?(rmaCaseId: number, status: AssetRmaStatus, replacementSerialNumber?: string): Promise<void> | void;
  catalog?: ISupportCatalogManagement;
  access?: ISupportAccess;
}

const formatDateDisplay = (date: Date | string | undefined): string => {
  if (!date) return "-";
  const d = typeof date === "string" ? new Date(date) : date;
  if (isNaN(d.getTime())) return "-";
  return d.toLocaleDateString("vi-VN");
};

const STATUS_LABELS: Record<AssetStatus, string> = {
  Operating: "Đang hoạt động",
  Replaced: "Đã thay thế",
  Returned: "Đã trả lại",
  Retired: "Ngưng sử dụng",
};

const STATUS_COLORS: Record<AssetStatus, { color: string; bg: string }> = {
  Operating: { color: "#107c41", bg: "#dff6dd" },
  Replaced: { color: "#0078d4", bg: "#deecf9" },
  Returned: { color: "#797775", bg: "#f3f2f1" },
  Retired: { color: "#a80000", bg: "#fde7e9" },
};

const normalizeSearchText = (str?: string): string => {
  if (!str) return "";
  return str
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "d")
    .trim();
};

const matchesSearch = (text?: string, term?: string): boolean => {
  if (!term || !term.trim()) return true;
  if (!text) return false;
  return normalizeSearchText(text).includes(normalizeSearchText(term));
};

const useResponsiveLayout = () => {
  const isMobile = useIsMobile(768);
  const isTabletOrMobile = useIsMobile(1024);
  const isTablet = isTabletOrMobile && !isMobile;
  const isDesktop = !isTabletOrMobile;
  return { isMobile, isTablet, isDesktop };
};

interface IAssetNavigationProps {
  readonly contextFilter: IMdmListContextFilter;
  readonly hasContext: boolean;
  readonly onClearContext: () => void;
  readonly canViewProjects: boolean;
  readonly canCreateDevices: boolean;
  readonly guidedIntent?: import("../navigation/mdmGuidedCreation").MdmGuidedCreationIntent;
  clearGuidedIntent(): void;
}

const ReadOnlyAssets: React.FC<{
  assets: readonly IAsset[];
  rmaCases?: readonly IAssetRmaCase[];
  rmaEventsByCaseId?: Readonly<Record<number, readonly IAssetRmaEvent[]>>;
  onTransitionRma?(rmaCaseId: number, status: AssetRmaStatus, replacementSerialNumber?: string): Promise<void> | void;
} & IAssetNavigationProps> = ({
  assets,
  rmaCases = [],
  rmaEventsByCaseId = {},
  onTransitionRma,
  contextFilter,
  hasContext,
  onClearContext,
  canViewProjects,
  canCreateDevices: _canCreateDevices,
  guidedIntent: _guidedIntent,
  clearGuidedIntent: _clearGuidedIntent,
}) => {
  const { isMobile, isTablet } = useResponsiveLayout();
  const [searchTerm, setSearchTerm] = React.useState("");
  const [selectedStatus, setSelectedStatus] = React.useState("all");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");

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

  const totalCount = assets.length;
  const operatingCount = assets.filter((a) => a.status === "Operating").length;
  const replacedCount = assets.filter((a) => a.status === "Replaced" || a.status === "Returned").length;
  const retiredCount = assets.filter((a) => a.status === "Retired").length;

  const contextAssets = React.useMemo(
    () =>
      assets.filter(
        (asset) =>
          !contextFilter.invalid &&
          (!contextFilter.projectId ||
            asset.supportProjectId === contextFilter.projectId),
      ),
    [assets, contextFilter.invalid, contextFilter.projectId],
  );

  const filteredAssets = React.useMemo(() => {
    return contextAssets.filter((asset) => {
      const term = searchTerm.trim();
      const matchSearch =
        !term ||
        matchesSearch(asset.assetCode, term) ||
        matchesSearch(asset.assetName, term) ||
        matchesSearch(asset.serialNumber, term) ||
        matchesSearch(asset.partNumber, term) ||
        matchesSearch(asset.installationLocation, term) ||
        matchesSearch(asset.vendorName, term) ||
        matchesSearch(asset.assetType, term) ||
        matchesSearch(asset.techGroup, term) ||
        matchesSearch(String(asset.supportProjectId), term);

      const matchStatus = selectedStatus === "all" ? true : asset.status === selectedStatus;

      const filterStart = parseDateFilter(startDate);
      const filterEnd = parseDateFilter(endDate);

      const assetStart = asset.warrantyStartAt ? new Date(asset.warrantyStartAt) : null;
      const assetEnd = asset.warrantyEndAt ? new Date(asset.warrantyEndAt) : null;

      const matchStartDate = !filterStart || (assetEnd ? assetEnd >= filterStart : true);
      const matchEndDate = !filterEnd || (assetStart ? assetStart <= new Date(filterEnd.getFullYear(), filterEnd.getMonth(), filterEnd.getDate(), 23, 59, 59) : true);

      return matchSearch && matchStatus && matchStartDate && matchEndDate;
    });
  }, [contextAssets, searchTerm, selectedStatus, startDate, endDate]);

  const pagination = usePagination<IAsset>(filteredAssets, 10, [
    contextFilter.projectId,
    contextFilter.invalid,
  ]);
  const contextProjectCode = contextFilter.projectId
    ? contextAssets[0]?.projectCode
    : undefined;
  const contextMessage = `Đang xem Thiết bị của Dự án ${
    contextProjectCode ||
    (contextFilter.projectId ? `#${contextFilter.projectId}` : "")
  }`;

  // Exact column titles & 12 fields mapping matching TSS_Devices
  const columns: Column<IAsset>[] = [
    {
      id: "assetCode",
      title: "Mã Thiết bị",
      width: "130px",
      sortAccessor: (item) => item.assetCode,
      render: (item) => (
        <span style={{ fontWeight: 600, color: "#323130" }}>
          {item.assetCode}
        </span>
      ),
    },
    {
      id: "assetName",
      title: "Tên Thiết bị",
      width: "180px",
      sortAccessor: (item) => item.assetName || item.assetCode,
      render: (item) => item.assetName || item.assetCode,
    },
    {
      id: "supportProjectId",
      title: "Mã hợp đồng",
      width: "160px",
      sortAccessor: (item) => item.projectCode || String(item.supportProjectId || ""),
      render: (item) => {
        const projectLabel = item.projectCode || (item.supportProjectId ? `Dự án #${item.supportProjectId}` : "-");
        return item.supportProjectId ? (
          <MdmRecordLink
            to={
              canViewProjects
                ? buildProjectPath(item.supportProjectId)
                : undefined
            }
            ariaLabel={`Xem Dự án của Thiết bị ${item.assetCode}`}
          >
            {projectLabel}
          </MdmRecordLink>
        ) : <span style={{ color: "#a19f9d" }}>-</span>;
      },
    },
    {
      id: "projectName",
      title: "Tên hợp đồng",
      width: "180px",
      sortAccessor: (item) => item.projectName || "",
      render: (item) => item.projectName || "-",
    },
    {
      id: "assetType",
      title: "Loại",
      width: "120px",
      sortAccessor: (item) => item.assetType || "",
      render: (item) => item.assetType || "-",
    },
    {
      id: "techGroup",
      title: "Nhóm công nghệ",
      width: "150px",
      sortAccessor: (item) => item.techGroup || "",
      render: (item) => item.techGroup || "-",
    },
    {
      id: "vendorName",
      title: "Hãng",
      width: "120px",
      sortAccessor: (item) => item.vendorName || "",
      render: (item) => item.vendorName || "-",
    },
    {
      id: "partNumber",
      title: "Part Number",
      width: "140px",
      sortAccessor: (item) => item.partNumber || "",
      render: (item) => item.partNumber || "-",
    },
    {
      id: "serialNumber",
      title: "Serial Number",
      width: "150px",
      sortAccessor: (item) => item.serialNumber,
      render: (item) => (
        <span style={{ fontWeight: 600, color: "#0078d4" }}>
          {item.serialNumber}
        </span>
      ),
    },
    {
      id: "installationLocation",
      title: "Vị trí thiết bị",
      width: "150px",
      sortAccessor: (item) => item.installationLocation || "",
      render: (item) => item.installationLocation || "-",
    },
    {
      id: "warrantyPeriod",
      title: "Thời hạn hỗ trợ",
      width: "180px",
      sortAccessor: (item) => item.warrantyEndAt,
      render: (item) => (
        <div style={{ fontSize: "13px" }}>
          <div>{formatDateDisplay(item.warrantyStartAt)}</div>
          <div style={{ fontSize: "12px", color: "#605e5c" }}>đến {formatDateDisplay(item.warrantyEndAt)}</div>
        </div>
      ),
    },
    {
      id: "status",
      title: "Trạng thái",
      width: "130px",
      sortAccessor: (item) => item.status,
      render: (item) => {
        const style = STATUS_COLORS[item.status] || { color: "#323130", bg: "#f3f2f1" };
        return (
          <span
            style={{
              display: "inline-block",
              padding: "4px 10px",
              borderRadius: "12px",
              fontSize: "12px",
              fontWeight: 600,
              color: style.color,
              backgroundColor: style.bg,
              whiteSpace: "nowrap",
            }}
          >
            {STATUS_LABELS[item.status] || item.status}
          </span>
        );
      },
    },
  ];

  const statusOptions = [
    { value: "all", label: "Tất cả" },
    ...ASSET_STATUSES.map((s) => ({ value: s, label: STATUS_LABELS[s] })),
  ];

  return (
    <>
      {/* Summary Cards Grid */}
      <div
        style={{
          display: "grid",
          gridTemplateColumns: isMobile ? "1fr" : isTablet ? "repeat(2, 1fr)" : "repeat(4, 1fr)",
          gap: isMobile ? "12px" : "16px",
          marginBottom: "0px",
          width: "100%",
          maxWidth: "100%",
          boxSizing: "border-box",
        }}
      >
        <div style={{ background: "#ffffff", padding: isMobile ? "12px 16px" : "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px" }}>TỔNG SỐ THIẾT BỊ</div>
          <div style={{ fontSize: isMobile ? "22px" : "26px", fontWeight: 700, color: "#0078d4", marginTop: "4px" }}>{totalCount}</div>
        </div>
        <div style={{ background: "#ffffff", padding: isMobile ? "12px 16px" : "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px" }}>ĐANG HOẠT ĐỘNG</div>
          <div style={{ fontSize: isMobile ? "22px" : "26px", fontWeight: 700, color: "#107c41", marginTop: "4px" }}>{operatingCount}</div>
        </div>
        <div style={{ background: "#ffffff", padding: isMobile ? "12px 16px" : "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px" }}>ĐÃ THAY THẾ / RMA</div>
          <div style={{ fontSize: isMobile ? "22px" : "26px", fontWeight: 700, color: "#0078d4", marginTop: "4px" }}>{replacedCount}</div>
        </div>
        <div style={{ background: "#ffffff", padding: isMobile ? "12px 16px" : "16px 20px", borderRadius: "8px", border: "1px solid #e1dfdd", boxShadow: "0 1.6px 3.6px 0 rgba(0,0,0,0.05)" }}>
          <div style={{ fontSize: "12px", color: "#605e5c", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.5px" }}>NGƯNG SỬ DỤNG</div>
          <div style={{ fontSize: isMobile ? "22px" : "26px", fontWeight: 700, color: "#a80000", marginTop: "4px" }}>{retiredCount}</div>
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
        {hasContext && (
          <MdmContextFilter
            message={contextMessage}
            invalid={contextFilter.invalid}
            hasMatches={contextAssets.length > 0}
            onClear={onClearContext}
          />
        )}
        <div
          style={{
            display: "flex",
            flexDirection: isMobile ? "column" : "row",
            flexWrap: "wrap",
            gap: "12px",
            marginBottom: "16px",
            alignItems: isMobile ? "stretch" : "flex-end",
            width: "100%",
            maxWidth: "100%",
            boxSizing: "border-box",
          }}
        >
          <div className={formControlStyles.fieldGroup} style={{ flex: isMobile ? "1 1 100%" : "1 1 280px", minWidth: isMobile ? "100%" : "260px" }}>
            <label className={formControlStyles.fieldLabel}>Tìm kiếm</label>
            <SearchBox
              value={searchTerm}
              onChange={setSearchTerm}
              placeholder="Mã thiết bị, tên thiết bị, Serial Number (S/N) và Part Number (P/N)"
            />
          </div>
          <div style={{ flex: isMobile ? "1 1 100%" : "0 1 180px", minWidth: isMobile ? "100%" : "160px" }}>
            <DropdownField
              label="Trạng thái"
              value={selectedStatus}
              options={statusOptions}
              onChange={setSelectedStatus}
            />
          </div>
          <div style={{ flex: isMobile ? "1 1 100%" : "0 1 160px", minWidth: isMobile ? "100%" : "140px" }}>
            <DateField
              label="Từ ngày"
              value={startDate}
              onChange={setStartDate}
            />
          </div>
          <div style={{ flex: isMobile ? "1 1 100%" : "0 1 160px", minWidth: isMobile ? "100%" : "140px" }}>
            <DateField
              label="Đến ngày"
              value={endDate}
              onChange={setEndDate}
            />
          </div>
        </div>

        {/* Active Filter Tags Bar */}
        {(!!searchTerm.trim() || selectedStatus !== "all" || !!startDate || !!endDate) && (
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

            {selectedStatus !== "all" && (
              <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", borderRadius: "16px", border: "1px solid #c7e0f4", backgroundColor: "#eff6fc", color: "#0078d4", fontSize: "12px", fontWeight: 500 }}>
                Trạng thái: <strong>{STATUS_LABELS[selectedStatus as AssetStatus] || selectedStatus}</strong>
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
              onClick={() => {
                setSearchTerm("");
                setSelectedStatus("all");
                setStartDate("");
                setEndDate("");
              }}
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
          items={pagination.paginatedItems}
          columns={columns}
          scrollMode="page"
          emptyTitle={
            hasContext && contextAssets.length === 0
              ? "Không tìm thấy thiết bị theo liên kết"
              : "Không tìm thấy thiết bị nào"
          }
          emptyDescription={
            hasContext && contextAssets.length === 0
              ? "Không có Thiết bị phù hợp trong phạm vi dữ liệu của bạn."
              : "Chưa có thiết bị nào trong phạm vi hoặc từ khóa tìm kiếm của bạn."
          }
        />
        <PaginationControls
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          pageSize={pagination.pageSize}
          totalItems={filteredAssets.length}
          onPageChange={pagination.setCurrentPage}
          onPageSizeChange={pagination.setPageSize}
          unit="thiết bị"
        />
      </div>

      {/* Modern RMA Case Panel History */}
      {rmaCases.length > 0 && (
        <div style={{ marginTop: "0px", background: "#ffffff", padding: "20px", borderRadius: "8px", border: "1px solid #e1dfdd", width: "100%", maxWidth: "100%", boxSizing: "border-box" }}>
          <h3 style={{ marginTop: 0, marginBottom: "16px", fontSize: "16px", fontWeight: 600 }}>
            Hồ sơ Bảo hành & Thay thế RMA ({rmaCases.length})
          </h3>
          {rmaCases.map((rmaCase) => (
            <RmaCasePanel
              key={rmaCase.id}
              rmaCase={rmaCase}
              events={rmaEventsByCaseId[rmaCase.id] || []}
              onTransition={onTransitionRma}
            />
          ))}
        </div>
      )}
    </>
  );
};

export const AssetsPage: React.FC<IAssetsPageProps> = ({
  assets = [],
  rmaCases = [],
  rmaEventsByCaseId = {},
  onTransitionRma,
  catalog,
  access,
}) => {
  const query = useMdmContextQuery();
  const { pendingIntent, clearPendingIntent } = useMdmGuidedCreationIntent();
  const { canViewProjects, canCreateDevices } = useMdmDestinationAccessVM();
  React.useEffect(() => {
    if (!catalog && pendingIntent) clearPendingIntent();
  }, [catalog, clearPendingIntent, pendingIntent]);
  const navigationProps: IAssetNavigationProps = {
    contextFilter: {
      projectId: query.projectId,
      invalid: query.invalidProjectId,
    },
    hasContext: Boolean(query.projectId) || query.invalidProjectId,
    onClearContext: () => query.clear("projectId"),
    canViewProjects,
    canCreateDevices,
    guidedIntent: pendingIntent,
    clearGuidedIntent: clearPendingIntent,
  };

  return (
    <PageLayout title="Thiết bị & Tài sản" description="Danh mục thiết bị và tài sản">
      {catalog ? (
        <AssetCatalogManager
          catalog={catalog}
          access={access}
          {...navigationProps}
        />
      ) : (
        <ReadOnlyAssets
          assets={assets}
          rmaCases={rmaCases}
          rmaEventsByCaseId={rmaEventsByCaseId}
          onTransitionRma={onTransitionRma}
          {...navigationProps}
        />
      )}
    </PageLayout>
  );
};

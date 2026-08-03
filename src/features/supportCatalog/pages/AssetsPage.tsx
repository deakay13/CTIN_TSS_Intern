import * as React from "react";

import { useIsMobile } from "@core/hooks";
import { PageLayout } from "@core/ui/page/PageLayout";
import DataTable, { Column } from "@core/ui/table/DataTable";
import SearchBox from "@core/ui/SearchBox/SearchBox";
import DropdownField from "@core/ui/fields/DropdownField";

import { ASSET_STATUSES, type AssetStatus, type IAsset } from "../models/IAsset";
import type { IAssetRmaCase, IAssetRmaEvent, AssetRmaStatus } from "../../assets";
import { RmaCasePanel } from "../../assets";
import type { ISupportCatalogManagement } from "../models/ISupportCatalogManagement";
import { AssetCatalogManager } from "../components/AssetCatalogManager";

export interface IAssetsPageProps {
  assets?: readonly IAsset[];
  rmaCases?: readonly IAssetRmaCase[];
  rmaEventsByCaseId?: Readonly<Record<number, readonly IAssetRmaEvent[]>>;
  onTransitionRma?(rmaCaseId: number, status: AssetRmaStatus, replacementSerialNumber?: string): Promise<void> | void;
  catalog?: ISupportCatalogManagement;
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

const useResponsiveLayout = () => {
  const isMobile = useIsMobile(768);
  const isTabletOrMobile = useIsMobile(1024);
  const isTablet = isTabletOrMobile && !isMobile;
  const isDesktop = !isTabletOrMobile;
  return { isMobile, isTablet, isDesktop };
};

const ReadOnlyAssets: React.FC<{
  assets: readonly IAsset[];
  rmaCases?: readonly IAssetRmaCase[];
  rmaEventsByCaseId?: Readonly<Record<number, readonly IAssetRmaEvent[]>>;
  onTransitionRma?(rmaCaseId: number, status: AssetRmaStatus, replacementSerialNumber?: string): Promise<void> | void;
}> = ({ assets, rmaCases = [], rmaEventsByCaseId = {}, onTransitionRma }) => {
  const { isMobile, isTablet } = useResponsiveLayout();
  const [searchTerm, setSearchTerm] = React.useState("");
  const [selectedStatus, setSelectedStatus] = React.useState("all");

  const totalCount = assets.length;
  const operatingCount = assets.filter((a) => a.status === "Operating").length;
  const replacedCount = assets.filter((a) => a.status === "Replaced" || a.status === "Returned").length;
  const retiredCount = assets.filter((a) => a.status === "Retired").length;

  const filteredAssets = React.useMemo(() => {
    return assets.filter((asset) => {
      const term = searchTerm.trim().toLowerCase();
      const matchSearch =
        !term ||
        asset.assetCode.toLowerCase().includes(term) ||
        (asset.assetName && asset.assetName.toLowerCase().includes(term)) ||
        asset.serialNumber.toLowerCase().includes(term) ||
        (asset.partNumber && asset.partNumber.toLowerCase().includes(term));

      const matchStatus = selectedStatus === "all" ? true : asset.status === selectedStatus;
      return matchSearch && matchStatus;
    });
  }, [assets, searchTerm, selectedStatus]);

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
    { value: "all", label: "Tất cả trạng thái" },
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
          <div style={{ flex: isMobile ? "1 1 100%" : "1 1 240px", minWidth: isMobile ? "100%" : "220px" }}>
            <SearchBox
              value={searchTerm}
              onChange={setSearchTerm}
              placeholder="Tra cứu Serial Number (S/N), P/N..."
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
        </div>

        <DataTable
          items={filteredAssets}
          columns={columns}
          emptyTitle="Không tìm thấy thiết bị nào"
          emptyDescription="Chưa có thiết bị nào trong phạm vi hoặc từ khóa tìm kiếm của bạn."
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
}) => (
  <PageLayout title="Quản lý Thiết bị & Tài sản" description="Danh mục master data thiết bị, serial number và lịch sử bảo hành thay thế.">
    {catalog ? (
      <AssetCatalogManager catalog={catalog} />
    ) : (
      <ReadOnlyAssets assets={assets} rmaCases={rmaCases} rmaEventsByCaseId={rmaEventsByCaseId} onTransitionRma={onTransitionRma} />
    )}
  </PageLayout>
);

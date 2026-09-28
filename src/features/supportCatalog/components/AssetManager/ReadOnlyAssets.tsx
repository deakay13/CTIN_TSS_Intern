import * as React from "react";
import { useIsMobile } from "@core/hooks";
import DataTable, { Column } from "@core/ui/table/DataTable";
import { PaginationControls, usePagination } from "@core/ui/pagination";
import { ASSET_STATUSES, type AssetStatus, type IAsset } from "../../models/IAsset";
import { CatalogMobileCardList } from "../CatalogMobileCardList";
import { AssetFilterBar } from "./AssetFilterBar";
import { AssetMetricCards } from "./AssetMetricCards";
import { MdmRecordLink } from "../../ui/MdmRecordLink";
import { buildProjectPath, type IMdmListContextFilter } from "../../navigation/mdmNavigation";
import type { MdmGuidedCreationIntent } from "../../navigation/mdmGuidedCreation";
import { getVendorSupportStatusPresentation, getVendorSupportStatus } from "../../helpers/VendorSupportStatus";
import type { VendorSupportStatus } from "../../helpers/VendorSupportStatus";
import { formatRegionDisplay } from "@features/supportCore";
import type { ISupportProject } from "../../models/ISupportProject";

const renderTwoLines = (text?: string) => {
  if (!text) return "—";
  return (
    <div
      style={{
        display: "-webkit-box",
        WebkitLineClamp: 2,
        WebkitBoxOrient: "vertical",
        overflow: "hidden",
        textOverflow: "ellipsis",
        wordBreak: "break-word",
      }}
      title={text}
    >
      {text}
    </div>
  );
};

const formatDateDisplay = (date: Date | string | undefined): string => {
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (isNaN(d.getTime())) return "—";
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

const VendorSupportStatusBadge: React.FC<{ status: VendorSupportStatus }> = ({ status }) => {
  const presentation = getVendorSupportStatusPresentation(status);

  return (
    <span
      role="status"
      aria-label={presentation.label}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "5px",
        padding: "3px 8px",
        borderRadius: "999px",
        border: `1px solid ${presentation.borderColor}`,
        fontSize: "12px",
        fontWeight: 600,
        color: presentation.color,
        backgroundColor: presentation.backgroundColor,
        lineHeight: 1.25,
        whiteSpace: "nowrap",
      }}
    >
      <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: "50%", backgroundColor: presentation.color }} />
      {presentation.label}
    </span>
  );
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

export interface IAssetNavigationProps {
  readonly contextFilter: IMdmListContextFilter;
  readonly hasContext: boolean;
  readonly onClearContext: () => void;
  readonly canViewProjects: boolean;
  readonly canCreateDevices: boolean;
  readonly canCreateProjects: boolean;
  readonly guidedIntent?: MdmGuidedCreationIntent;
  clearGuidedIntent(): void;
}

export const ReadOnlyAssets: React.FC<{
  assets: readonly IAsset[];
} & IAssetNavigationProps> = ({
  assets,
  contextFilter,
  hasContext,
  onClearContext,
  canViewProjects,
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
  
  const vendorSupportExpiredCount = assets.filter((a) => a.warrantyEndAt && getVendorSupportStatus(new Date(a.warrantyEndAt)) === "EXPIRED").length;
  const vendorSupportNotPurchasedCount = assets.filter((a) => !a.warrantyEndAt || getVendorSupportStatus(new Date(a.warrantyEndAt)) === "SERVICE NOT PURCHASED").length;
  const vendorSupportActiveCount = assets.filter((a) => a.warrantyEndAt && getVendorSupportStatus(new Date(a.warrantyEndAt)) === "ACTIVE").length;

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
  const contextMessage = `Dự án ${
    contextProjectCode ||
    (contextFilter.projectId ? `#${contextFilter.projectId}` : "")
  }`;

  const columns: Column<IAsset>[] = [
    {
      id: "assetCode",
      title: "Mã Thiết bị",
      width: "130px",
      sortAccessor: (item) => item.assetCode,
      render: (item) => (
        <MdmRecordLink
          to={
            canViewProjects && item.supportProjectId
              ? buildProjectPath(item.supportProjectId)
              : undefined
          }
          ariaLabel={`Xem Dự án của Thiết bị ${item.assetCode || "—"}`}
        >
          {item.assetCode || "—"}
        </MdmRecordLink>
      ),
    },
    {
      id: "assetName",
      title: "Tên Thiết bị",
      width: "350px",
      sortAccessor: (item) => item.assetName || item.assetCode,
      render: (item) => renderTwoLines(item.assetName || item.assetCode),
    },
    {
      id: "supportProjectId",
      title: "Mã hợp đồng",
      width: "160px",
      sortAccessor: (item) => item.projectCode || String(item.supportProjectId || ""),
      render: (item) => {
        const projectLabel = item.projectCode || (item.supportProjectId ? `Dự án #${item.supportProjectId}` : "—");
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
        ) : <span style={{ color: "#a19f9d" }}>—</span>;
      },
    },
    {
      id: "projectName",
      title: "Tên hợp đồng",
      width: "350px",
      sortAccessor: (item) => item.projectName || "",
      render: (item) => renderTwoLines(item.projectName),
    },

    {
      id: "vendorName",
      title: "Hãng",
      width: "120px",
      sortAccessor: (item) => item.vendorName || "",
      render: (item) => item.vendorName || "—",
    },
    {
      id: "partNumber",
      title: "Part Number",
      width: "140px",
      sortAccessor: (item) => item.partNumber || "",
      render: (item) => item.partNumber || "—",
    },
    {
      id: "serialNumber",
      title: "Serial Number",
      width: "150px",
      sortAccessor: (item) => item.serialNumber,
      render: (item) => item.serialNumber || "—",
    },
    {
      id: "warrantyStart",
      title: "Bắt đầu hỗ trợ",
      width: "140px",
      sortAccessor: (item) => item.warrantyStartAt,
      render: (item) => formatDateDisplay(item.warrantyStartAt),
    },
    {
      id: "warrantyEnd",
      title: "Kết thúc hỗ trợ",
      width: "140px",
      sortAccessor: (item) => item.warrantyEndAt,
      render: (item) => formatDateDisplay(item.warrantyEndAt),
    },
    {
      id: "vendorSupportStatus",
      title: "Cảnh báo Hãng",
      width: "150px",
      sortAccessor: (item) => item.vendorSupportStatus || "",
      render: (item) => {
        return <div style={{ textAlign: "center" }}><VendorSupportStatusBadge status={item.vendorSupportStatus || "SERVICE NOT PURCHASED"} /></div>;
      },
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
      <p>Ngày và cảnh báo hỗ trợ tại danh mục này là dữ liệu thiết bị cũ. Xem chi tiết Dự án để biết các khoảng hỗ trợ theo PO hoặc lịch sử không có PO.</p>
      <AssetMetricCards 
        summaryLoading={false} 
        totalCount={totalCount} 
        operatingCount={operatingCount} 
        replacedCount={replacedCount} 
        retiredCount={retiredCount}
        vendorSupportExpiredCount={vendorSupportExpiredCount}
        vendorSupportNotPurchasedCount={vendorSupportNotPurchasedCount}
        vendorSupportActiveCount={vendorSupportActiveCount}
      />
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
        <AssetFilterBar
          isMobile={isMobile}
          contextFilter={
            hasContext
              ? { message: contextMessage, invalid: contextFilter.invalid, hasMatches: contextAssets.length > 0, onClear: onClearContext }
              : undefined
          }
          searchTerm={searchTerm}
          setSearchTerm={setSearchTerm}
          selectedVendor=""
          setSelectedVendor={() => {}}
          vendorOptions={[]}
          selectedStatus={selectedStatus}
          setSelectedStatus={setSelectedStatus}
          statusOptions={statusOptions}
          startDate={startDate}
          setStartDate={setStartDate}
          endDate={endDate}
          setEndDate={setEndDate}
          STATUS_LABELS={STATUS_LABELS}
          onClearAll={() => { setSearchTerm(""); setSelectedStatus("all"); setStartDate(""); setEndDate(""); }}
        />

        {isMobile || isTablet ? (
          <CatalogMobileCardList
            cards={pagination.paginatedItems.map((item) => {
              const hasDifferentName = Boolean(item.assetName && item.assetName.trim() !== (item.assetCode || "").trim());
              const statusToneColor = item.status === "Operating" ? "#107c41" : item.status === "Replaced" ? "#0078d4" : "#a80000";
              const statusBgColor = item.status === "Operating" ? "#dff6dd" : item.status === "Replaced" ? "#eff6fc" : "#fde7e9";
              const statusBorderColor = item.status === "Operating" ? "#b7dfb5" : item.status === "Replaced" ? "#b9d8ef" : "#efb6bb";

              return {
                key: String(item.id),
                title: (
                  <MdmRecordLink
                    to={
                      canViewProjects && item.supportProjectId
                        ? buildProjectPath(item.supportProjectId)
                        : undefined
                    }
                    ariaLabel={`Xem Dự án của Thiết bị ${item.assetCode || "—"}`}
                  >
                    {item.assetCode || "—"}
                  </MdmRecordLink>
                ),
                subtitle: hasDifferentName ? item.assetName : (item.serialNumber && item.serialNumber !== item.assetCode ? item.serialNumber : undefined),
                status: (
                  <span style={{
                    display: "inline-flex",
                    alignItems: "center",
                    padding: "3px 8px",
                    borderRadius: "999px",
                    fontSize: "12px",
                    fontWeight: 600,
                    color: statusToneColor,
                    backgroundColor: statusBgColor,
                    border: `1px solid ${statusBorderColor}`,
                    whiteSpace: "nowrap",
                    lineHeight: 1.25,
                    gap: "5px"
                  }}>
                    <span style={{ width: 6, height: 6, borderRadius: "50%", backgroundColor: statusToneColor }} />
                    {STATUS_LABELS[item.status] || item.status || "—"}
                  </span>
                ),
                fields: [
                  { label: "Mã hợp đồng", value: item.projectCode || (item.supportProjectId ? `Dự án #${item.supportProjectId}` : "—") },
                  { label: "Hãng", value: item.vendorName || "—" },
                  { label: "Part Number", value: item.partNumber || "—" },
                  { label: "Serial Number", value: item.serialNumber || "—" },
                  { label: "Bắt đầu hỗ trợ", value: formatDateDisplay(item.warrantyStartAt) },
                  { label: "Kết thúc hỗ trợ", value: formatDateDisplay(item.warrantyEndAt) },
                  { label: "Cảnh báo Hãng", value: <VendorSupportStatusBadge status={item.vendorSupportStatus || "SERVICE NOT PURCHASED"} /> },
                ],
              };
            })}
            emptyTitle={hasContext && contextAssets.length === 0 ? "Không tìm thấy thiết bị theo liên kết" : "Không tìm thấy thiết bị nào"}
            emptyDescription={hasContext && contextAssets.length === 0 ? "Không có thiết bị phù hợp trong phạm vi dữ liệu của bạn." : "Chưa có thiết bị nào trong phạm vi hoặc từ khóa tìm kiếm của bạn."}
          />
        ) : <DataTable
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
        />}
        <PaginationControls
          currentPage={pagination.currentPage}
          totalPages={pagination.totalPages}
          pageSize={pagination.pageSize}
          totalItems={filteredAssets.length}
          onPageChange={pagination.setCurrentPage}
          onPageSizeChange={pagination.setPageSize}
        />
      </div>
    </>
  );
};

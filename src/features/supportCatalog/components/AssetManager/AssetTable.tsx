import * as React from "react";
import DataTable, { Column } from "@core/ui/table/DataTable";
import CatalogOverflowActions from "../CatalogOverflowActions";
import { type IAsset, type AssetStatus } from "../../models/IAsset";
import { MdmRecordLink } from "../../ui/MdmRecordLink";

const STATUS_LABELS: Record<string, string> = {
  Operating: "Đang hoạt động",
  Replaced: "Đã thay thế",
  Returned: "Đã trả lại",
  Retired: "Ngưng sử dụng",
};

const STATUS_COLORS: Record<string, { color: string; bg: string }> = {
  Operating: { color: "#107c41", bg: "#dff6dd" },
  Replaced: { color: "#0078d4", bg: "#deecf9" },
  Returned: { color: "#797775", bg: "#f3f2f1" },
  Retired: { color: "#a80000", bg: "#fde7e9" },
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

export interface IAssetTableProps {
  assets: readonly IAsset[];
  projectMap: Map<string | number, string>;
  projectNameMap: Map<string | number, string>;
  dynamicVendorOptions: any[];
  hasManageRole: boolean;
  canReplaceSerial: boolean;
  onEdit: (asset: IAsset) => void;
  onRma: (asset: IAsset) => void;
  getProjectHref?: (asset: IAsset) => string | undefined;
  emptyTitle?: string;
  emptyDescription?: string;
}

export const AssetTable: React.FC<IAssetTableProps> = ({
  assets,
  projectMap,
  projectNameMap,
  dynamicVendorOptions,
  hasManageRole,
  canReplaceSerial,
  onEdit,
  onRma,
  getProjectHref,
  emptyTitle,
  emptyDescription,
}) => {
  const columns: Column<IAsset>[] = [
    {
      id: "assetCode",
      title: "Mã Thiết bị",
      width: "130px",
      sortAccessor: (item) => item.assetCode,
      render: (item) => <span style={{ fontWeight: 600, color: "#0078d4" }}>{item.assetCode}</span>,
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
      sortAccessor: (item) => item.projectCode || projectMap.get(item.supportProjectId) || "",
      render: (item) => {
        const code = item.projectCode || projectMap.get(item.supportProjectId) || (item.supportProjectId ? `Mã hợp đồng #${item.supportProjectId}` : undefined);
        return code ? (
          <MdmRecordLink
            to={getProjectHref?.(item)}
            ariaLabel={`Xem Dự án của Thiết bị ${item.assetCode}`}
          >
            {code}
          </MdmRecordLink>
        ) : <span style={{ color: "#a19f9d" }}>-</span>;
      },
    },
    {
      id: "projectName",
      title: "Tên hợp đồng",
      width: "180px",
      sortAccessor: (item) => item.projectName || projectNameMap.get(item.supportProjectId) || "",
      render: (item) => {
        const name = item.projectName || projectNameMap.get(item.supportProjectId);
        return name ? <span>{name}</span> : <span style={{ color: "#a19f9d" }}>-</span>;
      },
    },
    {
      id: "assetType", title: "Loại", width: "120px", sortAccessor: (item) => item.assetType || "", render: (item) => item.assetType || "-",
    },
    {
      id: "techGroup", title: "Nhóm công nghệ", width: "150px", sortAccessor: (item) => item.techGroup || "", render: (item) => item.techGroup || "-",
    },
    {
      id: "vendorName",
      title: "Hãng",
      width: "120px",
      sortAccessor: (item) => item.vendorName || "",
      render: (item) => {
        let vName = item.vendorName || "";
        if (vName.includes("[object Object]")) vName = "";
        if (item.vendorId && dynamicVendorOptions.length > 0) {
          const found = dynamicVendorOptions.find((o: any) => o.id === item.vendorId);
          if (found) vName = found.vendorName || found.value;
        }
        return vName || "-";
      },
    },
    {
      id: "partNumber", title: "Part Number", width: "140px", sortAccessor: (item) => item.partNumber || "", render: (item) => item.partNumber || "-",
    },
    {
      id: "serialNumber",
      title: "Serial Number",
      width: "150px",
      sortAccessor: (item) => item.serialNumber,
      render: (item) => <span style={{ fontWeight: 600, color: "#0078d4" }}>{item.serialNumber}</span>,
    },
    {
      id: "installationLocation", title: "Vị trí", width: "150px", sortAccessor: (item) => item.installationLocation || "", render: (item) => item.installationLocation || "-",
    },
    {
      id: "warrantyPeriod",
      title: "Thời hạn hỗ trợ",
      width: "180px",
      sortAccessor: (item) => item.warrantyEndAt,
      render: (item) => (
        <div style={{ fontSize: "13px", lineHeight: "1.5" }}>
          <div>Từ {formatDateDisplay(item.warrantyStartAt)}</div>
          <div style={{ color: "#605e5c" }}>đến {formatDateDisplay(item.warrantyEndAt)}</div>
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
          <span style={{ display: "inline-block", padding: "4px 10px", borderRadius: "12px", fontSize: "12px", fontWeight: 600, color: style.color, backgroundColor: style.bg, whiteSpace: "nowrap" }}>
            {STATUS_LABELS[item.status] || item.status}
          </span>
        );
      },
    },
    ...(hasManageRole || canReplaceSerial ? [{
      id: "actions",
      title: "Thao tác",
      width: "100px",
      align: "center",
      sticky: "right",
      render: (item: IAsset) => (
        <div style={{ display: "flex", justifyContent: "center" }}>
          <CatalogOverflowActions
            actions={[
              ...(hasManageRole ? [{ key: "edit", text: "Chỉnh sửa", iconName: "Edit", onClick: () => onEdit(item) }] : []),
              ...(canReplaceSerial ? [{ key: "rma", text: "Đổi SN", iconName: "Sync", onClick: () => onRma(item) }] : []),
            ]}
            ariaLabel="Thao tác"
          />
        </div>
      ),
    } as Column<IAsset>] : []),
  ];

  return <DataTable
        items={assets as any[]}
        columns={columns}
        scrollMode="page"
        emptyTitle={emptyTitle || "Không tìm thấy thiết bị nào"}
        emptyDescription={
          emptyDescription ||
          "Thử thay đổi từ khóa tìm kiếm hoặc các điều kiện bộ lọc khác."
        }
      />;
};

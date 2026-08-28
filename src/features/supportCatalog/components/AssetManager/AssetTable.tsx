import * as React from "react";
import DataTable, { Column } from "@core/ui/table/DataTable";
import CatalogOverflowActions, { type ICatalogOverflowAction } from "../CatalogOverflowActions";
import { type IAsset, type AssetStatus } from "../../models/IAsset";
import { MdmRecordLink } from "../../ui/MdmRecordLink";
import tableStyles from "../../styles/MdmTable.module.scss";
import { CatalogMobileCardList } from "../CatalogMobileCardList";
import { getVendorSupportStatusPresentation } from "../../helpers/VendorSupportStatus";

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
  if (!date) return "—";
  const d = typeof date === "string" ? new Date(date) : date;
  if (isNaN(d.getTime())) return "—";
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
};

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

export interface IAssetTableProps {
  assets: readonly IAsset[];
  projectMap: Map<string | number, string>;
  projectNameMap: Map<string | number, string>;
  dynamicVendorOptions: any[];
  hasManageRole: boolean;
  canReplaceSerial: boolean;
  canCreateProjects?: boolean;
  onEdit: (asset: IAsset) => void;
  onRma: (asset: IAsset) => void;
  onRmaHistory: (asset: IAsset) => void;
  onCreateProject?: (asset: IAsset) => void;
  getProjectHref?: (asset: IAsset) => string | undefined;
  emptyTitle?: string;
  emptyDescription?: string;
  loading?: boolean;
  isMobile?: boolean;
}

export const AssetTable: React.FC<IAssetTableProps> = ({
  assets,
  projectMap,
  projectNameMap,
  dynamicVendorOptions,
  hasManageRole,
  canReplaceSerial,
  canCreateProjects = false,
  onEdit,
  onRma,
  onRmaHistory,
  onCreateProject,
  getProjectHref,
  emptyTitle,
  emptyDescription,
  loading = false,
  isMobile = false,
}) => {
  const getActions = (item: IAsset): ICatalogOverflowAction[] => [
    ...(hasManageRole
      ? [{ key: "edit", text: "Chỉnh sửa", iconName: "Edit", onClick: () => onEdit(item) }]
      : []),
    ...(canCreateProjects && item.status === "Operating" && onCreateProject
      ? [{ key: "createProject", text: "Thêm Dự án", iconName: "Add", onClick: () => onCreateProject(item) }]
      : []),
    ...(canReplaceSerial
      ? [{ key: "rma", text: "Đổi SN", iconName: "Sync", onClick: () => onRma(item) }]
      : []),
    ...(hasManageRole || canReplaceSerial
      ? [{ key: "rmaHistory", text: "Lịch sử RMA", iconName: "History", onClick: () => onRmaHistory(item) }]
      : []),
  ];

  const columns: Column<IAsset>[] = [
    {
      id: "assetCode",
      title: "Mã Thiết bị",
      width: "130px",
      sortAccessor: (item) => item.assetCode,
      render: (item) => (
        <div style={{ textAlign: "center" }}>
          <MdmRecordLink
            to={getProjectHref?.(item)}
            ariaLabel={`Xem Dự án của Thiết bị ${item.assetCode || "—"}`}
          >
            {item.assetCode || "—"}
          </MdmRecordLink>
        </div>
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
        return <div style={{ textAlign: "center" }}>{vName || "—"}</div>;
      },
    },
    {
      id: "partNumber", title: "Part Number", width: "140px", sortAccessor: (item) => item.partNumber || "", render: (item) => <div style={{ textAlign: "center" }}>{item.partNumber || "—"}</div>,
    },
    {
      id: "serialNumber",
      title: "Serial Number",
      width: "150px",
      sortAccessor: (item) => item.serialNumber,
      render: (item) => <div style={{ textAlign: "center" }}>{item.serialNumber || "—"}</div>,
    },
    
    {
      id: "warrantyStart",
      title: "Bắt đầu hỗ trợ",
      width: "170px",
      sortAccessor: (item) => item.warrantyStartAt,
      render: (item) => <div style={{ textAlign: "center" }}>{formatDateDisplay(item.warrantyStartAt) || "—"}</div>,
    },
    {
      id: "warrantyEnd",
      title: "Kết thúc hỗ trợ",
      width: "170px",
      sortAccessor: (item) => item.warrantyEndAt,
      render: (item) => <div style={{ textAlign: "center" }}>{formatDateDisplay(item.warrantyEndAt) || "—"}</div>,
    },
    {
      id: "vendorSupportStatus",
      title: "Cảnh báo Hãng",
      width: "150px",
      sortAccessor: (item) => item.vendorSupportStatus || "",
      render: (item) => {
        const presentation = getVendorSupportStatusPresentation(item.vendorSupportStatus || "SERVICE NOT PURCHASED");
        return (
          <div style={{ textAlign: "center" }}>
            <span style={{
              display: "inline-block",
              padding: "4px 10px",
              borderRadius: "12px",
              fontSize: "12px",
              fontWeight: 600,
              color: presentation.color,
              backgroundColor: presentation.backgroundColor,
              whiteSpace: "nowrap",
            }}>
              {presentation.label}
            </span>
          </div>
        );
      },
    },
    {
      id: "status",
      title: "Trạng thái",
      width: "140px",
      sortAccessor: (item) => item.status,
      render: (item) => (
        <div style={{ textAlign: "center" }}>
          <span style={{
            display: "inline-block",
            padding: "4px 10px",
            borderRadius: "12px",
            fontSize: "12px",
            fontWeight: 600,
            color: item.status === "Operating" ? "#107c41" : item.status === "Retired" ? "#a80000" : item.status === "Returned" ? "#797775" : "#0078d4",
            backgroundColor: item.status === "Operating" ? "#dff6dd" : item.status === "Retired" ? "#fde7e9" : item.status === "Returned" ? "#f3f2f1" : "#deecf9",
            whiteSpace: "nowrap"
          }}>
            {STATUS_LABELS[item.status] || item.status || "—"}
          </span>
        </div>
      ),
    },
    ...(hasManageRole || canReplaceSerial || canCreateProjects ? [{
      id: "actions",
      title: "Thao tác",
      width: "100px",
      align: "center",
      sticky: "right",
      render: (item: IAsset) => (
        <div style={{ display: "flex", justifyContent: "center" }}>
          <CatalogOverflowActions
            actions={getActions(item)}
            ariaLabel={`Thao tác Thiết bị ${item.assetCode}`}
          />
        </div>
      ),
    } as Column<IAsset>] : []),
  ];

  const getVendorName = (item: IAsset): string => {
    let name = item.vendorName || "";
    if (name.includes("[object Object]")) name = "";
    if (item.vendorId && dynamicVendorOptions.length > 0) {
      const found = dynamicVendorOptions.find((option: any) => option.id === item.vendorId);
      if (found) name = found.vendorName || found.value;
    }
    return name || "-";
  };


  const cards = assets.map((item) => {
    const actions = getActions(item);
    return {
    key: String(item.id),
    title: (
      <MdmRecordLink
        to={getProjectHref?.(item)}
        ariaLabel={`Xem Dự án của Thiết bị ${item.assetCode || "—"}`}
      >
        {item.assetCode || "—"}
      </MdmRecordLink>
    ),
    subtitle: item.assetName || item.serialNumber,
    actions: actions.length > 0
      ? <CatalogOverflowActions actions={actions} ariaLabel={`Thao tác Thiết bị ${item.assetCode}`} />
      : undefined,
    fields: [
      { label: "Hãng", value: getVendorName(item) },
      { label: "Part Number", value: item.partNumber || "—" },
      { label: "Serial Number", value: item.serialNumber },
      { label: "Bắt đầu hỗ trợ", value: formatDateDisplay(item.warrantyStartAt) || "—" },
      { label: "Kết thúc hỗ trợ", value: formatDateDisplay(item.warrantyEndAt) || "—" },
      { label: "Cảnh báo Hãng", value: getVendorSupportStatusPresentation(item.vendorSupportStatus || "SERVICE NOT PURCHASED").label },
      { label: "Trạng thái", value: STATUS_LABELS[item.status] || item.status || "—" },
    ],
    };
  });

  if (isMobile) {
    return <CatalogMobileCardList cards={cards} loading={loading} emptyTitle={emptyTitle || "Không tìm thấy thiết bị nào"} emptyDescription={emptyDescription || "Thử thay đổi từ khóa tìm kiếm hoặc các điều kiện bộ lọc khác."} />;
  }

  return <div className={tableStyles.verticalCenterTable}><DataTable
        items={assets as any[]}
        columns={columns}
        loading={loading}
        scrollMode="page"
        emptyTitle={emptyTitle || "Không tìm thấy thiết bị nào"}
        emptyDescription={
          emptyDescription ||
          "Thử thay đổi từ khóa tìm kiếm hoặc các điều kiện bộ lọc khác."
        }
      /></div>;
};

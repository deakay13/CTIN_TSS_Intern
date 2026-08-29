import * as React from "react";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import tableStyles from "../../styles/MdmTable.module.scss";
import CatalogOverflowActions from "../CatalogOverflowActions";
import { type ISupportProject } from "../../models/ISupportProject";
import { formatDateDisplay } from "../../helpers/utils";
import { MdmRecordLink } from "../../ui/MdmRecordLink";
import { formatRegionDisplay } from "@features/supportCore";
import { CatalogMobileCardList } from "../CatalogMobileCardList";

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

const formatDeviceListForTable = (value?: string): string => {
  if (!value) return "—";
  const devices = value.split(";").map((device) => device.trim()).filter(Boolean);
  if (devices.length <= 3) return devices.join("; ");
  return `${devices.slice(0, 3).join("; ")}; ...`;
};

const formatProjectNameForTable = (value?: string): string => {
  const normalized = (value || "").trim().toLocaleLowerCase("vi-VN");
  return normalized
    ? normalized.charAt(0).toLocaleUpperCase("vi-VN") + normalized.slice(1)
    : "";
};

const CustomerWarningBadge: React.FC<{ warning?: string }> = ({ warning }) => {
  if (!warning) return <span style={{ color: "#a19f9d" }}>—</span>;
  
  const text = warning.trim();
  const upper = text.toUpperCase();
  const isActive = upper === "ACTIVE";
  const isExpired = upper === "EXPIRED";
  
  if (isActive || isExpired) {
    const bgColor = isActive ? "#dff6dd" : "#fdf2f2";
    const color = isActive ? "#107c41" : "#a80000";
    return (
      <span style={{ 
        display: "inline-block",
        padding: "2px 8px", 
        borderRadius: "12px", 
        backgroundColor: bgColor, 
        color: color, 
        fontSize: "11px", 
        fontWeight: 600,
        textTransform: "uppercase" 
      }}>
        {text}
      </span>
    );
  }
  
  return <span style={{ color: "#a80000", fontSize: "13px" }}>{text}</span>;
};

export interface IProjectTableProps {
  projects: readonly ISupportProject[];
  hasManageRole: boolean;
  onEdit: (project: ISupportProject) => void;
  onViewDetails?: (project: ISupportProject) => void;
  getAssetsHref?: (project: ISupportProject) => string | undefined;
  getCustomerHref?: (project: ISupportProject) => string | undefined;
  emptyTitle?: string;
  emptyDescription?: string;
  loading?: boolean;
  isMobile?: boolean;
}

export const ProjectTable: React.FC<IProjectTableProps> = ({
  projects,
  hasManageRole,
  onEdit,
  onViewDetails,
  getAssetsHref,
  getCustomerHref,
  emptyTitle,
  emptyDescription,
  loading = false,
  isMobile = false,
}) => {
  const columns: Column<ISupportProject>[] = [
    {
      id: "code", title: "Mã Dự án", width: "150px", sortAccessor: (item) => item.code,
      render: (item) => (
        <MdmRecordLink
          to={getAssetsHref?.(item)}
          ariaLabel={`Xem Thiết bị của Dự án ${item.code}`}
        >
          {item.code || "—"}
        </MdmRecordLink>
      ),
    },
    {
      id: "projectName", title: "Tên Dự án", width: "350px", sortAccessor: (item) => item.projectName || item.code,
      render: (item) => renderTwoLines(formatProjectNameForTable(item.projectName) || item.code),
    },
    {
      id: "poCode", title: "PO", width: "120px", sortAccessor: (item) => item.poCode || "",
      render: (item) => <div style={{ textAlign: "center" }}>{item.poCode || "—"}</div>,
    },
    {
      id: "deviceName", title: "Thiết bị", width: "350px", sortAccessor: (item) => item.deviceName || "",
      render: (item) => renderTwoLines(item.deviceName),
    },
    {
      id: "devicePartNumber", title: "PartNumber", width: "140px", sortAccessor: (item) => item.devicePartNumber || "",
      render: (item) => <div style={{ textAlign: "center" }}>{item.devicePartNumber || "—"}</div>,
    },
    {
      id: "deviceSerialNumber", title: "Serial Number", width: "150px", sortAccessor: (item) => item.deviceSerialNumber || "",
      render: (item) => <div style={{ textAlign: "center" }}>{item.deviceSerialNumber || "—"}</div>,
    },
    {
      id: "customerName", title: "Khách hàng", width: "350px", sortAccessor: (item) => item.customerName,
      render: (item) => (
        <MdmRecordLink
          to={getCustomerHref?.(item)}
          ariaLabel={`Xem Khách hàng của Dự án ${item.code}`}
        >
          {renderTwoLines(item.customerName)}
        </MdmRecordLink>
      ),
    },
    {
      id: "customerServiceStartAt", title: "Ngày bắt đầu dịch vụ", width: "160px", sortAccessor: (item) => item.customerServiceStartAt,
      render: (item) => <div style={{ textAlign: "center" }}>{formatDateDisplay(item.customerServiceStartAt) || "—"}</div>,
    },
    {
      id: "customerServiceEndAt", title: "Ngày kết thúc dịch vụ", width: "160px", sortAccessor: (item) => item.customerServiceEndAt,
      render: (item) => <div style={{ textAlign: "center" }}>{formatDateDisplay(item.customerServiceEndAt) || "—"}</div>,
    },
    {
      id: "customerWarning", title: "Cảnh báo Khách hàng", width: "230px", sortAccessor: (item) => item.customerWarning || "",
      render: (item) => <div style={{ textAlign: "center" }}><CustomerWarningBadge warning={item.customerWarning} /></div>,
    },
  ];

  columns.push({
    id: "actions",
    title: "Thao tác",
    width: "90px",
    align: "center",
    sticky: "right",
    render: (item) => {
      const actions = [];
      if (hasManageRole) {
        actions.push({ key: "edit", text: "Chỉnh sửa", iconName: "Edit", onClick: () => onEdit(item) });
      }
      if (onViewDetails) {
        actions.push({ key: "view", text: "Xem chi tiết", iconName: "EntryView", onClick: () => onViewDetails(item) });
      }
      return (
        <div style={{ display: "flex", justifyContent: "center" }} onClick={(e) => e.stopPropagation()}>
          <CatalogOverflowActions
            actions={actions}
            ariaLabel="Thao tác dự án"
          />
        </div>
      );
    },
  });

  const cards = projects.map((item) => ({
    key: String(item.id),
    title: <MdmRecordLink to={getAssetsHref?.(item)} ariaLabel={`Xem Thiết bị của Dự án ${item.code}`}>{item.code || "—"}</MdmRecordLink>,
    subtitle: formatProjectNameForTable(item.projectName) || item.code,
    actions: (hasManageRole || onViewDetails) ? (
      <CatalogOverflowActions 
        actions={[
          ...(onViewDetails ? [{ key: "view", text: "Xem chi tiết", iconName: "EntryView", onClick: () => onViewDetails(item) }] : []),
          ...(hasManageRole ? [{ key: "edit", text: "Chỉnh sửa", iconName: "Edit", onClick: () => onEdit(item) }] : [])
        ]} 
        ariaLabel="Thao tác dự án" 
      />
    ) : undefined,
    fields: [
      { label: "PO", value: item.poCode || "—" },
      { label: "Khách hàng", value: item.customerName || "—" },
      { label: "Tên thiết bị", value: item.deviceName || "—" },
      { label: "Serial Number", value: item.deviceSerialNumber || "—" },
      { label: "Bắt đầu dịch vụ", value: formatDateDisplay(item.customerServiceStartAt) || "—" },
      { label: "Kết thúc dịch vụ", value: formatDateDisplay(item.customerServiceEndAt) || "—" },
      { label: "Cảnh báo KH", value: <CustomerWarningBadge warning={item.customerWarning} /> }
    ],
  }));

  if (isMobile) {
    return <CatalogMobileCardList cards={cards} loading={loading} emptyTitle={emptyTitle || "Không tìm thấy dự án nào"} emptyDescription={emptyDescription || "Thử thay đổi từ khóa tìm kiếm hoặc thời gian."} />;
  }

  const visibleColumns = columns.filter(
    (column) => column.id !== "devicePartNumber" && column.id !== "deviceSerialNumber",
  );

  return (
    <div className={tableStyles.verticalCenterTable} style={{ display: "contents" }}>
      <DataTable
        items={projects as ISupportProject[]}
        columns={visibleColumns}
        loading={loading}
        scrollMode="page"
        onRowClick={onViewDetails}
        emptyTitle={emptyTitle || "Không tìm thấy dự án nào"}
        emptyDescription={
          emptyDescription ||
          "Thử thay đổi từ khóa tìm kiếm hoặc thời gian."
        }
      />
    </div>
  );
};

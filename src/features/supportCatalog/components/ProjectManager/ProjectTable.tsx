import * as React from "react";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import tableStyles from "../../styles/MdmTable.module.scss";
import CatalogOverflowActions from "../CatalogOverflowActions";
import { type ISupportProject } from "../../models/ISupportProject";
import { formatDateDisplay } from "../../helpers/utils";
import { MdmRecordLink } from "../../ui/MdmRecordLink";
import { CatalogMobileCardList } from "../CatalogMobileCardList";

const formatDeviceListForTable = (value?: string): string => {
  if (!value) return "—";
  const devices = value.split(";").map((device) => device.trim()).filter(Boolean);
  if (devices.length <= 2) return devices.join("; ");
  return `${devices.slice(0, 2).join("; ")}; ...`;
};

const formatProjectNameForTable = (value?: string): string => {
  const normalized = (value || "").trim().toLocaleLowerCase("vi-VN");
  return normalized
    ? normalized.charAt(0).toLocaleUpperCase("vi-VN") + normalized.slice(1)
    : "";
};

export interface IProjectTableProps {
  projects: readonly ISupportProject[];
  hasManageRole: boolean;
  onEdit: (project: ISupportProject) => void;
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
          {item.code}
        </MdmRecordLink>
      ),
    },
    {
      id: "projectName", title: "Tên Dự án", width: "200px", sortAccessor: (item) => item.projectName || item.code,
      render: (item) => formatProjectNameForTable(item.projectName) || item.code,
    },
    {
      id: "poCode", title: "PO", width: "120px", sortAccessor: (item) => item.poCode || "",
      render: (item) => <div style={{ textAlign: "center" }}>{item.poCode || "—"}</div>,
    },
    {
      id: "deviceName", title: "Tên thiết bị", width: "160px", sortAccessor: (item) => item.deviceName || "",
      render: (item) => <div style={{ textAlign: "center" }}>{item.deviceName || "—"}</div>,
    },
    {
      id: "devicePartNumber", title: "PartNumber", width: "140px", sortAccessor: (item) => item.devicePartNumber || "",
      render: (item) => <div style={{ textAlign: "center" }}>{item.devicePartNumber || "—"}</div>,
    },
    {
      id: "deviceSerialNumber", title: "Serial Number", width: "150px", sortAccessor: (item) => item.deviceSerialNumber || "",
      render: (item) => <div style={{ textAlign: "center" }}><span style={{ fontWeight: 600, color: "#0078d4" }}>{item.deviceSerialNumber || "—"}</span></div>,
    },
    {
      id: "customerName", title: "Khách hàng", width: "160px", sortAccessor: (item) => item.customerName,
      render: (item) => (
        <MdmRecordLink
          to={getCustomerHref?.(item)}
          ariaLabel={`Xem Khách hàng của Dự án ${item.code}`}
        >
          {item.customerName}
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
      id: "vendorID", title: "Vendor", width: "140px", sortAccessor: (item) => item.vendorID || "",
      render: (item) => <div style={{ textAlign: "center" }}>{item.vendorID || "—"}</div>,
    },
    {
      id: "vendorServiceStartAt", title: "Ngày bắt đầu cung cấp", width: "170px", sortAccessor: (item) => item.vendorServiceStartAt,
      render: (item) => <div style={{ textAlign: "center" }}>{formatDateDisplay(item.vendorServiceStartAt) || "—"}</div>,
    },
    {
      id: "vendorServiceEndAt", title: "Ngày kết thúc cung cấp", width: "170px", sortAccessor: (item) => item.vendorServiceEndAt,
      render: (item) => <div style={{ textAlign: "center" }}>{formatDateDisplay(item.vendorServiceEndAt) || "—"}</div>,
    },
    {
      id: "customerWarning", title: "Cảnh báo Khách hàng", width: "230px", sortAccessor: (item) => item.customerWarning || "",
      render: (item) => item.customerWarning ? <span style={{ color: "#a80000", fontSize: "13px" }}>{item.customerWarning}</span> : <span style={{ color: "#a19f9d" }}>—</span>,
    },
    {
      id: "vendorWarning", title: "Cảnh báo Vendor", width: "200px", sortAccessor: (item) => item.vendorWarning || "",
      render: (item) => item.vendorWarning ? <span style={{ color: "#b45309", fontSize: "13px" }}>{item.vendorWarning}</span> : <span style={{ color: "#a19f9d" }}>—</span>,
    },
  ];

  if (hasManageRole) {
    columns.push({
      id: "actions",
      title: "Thao tác",
      width: "90px",
      align: "center",
      sticky: "right",
      render: (item) => (
        <div style={{ display: "flex", justifyContent: "center" }} onClick={(e) => e.stopPropagation()}>
          <CatalogOverflowActions
            actions={[{ key: "edit", text: "Chỉnh sửa", iconName: "Edit", onClick: () => onEdit(item) }]}
            ariaLabel="Thao tác dự án"
          />
        </div>
      ),
    });
  }

  const cards = projects.map((item) => ({
    key: String(item.id),
    title: <MdmRecordLink to={getAssetsHref?.(item)} ariaLabel={`Xem Thiết bị của Dự án ${item.code}`}>{item.code || "—"}</MdmRecordLink>,
    subtitle: formatProjectNameForTable(item.projectName) || item.code,
    actions: hasManageRole ? <CatalogOverflowActions actions={[{ key: "edit", text: "Chỉnh sửa", iconName: "Edit", onClick: () => onEdit(item) }]} ariaLabel="Thao tác dự án" /> : undefined,
    fields: [
      { label: "PO", value: item.poCode || "—" },
      { label: "Khách hàng", value: <MdmRecordLink to={getCustomerHref?.(item)} ariaLabel={`Xem Khách hàng của Dự án ${item.code}`}>{item.customerName || "—"}</MdmRecordLink> },
      { label: "Tên thiết bị", value: item.deviceName || "—" },
      { label: "Serial Number", value: item.deviceSerialNumber || "—" },
      { label: "Bắt đầu dịch vụ", value: formatDateDisplay(item.customerServiceStartAt) || "—" },
      { label: "Kết thúc dịch vụ", value: formatDateDisplay(item.customerServiceEndAt) || "—" },
      { label: "Vendor", value: item.vendorID || "—" },
      { label: "Cảnh báo", value: item.customerWarning || item.vendorWarning || "—" },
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
      emptyTitle={emptyTitle || "Không tìm thấy dự án nào"}
      emptyDescription={
        emptyDescription ||
        "Thử thay đổi từ khóa tìm kiếm hoặc thời gian."
      }
      />
    </div>
  );
};

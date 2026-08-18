import * as React from "react";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import CatalogOverflowActions from "../CatalogOverflowActions";
import { type ISupportProject } from "../../models/ISupportProject";
import { formatDateDisplay } from "../../helpers/utils";
import { MdmRecordLink } from "../../ui/MdmRecordLink";

export interface IProjectTableProps {
  projects: readonly ISupportProject[];
  hasManageRole: boolean;
  onEdit: (project: ISupportProject) => void;
  getAssetsHref?: (project: ISupportProject) => string | undefined;
  getCustomerHref?: (project: ISupportProject) => string | undefined;
  emptyTitle?: string;
  emptyDescription?: string;
}

export const ProjectTable: React.FC<IProjectTableProps> = ({
  projects,
  hasManageRole,
  onEdit,
  getAssetsHref,
  getCustomerHref,
  emptyTitle,
  emptyDescription,
}) => {
  const columns: Column<ISupportProject>[] = [
    {
      id: "code", title: "Mã Dự án", width: "140px", sortAccessor: (item) => item.code,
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
      id: "projectName", title: "Tên Dự án", width: "180px", sortAccessor: (item) => item.projectName || item.code,
      render: (item) => item.projectName || item.code,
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
      id: "deviceName", title: "Thiết bị", width: "160px", sortAccessor: (item) => item.deviceName || "",
      render: (item) => item.deviceName || "—",
    },
    {
      id: "poCode", title: "Đơn hàng (PO)", width: "140px", sortAccessor: (item) => item.poCode || "",
      render: (item) => item.poCode || "—",
    },
    {
      id: "customerServicePeriod", title: "Service (Customer)", width: "160px", sortAccessor: (item) => item.customerServiceStartAt,
      render: (item) => (
        <div style={{ fontSize: "13px", lineHeight: "1.5" }}>
          <div>Từ: {formatDateDisplay(item.customerServiceStartAt)}</div>
          <div style={{ color: "#605e5c" }}>Đến: {formatDateDisplay(item.customerServiceEndAt)}</div>
        </div>
      ),
    },
    {
      id: "vendorServicePeriod", title: "Service (Vendor)", width: "160px", sortAccessor: (item) => item.vendorServiceStartAt,
      render: (item) => (
        <div style={{ fontSize: "13px", lineHeight: "1.5" }}>
          <div>Từ: {formatDateDisplay(item.vendorServiceStartAt)}</div>
          <div style={{ color: "#605e5c" }}>Đến: {formatDateDisplay(item.vendorServiceEndAt)}</div>
        </div>
      ),
    },
    {
      id: "warnings", title: "Cảnh báo", width: "160px", sortAccessor: (item) => item.customerWarning || item.vendorWarning || "",
      render: (item) => {
        if (!item.customerWarning && !item.vendorWarning) return "—";
        return (
          <div style={{ fontSize: "13px", lineHeight: "1.5" }}>
            {item.customerWarning && <div style={{ color: "#a80000" }} title={item.customerWarning}>KH: {item.customerWarning.length > 20 ? item.customerWarning.substring(0, 20) + "..." : item.customerWarning}</div>}
            {item.vendorWarning && <div style={{ color: "#b45309" }} title={item.vendorWarning}>Vendor: {item.vendorWarning.length > 20 ? item.vendorWarning.substring(0, 20) + "..." : item.vendorWarning}</div>}
          </div>
        );
      },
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

  return (
    <DataTable
      items={projects as ISupportProject[]}
      columns={columns}
      scrollMode="page"
      emptyTitle={emptyTitle || "Không tìm thấy dự án nào"}
      emptyDescription={
        emptyDescription ||
        "Thử thay đổi từ khóa tìm kiếm hoặc thời gian."
      }
    />
  );
};

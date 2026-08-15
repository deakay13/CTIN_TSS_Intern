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
      id: "projectName", title: "Tên Dự án", width: "200px", sortAccessor: (item) => item.projectName || item.code,
      render: (item) => item.projectName || item.code,
    },
    {
      id: "customerName", title: "Khách hàng", width: "180px", sortAccessor: (item) => item.customerName,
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
      id: "owningRegion", title: "Khu vực", width: "140px", sortAccessor: (item) => item.owningRegion,
      render: (item) => <span style={{ padding: "4px 8px", borderRadius: "4px", backgroundColor: "#f3f2f1", fontSize: "13px" }}>{item.owningRegion}</span>,
    },
    {
      id: "servicePeriod", title: "Thời hạn Service", width: "180px", sortAccessor: (item) => item.customerServiceStartAt,
      render: (item) => (
        <div style={{ fontSize: "13px", lineHeight: "1.5" }}>
          <div>Từ {formatDateDisplay(item.customerServiceStartAt)}</div>
          <div style={{ color: "#605e5c" }}>đến {formatDateDisplay(item.customerServiceEndAt)}</div>
        </div>
      ),
    },
    {
      id: "slaPolicy", title: "SLA áp dụng", width: "150px", sortAccessor: (item) => item.slaPolicy || "",
      render: (item) => item.slaPolicy || "Chưa gắn SLA",
    },
    {
      id: "supportTeam", title: "Nhóm hỗ trợ", width: "160px", sortAccessor: (item) => item.supportTeam || "",
      render: (item) => item.supportTeam || "Chưa phân công nhóm",
    },
    {
      id: "isActive", title: "Trạng thái", width: "130px", sortAccessor: (item) => item.status || (item.isActive ? "Active" : "Inactive"),
      render: (item) => {
        const today = new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate());
        const isExpiredByDate = item.customerServiceEndAt && new Date(item.customerServiceEndAt) < today;

        let label = "Đang áp dụng"; let color = "#107c41"; let bg = "#dff6dd";
        if (isExpiredByDate) { label = "Hết hạn"; color = "#b45309"; bg = "#fef3c7"; }
        else if (!item.isActive) { label = "Ngưng áp dụng"; color = "#a80000"; bg = "#fde7e9"; }

        return <span style={{ display: "inline-block", padding: "4px 10px", borderRadius: "12px", fontSize: "12px", fontWeight: 600, color, backgroundColor: bg, whiteSpace: "nowrap" }}>{label}</span>;
      },
    }
  ];

  if (hasManageRole) {
    columns.push({
      id: "actions",
      title: "Thao tác",
      width: "100px",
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
        "Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc khu vực/trạng thái."
      }
    />
  );
};

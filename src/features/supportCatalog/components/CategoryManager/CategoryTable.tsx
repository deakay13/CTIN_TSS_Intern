import * as React from "react";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import CatalogOverflowActions from "../CatalogOverflowActions";
import { type ISupportCategory } from "../../models/ISupportCategory";
import { formatRegionDisplay } from "@features/supportCore";
import { MdmRecordLink } from "../../ui/MdmRecordLink";

export interface ICategoryTableProps {
  categories: readonly ISupportCategory[];
  hasManageRole: boolean;
  onEdit: (category: ISupportCategory) => void;
  getProjectsHref?: (category: ISupportCategory) => string | undefined;
  emptyTitle?: string;
  emptyDescription?: string;
  loading?: boolean;
}

export const CategoryTable: React.FC<ICategoryTableProps> = ({
  categories,
  hasManageRole,
  onEdit,
  getProjectsHref,
  emptyTitle,
  emptyDescription,
  loading = false,
}) => {
  const columns: Column<ISupportCategory>[] = [
    {
      id: "code", title: "Mã Khách hàng", width: "150px", sortAccessor: (item) => item.code,
      render: (item) => (
        <MdmRecordLink
          to={getProjectsHref?.(item)}
          ariaLabel={`Xem Dự án của Khách hàng ${item.code}`}
        >
          {item.code}
        </MdmRecordLink>
      ),
    },
    {
      id: "name", title: "Tên Khách hàng", width: "220px", sortAccessor: (item) => item.name,
      render: (item) => item.name,
    },
    {
      id: "phone", title: "Số điện thoại", width: "140px", sortAccessor: (item) => item.phone || "",
      render: (item) => item.phone || "—",
    },
    {
      id: "email", title: "Email", width: "180px", sortAccessor: (item) => item.email || "",
      render: (item) => item.email || "—",
    },
    {
      id: "region", title: "Khu vực", width: "140px", sortAccessor: (item) => formatRegionDisplay(item.region as any),
      render: (item) => <span style={{ padding: "4px 8px", borderRadius: "4px", backgroundColor: "#f3f2f1", fontSize: "13px" }}>{formatRegionDisplay(item.region as any)}</span>,
    },
    {
      id: "serviceGroup", title: "Nhóm dịch vụ", width: "180px", sortAccessor: (item) => item.serviceGroup || "",
      render: (item) => item.serviceGroup || "Bảo hành",
    },
    {
      id: "isActive", title: "Trạng thái", width: "140px", sortAccessor: (item) => (item.isActive ? "Active" : "Inactive"),
      render: (item) => (
        <span style={{ display: "inline-block", padding: "4px 10px", borderRadius: "12px", fontSize: "12px", fontWeight: 600, color: item.isActive ? "#107c41" : "#a80000", backgroundColor: item.isActive ? "#dff6dd" : "#fde7e9", whiteSpace: "nowrap" }}>
          {item.isActive ? "Hoạt động" : "Không hoạt động"}
        </span>
      ),
    }
  ];

  if (hasManageRole) {
    columns.push({
      id: "actions", title: "Thao tác", width: "100px", align: "center", sticky: "right",
      render: (item) => (
        <div style={{ display: "flex", justifyContent: "center" }} onClick={(e) => e.stopPropagation()}>
          <CatalogOverflowActions actions={[{ key: "edit", text: "Chỉnh sửa", iconName: "Edit", onClick: () => onEdit(item) }]} ariaLabel="Thao tác khách hàng" />
        </div>
      ),
    });
  }

  return (
    <DataTable
      items={categories as ISupportCategory[]}
      columns={columns}
      loading={loading}
      scrollMode="page"
      emptyTitle={emptyTitle || "Không tìm thấy khách hàng nào"}
      emptyDescription={
        emptyDescription ||
        "Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc khu vực/trạng thái."
      }
    />
  );
};

import * as React from "react";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import CatalogOverflowActions, { type ICatalogOverflowAction } from "../CatalogOverflowActions";
import { type ISupportCategory } from "../../models/ISupportCategory";
import { formatRegionDisplay } from "@features/supportCore";
import { MdmRecordLink } from "../../ui/MdmRecordLink";
import tableStyles from "../../styles/MdmTable.module.scss";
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

const REGION_BADGE_STYLES: Record<string, { color: string; backgroundColor: string; borderColor: string }> = {
  "Toàn quốc": { color: "#1d4ed8", backgroundColor: "#eff6ff", borderColor: "#bfdbfe" },
  "Miền Bắc": { color: "#6d28d9", backgroundColor: "#f5f3ff", borderColor: "#ddd6fe" },
  "Miền Trung": { color: "#b45309", backgroundColor: "#fffbeb", borderColor: "#fde68a" },
  "Miền Nam": { color: "#047857", backgroundColor: "#ecfdf5", borderColor: "#a7f3d0" },
};

const RegionBadge: React.FC<{ region?: string | null }> = ({ region }) => {
  const label = formatRegionDisplay(region as any) || "—";
  const style = REGION_BADGE_STYLES[label] || {
    color: "#475569",
    backgroundColor: "#f8fafc",
    borderColor: "#cbd5e1",
  };

  return (
    <span
      aria-label={label}
      title={label}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: "5px",
        padding: "3px 9px",
        borderRadius: "999px",
        border: `1px solid ${style.borderColor}`,
        backgroundColor: style.backgroundColor,
        color: style.color,
        fontSize: "12px",
        fontWeight: 600,
        lineHeight: 1.25,
        whiteSpace: "nowrap",
      }}
    >
      <span aria-hidden="true" style={{ width: 6, height: 6, borderRadius: "50%", backgroundColor: style.color }} />
      {label}
    </span>
  );
};

export interface ICategoryTableProps {
  categories: readonly ISupportCategory[];
  hasManageRole: boolean;
  canCreateDevices?: boolean;
  onEdit: (category: ISupportCategory) => void;
  onCreateDevice?: (category: ISupportCategory) => void;
  getProjectsHref?: (category: ISupportCategory) => string | undefined;
  emptyTitle?: string;
  emptyDescription?: string;
  loading?: boolean;
  isMobile?: boolean;
}

export const CategoryTable: React.FC<ICategoryTableProps> = ({
  categories,
  hasManageRole,
  canCreateDevices = false,
  onEdit,
  onCreateDevice,
  getProjectsHref,
  emptyTitle,
  emptyDescription,
  loading = false,
  isMobile = false,
}) => {
  const getActions = (item: ISupportCategory): ICatalogOverflowAction[] => [
    ...(hasManageRole
      ? [{ key: "edit", text: "Chỉnh sửa", iconName: "Edit", onClick: () => onEdit(item) }]
      : []),
    ...(canCreateDevices && item.isActive && onCreateDevice
      ? [{ key: "createDevice", text: "Thêm Thiết bị", iconName: "Add", onClick: () => onCreateDevice(item) }]
      : []),
  ];

  const columns: Column<ISupportCategory>[] = [
    {
      id: "code", title: "Mã Khách hàng", width: "150px", sortAccessor: (item) => item.code,
      render: (item) => (
        <div style={{ textAlign: "center" }}>
          <MdmRecordLink
            to={getProjectsHref?.(item)}
            ariaLabel={`Xem Dự án của Khách hàng ${item.code || "—"}`}
          >
            {item.code}
          </MdmRecordLink>
        </div>
      ),
    },
    {
      id: "name", title: "Tên Khách hàng", width: "350px", sortAccessor: (item) => item.name,
      render: (item) => renderTwoLines(item.name),
    },
    {
      id: "phone", title: "Số điện thoại", width: "140px", sortAccessor: (item) => item.phone || "",
      render: (item) => <div style={{ textAlign: "center" }}>{item.phone || "—"}</div>,
    },
    {
      id: "email", title: "Email", width: "140px", sortAccessor: (item) => item.email || "",
      render: (item) => <div style={{ textAlign: "center" }}>{item.email || "—"}</div>,
    },
    {
      id: "region", title: "Khu vực", width: "140px", sortAccessor: (item) => formatRegionDisplay(item.region as any),
      render: (item) => <div style={{ textAlign: "center" }}><RegionBadge region={item.region} /></div>,
    },
    {
      id: "serviceGroup", title: "Nhóm dịch vụ", width: "180px", sortAccessor: (item) => item.serviceGroup || "",
      render: (item) => <div style={{ textAlign: "center" }}>{item.serviceGroup || "Bảo hành"}</div>,
    },
    {
      id: "isActive", title: "Trạng thái", width: "140px", sortAccessor: (item) => (item.isActive ? "Active" : "Inactive"),
      render: (item) => (
        <div style={{ textAlign: "center" }}>
          <span style={{ display: "inline-block", padding: "4px 10px", borderRadius: "12px", fontSize: "12px", fontWeight: 600, color: item.isActive ? "#107c41" : "#a80000", backgroundColor: item.isActive ? "#dff6dd" : "#fde7e9", whiteSpace: "nowrap" }}>
            {item.isActive ? "Hoạt động" : "Không hoạt động"}
          </span>
        </div>
      ),
    }
  ];

  if (hasManageRole || canCreateDevices) {
    columns.push({
      id: "actions", title: "Thao tác", width: "100px", align: "center", sticky: "right",
      render: (item) => (
        <div style={{ display: "flex", justifyContent: "center" }} onClick={(e) => e.stopPropagation()}>
          <CatalogOverflowActions actions={getActions(item)} ariaLabel={`Thao tác Khách hàng ${item.code}`} />
        </div>
      ),
    });
  }

  const cards = categories.map((item) => {
    const actions = getActions(item);
    const hasDifferentName = Boolean(item.name && item.name.trim() !== (item.code || "").trim());
    return {
      key: String(item.id),
      title: item.code || "—",
      subtitle: hasDifferentName ? item.name : undefined,
      status: (
        <span style={{
          display: "inline-flex",
          alignItems: "center",
          padding: "3px 8px",
          borderRadius: "999px",
          fontSize: "12px",
          fontWeight: 600,
          color: item.isActive ? "#107c41" : "#a80000",
          backgroundColor: item.isActive ? "#dff6dd" : "#fde7e9",
          border: `1px solid ${item.isActive ? "#b7dfb5" : "#efb6bb"}`,
          whiteSpace: "nowrap",
          lineHeight: 1.25,
          gap: "5px"
        }}>
          <span style={{ width: 6, height: 6, borderRadius: "50%", backgroundColor: item.isActive ? "#107c41" : "#a80000" }} />
          {item.isActive ? "Hoạt động" : "Không hoạt động"}
        </span>
      ),
      footerActions: [
        ...(canCreateDevices && item.isActive && onCreateDevice
          ? [{
              key: "createDevice",
              label: "Thêm Thiết bị",
              iconName: "Add",
              onClick: () => onCreateDevice(item),
            }]
          : []),
        ...(hasManageRole
          ? [{
              key: "edit",
              label: "Chỉnh sửa",
              iconName: "Edit",
              onClick: () => onEdit(item),
              isPrimary: true,
            }]
          : []),
      ],
      fields: [
        { label: "Số điện thoại", value: item.phone || "—" },
        { label: "Email", value: item.email || "—" },
        { label: "Khu vực", value: <RegionBadge region={item.region} /> },
        { label: "Nhóm dịch vụ", value: item.serviceGroup || "Bảo hành" },
      ],
    };
  });

  if (isMobile) {
    return (
      <CatalogMobileCardList
        cards={cards}
        loading={loading}
        emptyTitle={emptyTitle || "Không tìm thấy khách hàng nào"}
        emptyDescription={emptyDescription || "Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc."}
      />
    );
  }

  return (
    <div className={tableStyles.verticalCenterTable}>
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
    </div>
  );
};

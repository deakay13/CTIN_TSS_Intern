import * as React from "react";
import type { IMergedProjectItem } from "../../models/IMergedProjectItem";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import tableStyles from "@core/ui/table/DataTable.module.scss";
import { budgetToWords, formatCurrency } from "@core/helper";
import { DeleteButton, EditButton, ViewButton } from "@core/ui/buttons";
import { BudgetDisplay } from "../../utils/display";
import { CustomCheckbox } from "@core/ui/Checkbox/CustomCheckbox";
import {
  STATUS_LABELS,
  STATUS_COLORS,
  DEFAULT_STATUS_COLOR,
} from "@core/constants/statusStyles";
import type { ColumnKey } from "../../config/constants";

const EMPTY_SET = new Set<number>();

const hasVisibleHistory = (item: IMergedProjectItem): boolean => {
  if (item.status !== "Approved") return false;
  if (!item.changeLog) return false;
  try {
    const parsed = JSON.parse(item.changeLog);
    return Array.isArray(parsed) && parsed.length > 0;
  } catch {
    return false;
  }
};

interface ProjectCodeTableProps {
  items: IMergedProjectItem[];
  onEdit: (item: IMergedProjectItem) => void;
  onRowClick?: (item: IMergedProjectItem) => void;
  onDelete: (item: IMergedProjectItem) => void;
  selectedIds?: Set<number>;
  onSelectionChange?: (ids: Set<number>) => void;
  onShowLog?: (item: IMergedProjectItem) => void;
  emptyTitle?: string;
  emptyDescription?: string;
  loading?: boolean;
  canEditItem?: (item: IMergedProjectItem) => boolean;
  canDeleteItem?: (item: IMergedProjectItem) => boolean;
  visibleColumns?: Set<ColumnKey>;
}

export const ProjectCodeTable: React.FC<ProjectCodeTableProps> = ({
  items,
  onEdit,
  onRowClick,
  onDelete,
  selectedIds = EMPTY_SET,
  onSelectionChange,
  onShowLog,
  emptyTitle,
  emptyDescription,
  loading = false,
  canEditItem,
  canDeleteItem,
  visibleColumns,
}) => {
  const show = (key: ColumnKey): boolean =>
    visibleColumns ? visibleColumns.has(key) : true;

  // Only items that CAN be deleted are selectable
  const deletableItems = React.useMemo(
    () => (canDeleteItem ? items.filter(canDeleteItem) : items),
    [items, canDeleteItem],
  );
  const canShowSelectionColumn =
    Boolean(onSelectionChange) && deletableItems.length > 0;

  const allChecked =
    deletableItems.length > 0 &&
    deletableItems.every((i) => selectedIds.has(i.id));
  const someChecked = deletableItems.some((i) => selectedIds.has(i.id));

  const handleSelectAll = React.useCallback(
    (_ev?: React.FormEvent, checked?: boolean) => {
      if (!onSelectionChange) return;
      if (checked) {
        const next = new Set(selectedIds);
        deletableItems.forEach((i) => next.add(i.id));
        onSelectionChange(next);
      } else {
        const next = new Set(selectedIds);
        deletableItems.forEach((i) => next.delete(i.id));
        onSelectionChange(next);
      }
    },
    [deletableItems, selectedIds, onSelectionChange],
  );

  const handleSelectRow = React.useCallback(
    (item: IMergedProjectItem, checked: boolean) => {
      if (!onSelectionChange) return;
      const next = new Set(selectedIds);
      if (checked) {
        next.add(item.id);
      } else {
        next.delete(item.id);
      }
      onSelectionChange(next);
    },
    [selectedIds, onSelectionChange],
  );

  const columns: Column<IMergedProjectItem>[] = [
    ...(canShowSelectionColumn
      ? [
          {
            title:
              deletableItems.length > 0 ? (
                <CustomCheckbox
                  checked={allChecked}
                  indeterminate={someChecked}
                  onChange={handleSelectAll}
                  ariaLabel="Chọn tất cả"
                />
              ) : null,
            width: "48px",
            render: (i: IMergedProjectItem) => {
              const isDeletable = canDeleteItem ? canDeleteItem(i) : true;
              if (!isDeletable) return null;
              return (
                <CustomCheckbox
                  checked={selectedIds.has(i.id)}
                  onChange={(_ev, checked) => handleSelectRow(i, !!checked)}
                  ariaLabel={`Chọn ${i.title}`}
                />
              );
            },
          } as Column<IMergedProjectItem>,
        ]
      : []),
    {
      title: "Tên dự án",
      render: (i) => (
        <div className={tableStyles.truncateText} title={i.projectName || ""}>
          {i.projectName || "—"}
        </div>
      ),
    },
    { title: "Mã dự án", render: (i) => i.code || "—" },
    {
      title: "Chủ đầu tư",
      render: (i) => (
        <div className={tableStyles.truncateText} title={i.investor || ""}>
          {i.investor || "—"}
        </div>
      ),
    },
    // ── Optional columns ─────────────────────────────────────────────────────
    ...(show("am")
      ? [
          {
            title: "Tên AM",
            render: (i: IMergedProjectItem) => i.am?.displayName || "—",
          } as Column<IMergedProjectItem>,
        ]
      : []),
    ...(show("author")
      ? [
          {
            title: "Người tạo",
            render: (i: IMergedProjectItem) => i.authorName || "—",
          } as Column<IMergedProjectItem>,
        ]
      : []),
    ...(show("procurementMethod")
      ? [
          {
            title: "Hình thức mua sắm",
            render: (i: IMergedProjectItem) => i.procurementMethod || "—",
          } as Column<IMergedProjectItem>,
        ]
      : []),
    ...(show("budget")
      ? [
          {
            title: "Ngân sách dự kiến",
            render: (i: IMergedProjectItem) => (
              <BudgetDisplay budget={i.budget} />
            ),
          } as Column<IMergedProjectItem>,
        ]
      : []),
    ...(show("typeOfBusiness")
      ? [
          {
            title: "Loại hình KD",
            render: (i: IMergedProjectItem) => i.typeOfBusiness || "—",
          } as Column<IMergedProjectItem>,
        ]
      : []),
    ...(show("description")
      ? [
          {
            title: "Mô tả",
            render: (i: IMergedProjectItem) => (
              <div
                className={tableStyles.truncateText}
                title={i.description || ""}
              >
                {i.description || "—"}
              </div>
            ),
          } as Column<IMergedProjectItem>,
        ]
      : []),
    // ── Always-visible columns ───────────────────────────────────────────────
    {
      title: "Trạng thái",
      render: (i) => {
        const colors = STATUS_COLORS[i.status] || DEFAULT_STATUS_COLOR;
        const label = STATUS_LABELS[i.status] || i.status;
        return (
          <span
            style={{
              display: "inline-block",
              padding: "3px 10px",
              borderRadius: 12,
              fontSize: 13,
              fontWeight: 600,
              backgroundColor: colors.bg,
              color: colors.color,
              border: `1px solid ${colors.border}`,
              whiteSpace: "nowrap",
            }}
          >
            {label}
          </span>
        );
      },
    },
    ...(show("bu")
      ? [
          {
            title: "BU",
            render: (i: IMergedProjectItem) => i.bu,
          } as Column<IMergedProjectItem>,
        ]
      : []),
    {
      title: "Thao tác",
      width: "140px",
      render: (i) => {
        const showEdit = canEditItem ? canEditItem(i) : true;
        const showDelete = canDeleteItem ? canDeleteItem(i) : true;
        const showHistory = Boolean(onShowLog) && hasVisibleHistory(i);

        if (!showEdit && !showDelete && !showHistory) return <span>—</span>;

        return (
          <div style={{ display: "flex", gap: 6 }}>
            {showEdit && (
              <EditButton variant="icon" onClick={() => onEdit(i)} item={i} />
            )}
            {showDelete && (
              <DeleteButton
                variant="icon"
                onClick={() => onDelete(i)}
                item={i}
                confirmDialog={{
                  title: "Xóa mã dự án",
                  message: `Bạn chắc chắn muốn xóa mã dự án "${i.title}"?`,
                }}
              />
            )}
            {showHistory && onShowLog && (
              <ViewButton
                variant="icon"
                onClick={onShowLog}
                item={i}
                title="Lịch sử thay đổi"
                aria-label="Lịch sử thay đổi"
                iconName="History"
              />
            )}
          </div>
        );
      },
    },
  ];

  const hasData = items.length > 0;
  const isRefetching = loading && hasData;
  const isFirstLoad = loading && !hasData;

  return (
    <div
      style={{
        opacity: isRefetching ? 0.5 : 1,
        pointerEvents: isRefetching ? "none" : "auto",
        transition: "opacity 0.2s ease",
      }}
    >
      <DataTable
        items={items}
        columns={columns}
        loading={isFirstLoad}
        emptyTitle={emptyTitle || "Chưa có mã dự án nào"}
        emptyDescription={
          emptyDescription ||
          "Chọn năm khác hoặc thêm mã dự án mới để bắt đầu quản lý."
        }
        onRowClick={onRowClick || onEdit}
      />
    </div>
  );
};

export default ProjectCodeTable;

import * as React from "react";
import {
  ContextualMenuItemType,
  Checkbox,
  Icon,
  IconButton,
  type IContextualMenuItem,
} from "@fluentui/react";
import { SidePanel } from "@core/ui/SidePanel";
import type { IColumnPreferenceOption } from "./models";
import styles from "./ColumnCustomizerPanel.module.scss";

export interface IColumnCustomizerPanelProps {
  isOpen: boolean;
  columns: IColumnPreferenceOption[];
  columnOrder: string[];
  hiddenColumnIds: string[];
  loading?: boolean;
  saving?: boolean;
  onClose: () => void;
  onApply: (columnOrder: string[], hiddenColumnIds: string[]) => Promise<void>;
  onReset: () => Promise<void>;
}

function moveColumn(order: string[], sourceId: string, targetId: string): string[] {
  const sourceIndex = order.indexOf(sourceId);
  const targetIndex = order.indexOf(targetId);
  if (sourceIndex < 0 || targetIndex < 0 || sourceIndex === targetIndex) return order;

  const next = [...order];
  next.splice(sourceIndex, 1);
  next.splice(targetIndex, 0, sourceId);
  return next;
}

export const ColumnCustomizerPanel: React.FC<IColumnCustomizerPanelProps> = ({
  isOpen,
  columns,
  columnOrder,
  hiddenColumnIds,
  loading = false,
  saving = false,
  onClose,
  onApply,
  onReset,
}) => {
  const [draftOrder, setDraftOrder] = React.useState(columnOrder);
  const [draftHiddenColumnIds, setDraftHiddenColumnIds] = React.useState(
    hiddenColumnIds,
  );
  const [draggedId, setDraggedId] = React.useState<string | null>(null);
  const [actionError, setActionError] = React.useState<string | null>(null);
  const labelMap = React.useMemo(
    () => new Map(columns.map((column) => [column.id, column.label])),
    [columns],
  );
  const isBusy = loading || saving;

  React.useEffect(() => {
    if (!isOpen) return;
    setDraftOrder(columnOrder);
    setDraftHiddenColumnIds(hiddenColumnIds);
    setDraggedId(null);
    setActionError(null);
  }, [columnOrder, hiddenColumnIds, isOpen]);

  const hiddenColumnIdSet = React.useMemo(
    () => new Set(draftHiddenColumnIds),
    [draftHiddenColumnIds],
  );
  const visibleColumnCount = draftOrder.length - hiddenColumnIdSet.size;

  const toggleColumnVisibility = React.useCallback(
    (columnId: string) => {
      setDraftHiddenColumnIds((current) => {
        const isHidden = current.includes(columnId);
        if (isHidden) {
          setActionError(null);
          return current.filter((id) => id !== columnId);
        }

        if (draftOrder.length - current.length <= 1) {
          setActionError("Phải giữ lại ít nhất một cột hiển thị.");
          return current;
        }

        setActionError(null);
        return [...current, columnId];
      });
    },
    [draftOrder.length],
  );

  const moveByOffset = React.useCallback((columnId: string, offset: number) => {
    setDraftOrder((current) => {
      const index = current.indexOf(columnId);
      const targetIndex = index + offset;
      if (index < 0 || targetIndex < 0 || targetIndex >= current.length) return current;
      const next = [...current];
      const temporary = next[index];
      next[index] = next[targetIndex];
      next[targetIndex] = temporary;
      return next;
    });
  }, []);

  const moveToPosition = React.useCallback((columnId: string, targetIndex: number) => {
    setDraftOrder((current) => {
      const sourceIndex = current.indexOf(columnId);
      if (
        sourceIndex < 0 ||
        targetIndex < 0 ||
        targetIndex >= current.length ||
        sourceIndex === targetIndex
      ) {
        return current;
      }

      const next = [...current];
      next.splice(sourceIndex, 1);
      next.splice(targetIndex, 0, columnId);
      return next;
    });
  }, []);

  const getMoveMenuItems = React.useCallback(
    (columnId: string, index: number): IContextualMenuItem[] => [
      {
        key: "move-up",
        text: "Di chuyển lên",
        iconProps: { iconName: "ChevronUp" },
        disabled: isBusy || index === 0,
        onClick: () => moveByOffset(columnId, -1),
      },
      {
        key: "move-down",
        text: "Di chuyển xuống",
        iconProps: { iconName: "ChevronDown" },
        disabled: isBusy || index === draftOrder.length - 1,
        onClick: () => moveByOffset(columnId, 1),
      },
      {
        key: "divider",
        itemType: ContextualMenuItemType.Divider,
      },
      {
        key: "move-top",
        text: "Đưa lên đầu",
        iconProps: { iconName: "DoubleChevronUp" },
        disabled: isBusy || index === 0,
        onClick: () => moveToPosition(columnId, 0),
      },
      {
        key: "move-bottom",
        text: "Đưa xuống cuối",
        iconProps: { iconName: "DoubleChevronDown" },
        disabled: isBusy || index === draftOrder.length - 1,
        onClick: () => moveToPosition(columnId, draftOrder.length - 1),
      },
    ],
    [draftOrder.length, isBusy, moveByOffset, moveToPosition],
  );

  const handleApply = React.useCallback(async () => {
    setActionError(null);
    try {
      await onApply(draftOrder, draftHiddenColumnIds);
      onClose();
    } catch {
      setActionError("Không thể lưu thứ tự cột. Vui lòng thử lại.");
    }
  }, [draftHiddenColumnIds, draftOrder, onApply, onClose]);

  const handleReset = React.useCallback(async () => {
    setActionError(null);
    try {
      await onReset();
      onClose();
    } catch {
      setActionError("Không thể khôi phục thứ tự mặc định. Vui lòng thử lại.");
    }
  }, [onClose, onReset]);

  const footer = (
    <div className={styles.footer}>
      <button
        type="button"
        className={styles.resetButton}
        onClick={() => void handleReset()}
        disabled={isBusy}
      >
        <Icon iconName="Refresh" />
        Khôi phục mặc định
      </button>
      <span className={styles.footerSpacer} />
      <button type="button" className={styles.cancelButton} onClick={onClose} disabled={saving}>
        Hủy
      </button>
      <button
        type="button"
        className={styles.applyButton}
        onClick={() => void handleApply()}
        disabled={isBusy}
      >
        {saving ? "Đang lưu..." : "Áp dụng"}
      </button>
    </div>
  );

  return (
    <SidePanel
      isOpen={isOpen}
      onClose={onClose}
      title="Sắp xếp cột"
      headerIcon="ColumnOptions"
      width="medium"
      footer={footer}
      isBlocking={saving}
    >
      <p className={styles.description}>
        Chọn cột cần hiển thị và kéo thả để thay đổi thứ tự. Bạn cũng có thể dùng menu của từng cột.
      </p>

      <div className={styles.visibilityToolbar}>
        <span>
          <strong>{visibleColumnCount}</strong>/{draftOrder.length} cột hiển thị
        </span>
        <button
          type="button"
          onClick={() => {
            setDraftHiddenColumnIds([]);
            setActionError(null);
          }}
          disabled={isBusy || draftHiddenColumnIds.length === 0}
        >
          <Icon iconName="ViewAll" />
          Hiển thị tất cả
        </button>
      </div>

      {actionError && <div className={styles.errorMessage}>{actionError}</div>}
      {loading ? (
        <div className={styles.loadingMessage}>Đang tải cấu hình cột...</div>
      ) : (
        <div className={styles.columnList}>
          {draftOrder.map((columnId, index) => (
            <div
              key={columnId}
              className={`${styles.columnItem} ${hiddenColumnIdSet.has(columnId) ? styles.hiddenColumn : ""} ${draggedId === columnId ? styles.dragging : ""}`}
              draggable={!isBusy}
              onDragStart={() => setDraggedId(columnId)}
              onDragEnd={() => setDraggedId(null)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                if (draggedId) {
                  setDraftOrder((current) => moveColumn(current, draggedId, columnId));
                }
                setDraggedId(null);
              }}
            >
              <Icon iconName="GripperDotsVertical" className={styles.dragHandle} />
              <span
                className={styles.visibilityCheckbox}
                onMouseDown={(event) => event.stopPropagation()}
              >
                <Checkbox
                  checked={!hiddenColumnIdSet.has(columnId)}
                  disabled={isBusy}
                  onChange={() => toggleColumnVisibility(columnId)}
                  ariaLabel={`${hiddenColumnIdSet.has(columnId) ? "Hiển thị" : "Ẩn"} cột ${labelMap.get(columnId) || columnId}`}
                />
              </span>
              <span className={styles.columnLabel}>{labelMap.get(columnId) || columnId}</span>
              <IconButton
                className={styles.moreButton}
                iconProps={{ iconName: "MoreVertical" }}
                menuIconProps={{ hidden: true }}
                menuProps={{ items: getMoveMenuItems(columnId, index) }}
                disabled={isBusy}
                ariaLabel={`Tùy chọn di chuyển cột ${labelMap.get(columnId) || columnId}`}
                title="Tùy chọn di chuyển"
                onMouseDown={(event) => event.stopPropagation()}
              />
            </div>
          ))}
        </div>
      )}
    </SidePanel>
  );
};

export default ColumnCustomizerPanel;

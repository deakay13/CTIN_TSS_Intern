import * as React from "react";
import { ActionButton } from "@core/ui/buttons";
import styles from "./IntakeBulkSelectionBar.module.scss";

export interface IIntakeBulkSelectionBarProps {
  readonly selectedCount: number;
  readonly selectableCount: number;
  readonly allSelected: boolean;
  readonly isBusy: boolean;
  readonly onToggleAll: () => void;
  readonly onReject: () => void;
}

export const IntakeBulkSelectionBar: React.FC<IIntakeBulkSelectionBarProps> = ({
  selectedCount,
  selectableCount,
  allSelected,
  isBusy,
  onToggleAll,
  onReject,
}) => {
  return (
    <div className={styles.selectionBar}>
      <div className={styles.selectionSummary}>
        {selectedCount} yêu cầu đã chọn
      </div>
      <div className={styles.actionGroup}>
        <ActionButton
          variant="full"
          size="medium"
          iconName={allSelected ? "ClearSelection" : "CheckboxComposite"}
          label={allSelected ? "Bỏ chọn tất cả" : `Chọn tất cả (${selectableCount})`}
          aria-label={allSelected ? "Bỏ chọn tất cả" : `Chọn tất cả (${selectableCount})`}
          disabled={isBusy || selectableCount === 0}
          onClick={onToggleAll}
        />
        <ActionButton
          variant="full"
          size="medium"
          iconName="Blocked2"
          label={`Từ chối đã chọn (${selectedCount})`}
          disabled={isBusy || selectedCount === 0}
          loading={isBusy}
          onClick={onReject}
        />
      </div>
    </div>
  );
};

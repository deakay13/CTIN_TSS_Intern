import * as React from "react";
import { Icon } from "@fluentui/react";
import SearchBox from "@core/ui/SearchBox/SearchBox";
import DropdownField from "@core/ui/fields/DropdownField";
import type { IDropdownOption } from "@core/models";
import styles from "./RmaFilter.module.scss";

export interface IRmaFilterChip {
  readonly id: string;
  readonly label: string | React.ReactNode;
  readonly onRemove?: () => void;
}

export interface IRmaFilterProps {
  readonly keyword: string;
  readonly onKeywordChange: (value: string) => void;
  readonly selectedStatus: string;
  readonly onStatusChange: (status: string) => void;
  readonly statusOptions: IDropdownOption[];
  readonly selectedOutcome: string;
  readonly onOutcomeChange: (outcome: string) => void;
  readonly outcomeOptions: IDropdownOption[];
  readonly advancedFilterCount: number;
  readonly onOpenAdvancedFilter: () => void;
  readonly selectedCount?: number;
  readonly bulkSubmitDisabled?: boolean;
  readonly onBulkSubmit?: () => void;
  readonly hasActiveFilters: boolean;
  readonly onResetFilters: () => void;
  readonly totalItems: number;
  readonly activeChips: readonly IRmaFilterChip[];
  readonly isMobile?: boolean;
}

export const RmaFilter: React.FC<IRmaFilterProps> = ({
  keyword,
  onKeywordChange,
  selectedStatus,
  onStatusChange,
  statusOptions,
  selectedOutcome,
  onOutcomeChange,
  outcomeOptions,
  advancedFilterCount,
  onOpenAdvancedFilter,
  selectedCount = 0,
  bulkSubmitDisabled = true,
  onBulkSubmit,
  hasActiveFilters,
  onResetFilters,
  totalItems,
  activeChips,
  isMobile = false,
}) => {
  return (
    <div className={`${styles.filterWrapper} ${isMobile ? styles.mobile : ""}`}>
      <div className={styles.toolbarContainer}>
        <div className={styles.filterToolbar}>
          {/* Search box */}
          <div className={styles.searchCol}>
            <SearchBox
              value={keyword}
              onChange={onKeywordChange}
              placeholder="Mã RMA, SR, serial..."
            />
          </div>

          {/* Status dropdown */}
          <div className={styles.selectCol}>
            <DropdownField
              value={selectedStatus}
              options={statusOptions}
              onChange={onStatusChange}
              placeholder="Tất cả trạng thái"
            />
          </div>

          {/* Outcome dropdown */}
          <div className={styles.selectCol}>
            <DropdownField
              value={selectedOutcome}
              options={outcomeOptions}
              onChange={onOutcomeChange}
              placeholder="Tất cả kết quả"
            />
          </div>

          {/* Advanced filter action button (hidden on mobile; handled via floating action button) */}
          {!isMobile && (
            <div className={styles.actionCol}>
              <button
                type="button"
                className={styles.bulkSubmitBtn}
                disabled={bulkSubmitDisabled}
                onClick={onBulkSubmit}
                aria-label={selectedCount > 0 ? `Gửi hãng ${selectedCount} hồ sơ RMA đã chọn` : "Gửi hãng các hồ sơ RMA đã chọn"}
                title={selectedCount > 0 ? `Gửi hãng ${selectedCount} hồ sơ đã chọn` : "Chọn hồ sơ ở trạng thái Đang tạo và đã có SR hoặc RMA hãng"}
              >
                <Icon iconName="Send" />
                <span>Gửi hãng{selectedCount > 0 ? ` (${selectedCount})` : ""}</span>
              </button>
              <button
                type="button"
                className={`${styles.advancedFilterBtn} ${advancedFilterCount > 0 ? styles.hasFilter : ""}`}
                onClick={onOpenAdvancedFilter}
                aria-label="Mở bảng chọn bộ lọc nâng cao"
              >
                <Icon iconName="Filter" style={{ color: "#0078d4" }} />
                <span>Bộ lọc nâng cao</span>
                {advancedFilterCount > 0 && (
                  <span className={styles.filterCountBadge}>{advancedFilterCount}</span>
                )}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Active Filter Chips */}
      {hasActiveFilters && (
        <div className={styles.activeChipsRow}>
          <span className={styles.chipsLabel}>Đang lọc theo:</span>
          {activeChips.map((chip) => (
            <span key={chip.id} className={styles.chipTag}>
              {chip.label}
              {chip.onRemove && (
                <button
                  type="button"
                  className={styles.chipRemove}
                  onClick={chip.onRemove}
                  aria-label={`Xóa bộ lọc ${chip.id}`}
                >
                  <Icon iconName="Cancel" />
                </button>
              )}
            </span>
          ))}
          <button
            type="button"
            className={styles.clearAllChip}
            onClick={onResetFilters}
          >
            <Icon iconName="ClearFilter" /> Xóa tất cả bộ lọc
          </button>
        </div>
      )}
    </div>
  );
};

export default RmaFilter;

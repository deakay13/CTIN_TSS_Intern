import * as React from "react";
import { Icon } from "@fluentui/react";

import DateField from "@core/ui/DateField/DateField";
import DropdownField from "@core/ui/fields/DropdownField";
import Pager from "@core/ui/pager/Pager";
import SearchBox from "@core/ui/SearchBox/SearchBox";
import TabBar, { type TabItem } from "@core/ui/tabs/Tab";
import type { IDropdownOption } from "@core/models";
import type { TicketSeverity, TicketSource } from "@features/supportCore";

import type { IntakeRequestStatus } from "../../models/IIntakeRequest";
import styles from "./IntakeFilter.module.scss";

export interface IIntakeFilterProps {
  selectedStatus: IntakeRequestStatus | "All";
  onSelectStatus(status: IntakeRequestStatus | "All"): void;
  statusCounts: {
    all: number;
    new: number;
    inReview: number;
    confirmed: number;
    rejected: number;
    duplicate: number;
  };
  selectedSource: TicketSource | "All";
  onSelectSource(source: TicketSource | "All"): void;
  selectedLevel: string | "All";
  onSelectLevel(level: string | "All"): void;
  dateRange: [Date | null, Date | null];
  onDateRangeChange(range: [Date | null, Date | null]): void;
  searchKeyword: string;
  onSearchChange(keyword: string): void;
  onResetFilters(): void;
  currentPage: number;
  totalPages: number;
  totalItems: number;
  onPageChange(page: number): void;
  isMobile?: boolean;
}

const SOURCE_OPTIONS: IDropdownOption[] = [
  { value: "All", label: "Tất cả kênh tiếp nhận" },
  { value: "Email", label: "Email" },
  { value: "Hotline", label: "Hotline" },
  { value: "Chat", label: "Live Chat" },
  { value: "Teams", label: "MS Teams" },
  { value: "Zalo", label: "Zalo OA" },
  { value: "Portal", label: "Web Portal" },
];

const LEVEL_OPTIONS: IDropdownOption[] = [
  { value: "All", label: "Tất cả mức độ ưu tiên" },
  { value: "Critical", label: "Critical (Khẩn cấp)" },
  { value: "High", label: "High (Cao)" },
  { value: "Medium", label: "Medium (Trung bình)" },
  { value: "Low", label: "Low (Thấp)" },
];

export const IntakeFilter: React.FC<IIntakeFilterProps> = ({
  selectedStatus,
  onSelectStatus,
  statusCounts,
  selectedSource,
  onSelectSource,
  selectedLevel,
  onSelectLevel,
  dateRange,
  onDateRangeChange,
  searchKeyword,
  onSearchChange,
  onResetFilters,
  currentPage,
  totalPages,
  totalItems,
  onPageChange,
  isMobile = false,
}) => {
  const statusTabs: TabItem[] = React.useMemo(
    () => [
      { id: "All", label: `Tất cả (${statusCounts.all})` },
      { id: "New", label: `Yêu cầu mới (${statusCounts.new})` },
      { id: "InReview", label: `Đang xem xét (${statusCounts.inReview})` },
      { id: "Confirmed", label: `Đã tạo Ticket (${statusCounts.confirmed})` },
      { id: "Rejected", label: `Từ chối (${statusCounts.rejected})` },
      { id: "Duplicate", label: `Trùng lặp (${statusCounts.duplicate})` },
    ],
    [statusCounts],
  );

  const hasActiveFilter =
    selectedStatus !== "All" ||
    selectedSource !== "All" ||
    selectedLevel !== "All" ||
    !!searchKeyword ||
    !!dateRange[0] ||
    !!dateRange[1];

  return (
    <div className={`${styles.filterCard} ${isMobile ? styles.mobile : ""}`}>
      {/* 1. Dòng TabBar điều hướng 6 Trạng thái */}
      <div className={styles.tabHeaderRow}>
        <TabBar
          tabs={statusTabs}
          activeId={selectedStatus}
          onChange={(id) => onSelectStatus(id as IntakeRequestStatus | "All")}
        />
      </div>

      {/* 2. Dòng công cụ tìm kiếm và lọc dữ liệu */}
      <div className={styles.filterToolbar}>
        <div className={styles.searchCol}>
          <SearchBox
            value={searchKeyword}
            onChange={onSearchChange}
            placeholder="Tìm kiếm mã, từ khóa, email người gửi..."
          />
        </div>

        <div className={styles.selectCol}>
          <DropdownField
            label="Kênh tiếp nhận"
            options={SOURCE_OPTIONS}
            value={selectedSource}
            onChange={(val) => onSelectSource(val as TicketSource | "All")}
            placeholder="Kênh tiếp nhận"
          />
        </div>

        <div className={styles.selectCol}>
          <DropdownField
            label="Mức độ nghiêm trọng"
            options={LEVEL_OPTIONS}
            value={selectedLevel}
            onChange={(val) => onSelectLevel(val as string | "All")}
            placeholder="Mức độ nghiêm trọng"
          />
        </div>

        <div className={styles.dateCol}>
          <DateField
            label="Từ ngày"
            value={dateRange[0] ? dateRange[0].toISOString() : undefined}
            onChange={(val) => onDateRangeChange([val ? new Date(val) : null, dateRange[1]])}
          />
        </div>

        <div className={styles.dateCol}>
          <DateField
            label="Đến ngày"
            value={dateRange[1] ? dateRange[1].toISOString() : undefined}
            onChange={(val) => onDateRangeChange([dateRange[0], val ? new Date(val) : null])}
          />
        </div>
      </div>

      {/* 3. Dòng Thẻ lọc active kết hợp Bộ phân trang Pager cố định góc phải */}
      <div className={styles.secondaryRow}>
        <div className={styles.activeChipsRow}>
          {hasActiveFilter ? (
            <>
              <span className={styles.chipsLabel}>Đang lọc theo:</span>

              {selectedStatus !== "All" && (
                <span className={styles.chipTag}>
                  Trạng thái: <strong>{statusTabs.find((t) => t.id === selectedStatus)?.label.split(" (")[0]}</strong>
                  <button
                    type="button"
                    className={styles.chipRemove}
                    onClick={() => onSelectStatus("All")}
                    aria-label="Xóa lọc trạng thái"
                  >
                    <Icon iconName="Cancel" />
                  </button>
                </span>
              )}

              {selectedSource !== "All" && (
                <span className={styles.chipTag}>
                  Kênh: <strong>{SOURCE_OPTIONS.find((o) => o.value === selectedSource)?.label}</strong>
                  <button
                    type="button"
                    className={styles.chipRemove}
                    onClick={() => onSelectSource("All")}
                    aria-label="Xóa lọc kênh"
                  >
                    <Icon iconName="Cancel" />
                  </button>
                </span>
              )}

              {selectedLevel !== "All" && (
                <span className={styles.chipTag}>
                  Mức độ: <strong>{LEVEL_OPTIONS.find((o) => o.value === selectedLevel)?.label}</strong>
                  <button
                    type="button"
                    className={styles.chipRemove}
                    onClick={() => onSelectLevel("All")}
                    aria-label="Xóa lọc mức độ"
                  >
                    <Icon iconName="Cancel" />
                  </button>
                </span>
              )}

              {dateRange[0] && (
                <span className={styles.chipTag}>
                  Từ ngày: <strong>{dateRange[0].toLocaleDateString("vi-VN")}</strong>
                  <button
                    type="button"
                    className={styles.chipRemove}
                    onClick={() => onDateRangeChange([null, dateRange[1]])}
                    aria-label="Xóa lọc từ ngày"
                  >
                    <Icon iconName="Cancel" />
                  </button>
                </span>
              )}

              {dateRange[1] && (
                <span className={styles.chipTag}>
                  Đến ngày: <strong>{dateRange[1].toLocaleDateString("vi-VN")}</strong>
                  <button
                    type="button"
                    className={styles.chipRemove}
                    onClick={() => onDateRangeChange([dateRange[0], null])}
                    aria-label="Xóa lọc đến ngày"
                  >
                    <Icon iconName="Cancel" />
                  </button>
                </span>
              )}

              {searchKeyword && (
                <span className={styles.chipTag}>
                  Từ khóa: <strong>"{searchKeyword}"</strong>
                  <button
                    type="button"
                    className={styles.chipRemove}
                    onClick={() => onSearchChange("")}
                    aria-label="Xóa từ khóa tìm kiếm"
                  >
                    <Icon iconName="Cancel" />
                  </button>
                </span>
              )}

              <button
                type="button"
                className={styles.clearAllChip}
                onClick={onResetFilters}
              >
                <Icon iconName="ClearFilter" /> Xóa tất cả lọc
              </button>
            </>
          ) : (
            <span className={styles.chipsLabel}>
              Hiển thị tất cả <strong>{totalItems}</strong> yêu cầu tiếp nhận
            </span>
          )}
        </div>

        {/* Pager phân trang gọn gàng bên góc phải */}
        <div className={styles.toolbarPager}>
          <Pager
            currentPage={currentPage}
            totalPages={totalPages}
            onPrevious={() => onPageChange(Math.max(1, currentPage - 1))}
            onNext={() => onPageChange(Math.min(totalPages, currentPage + 1))}
            labelBuilder={(c, t) => `Trang ${c} / ${t}`}
          />
        </div>
      </div>
    </div>
  );
};

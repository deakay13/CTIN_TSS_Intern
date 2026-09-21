import * as React from "react";
import { Icon } from "@fluentui/react";
import DateField from "@core/ui/DateField/DateField";
import DropdownField from "@core/ui/fields/DropdownField";
import Pager from "@core/ui/pager/Pager";
import SearchBox from "@core/ui/SearchBox/SearchBox";
import { IntakeStatusTabs, type IIntakeStatusTabItem } from "./IntakeStatusTabs";
import type { IDropdownOption } from "@core/models";
import type { TicketSource } from "@features/supportCore";
import type { IntakeRequestFilterStatus } from "../../models/IIntakeRequest";
import styles from "./IntakeFilter.module.scss";

export interface IIntakeFilterProps {
  selectedStatus: IntakeRequestFilterStatus;
  onSelectStatus(status: IntakeRequestFilterStatus): void;
  statusCounts: {
    all: number;
    confirmedPending: number;
    ticketCreated: number;
    rejected: number;
    duplicate: number;
    excludedSender: number;
    needsInfo?: number;
    unreplied?: number;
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
];

const formatDateFieldValue = (date: Date | null): string | undefined => {
  if (!date || Number.isNaN(date.getTime())) return undefined;
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${day}/${month}/${date.getFullYear()}`;
};

const parseDateFieldValue = (value: string): Date | null => {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const date = new Date(Number(match[3]), Number(match[2]) - 1, Number(match[1]));
  return date.getFullYear() === Number(match[3])
    && date.getMonth() === Number(match[2]) - 1
    && date.getDate() === Number(match[1])
    ? date
    : null;
};

export const IntakeFilter: React.FC<IIntakeFilterProps> = ({
  selectedStatus, onSelectStatus, statusCounts,
  selectedSource, onSelectSource,
  selectedLevel, onSelectLevel,
  dateRange, onDateRangeChange,
  searchKeyword, onSearchChange, onResetFilters,
  currentPage, totalPages, totalItems, onPageChange,
  isMobile = false,
}) => {
  const statusTabs: IIntakeStatusTabItem[] = React.useMemo(() => [
    { id: "All", label: `Tất cả (${statusCounts.all})` },
    { id: "ConfirmedPending", label: `Đã xác nhận (${statusCounts.confirmedPending})` },
    { id: "TicketCreated", label: `Đã tạo Ticket (${statusCounts.ticketCreated})` },
    { id: "Unreplied", label: `Chưa phản hồi Email (${statusCounts.unreplied ?? 0})` },
    { id: "ExcludedSender", label: `Email không tiếp nhận (${statusCounts.excludedSender})`, iconName: "Blocked2" },
    { id: "Rejected", label: `Từ chối (${statusCounts.rejected})` },
    { id: "Duplicate", label: `Trùng lặp (${statusCounts.duplicate})` },
  ], [statusCounts]);

  const hasActiveFilter = selectedStatus !== "All" || selectedSource !== "All" || selectedLevel !== "All" || dateRange[0] !== null || dateRange[1] !== null || searchKeyword.trim() !== "";

  return (
    <div className={`${styles.filterCard} ${isMobile ? styles.mobile : ""}`}>
      <div className={styles.tabHeaderRow}>
        <IntakeStatusTabs activeId={selectedStatus} tabs={statusTabs} onChange={(tabId: string) => onSelectStatus(tabId as IntakeRequestFilterStatus)} />
      </div>

      <div className={styles.filterToolbar}>
        <div className={styles.searchCol}>
          <SearchBox value={searchKeyword} onChange={onSearchChange} placeholder="Tìm kiếm mã, người gửi, tiêu đề, email..." />
        </div>
        <div className={styles.selectCol}>
          <DropdownField options={SOURCE_OPTIONS} value={selectedSource} onChange={(v) => onSelectSource(v as TicketSource | "All")} placeholder="Tất cả kênh tiếp nhận" />
        </div>
        <div className={`${styles.dateCol} ${styles.dateFromCol}`}>
          <DateField label="Từ ngày" value={formatDateFieldValue(dateRange[0])} onChange={(value) => onDateRangeChange([parseDateFieldValue(value), dateRange[1]])} />
        </div>
        <div className={`${styles.dateCol} ${styles.dateToCol}`}>
          <DateField label="Đến ngày" value={formatDateFieldValue(dateRange[1])} onChange={(value) => onDateRangeChange([dateRange[0], parseDateFieldValue(value)])} />
        </div>
      </div>

      {/* Active Filter Chips & Pager */}
      <div className={styles.secondaryRow}>
        <div className={styles.activeChipsRow}>
          {hasActiveFilter ? (
            <>
              <span className={styles.chipsLabel}>Đang lọc:</span>
              {selectedStatus !== "All" && (
                <span className={styles.chipTag}>
                  Trạng thái: <strong>{statusTabs.find((tab) => tab.id === selectedStatus)?.label.split(" (")[0]}</strong>
                  <button type="button" className={styles.chipRemove} onClick={() => onSelectStatus("All")} aria-label="Xóa lọc trạng thái"><Icon iconName="Cancel" /></button>
                </span>
              )}
              {selectedSource !== "All" && (
                <span className={styles.chipTag}>
                  Kênh: <strong>{SOURCE_OPTIONS.find((option) => option.value === selectedSource)?.label}</strong>
                  <button type="button" className={styles.chipRemove} onClick={() => onSelectSource("All")} aria-label="Xóa lọc kênh"><Icon iconName="Cancel" /></button>
                </span>
              )}
              {selectedLevel !== "All" && (
                <span className={styles.chipTag}>
                  Mức độ: <strong>{selectedLevel}</strong>
                  <button type="button" className={styles.chipRemove} onClick={() => onSelectLevel("All")} aria-label="Xóa lọc mức độ"><Icon iconName="Cancel" /></button>
                </span>
              )}
              {dateRange[0] && (
                <span className={styles.chipTag}>
                  Từ ngày: <strong>{dateRange[0].toLocaleDateString("vi-VN")}</strong>
                  <button type="button" className={styles.chipRemove} onClick={() => onDateRangeChange([null, dateRange[1]])} aria-label="Xóa lọc từ ngày"><Icon iconName="Cancel" /></button>
                </span>
              )}
              {dateRange[1] && (
                <span className={styles.chipTag}>
                  Đến ngày: <strong>{dateRange[1].toLocaleDateString("vi-VN")}</strong>
                  <button type="button" className={styles.chipRemove} onClick={() => onDateRangeChange([dateRange[0], null])} aria-label="Xóa lọc đến ngày"><Icon iconName="Cancel" /></button>
                </span>
              )}
              {searchKeyword && (
                <span className={styles.chipTag}>
                  Từ khóa: <strong>"{searchKeyword}"</strong>
                  <button type="button" className={styles.chipRemove} onClick={() => onSearchChange("")} aria-label="Xóa từ khóa tìm kiếm"><Icon iconName="Cancel" /></button>
                </span>
              )}
              <button type="button" className={styles.clearAllChip} onClick={onResetFilters}><Icon iconName="ClearFilter" /> Xóa tất cả lọc</button>
            </>
          ) : (
            <span className={styles.chipsLabel}>Hiển thị tất cả <strong>{totalItems}</strong> yêu cầu tiếp nhận</span>
          )}
        </div>

        <div className={styles.toolbarPager}>
          <Pager currentPage={currentPage} totalPages={totalPages} onPrevious={() => onPageChange(Math.max(1, currentPage - 1))} onNext={() => onPageChange(Math.min(totalPages, currentPage + 1))} labelBuilder={(c, t) => `Trang ${c} / ${t}`} />
        </div>
      </div>
    </div>
  );
};

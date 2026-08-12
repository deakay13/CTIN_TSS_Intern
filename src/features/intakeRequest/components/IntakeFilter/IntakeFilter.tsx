import * as React from "react";
import { Icon } from "@fluentui/react";
import DateField from "@core/ui/DateField/DateField";
import DropdownField from "@core/ui/fields/DropdownField";
import Pager from "@core/ui/pager/Pager";
import SearchBox from "@core/ui/SearchBox/SearchBox";
import TabBar, { type TabItem } from "@core/ui/tabs/Tab";
import type { IDropdownOption } from "@core/models";
import type { TicketSource } from "@features/supportCore";
import type { IntakeRequestStatus } from "../../models/IIntakeRequest";
import styles from "./IntakeFilter.module.scss";

export interface IIntakeFilterProps {
  selectedStatus: IntakeRequestStatus | "All";
  onSelectStatus(status: IntakeRequestStatus | "All"): void;
  statusCounts: { all: number; new: number; inReview: number; confirmed: number; rejected: number; duplicate: number };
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
  { value: "Hotline", label: "Cuộc gọi hotline" },
  { value: "Email", label: "Email" },
];

export const IntakeFilter: React.FC<IIntakeFilterProps> = ({
  selectedStatus, onSelectStatus, statusCounts,
  selectedSource, onSelectSource,
  dateRange, onDateRangeChange,
  searchKeyword, onSearchChange, onResetFilters,
  currentPage, totalPages, totalItems, onPageChange,
  isMobile = false,
}) => {
  const statusTabs: TabItem[] = React.useMemo(() => [
    { id: "All", label: `Tất cả (${statusCounts.all})` },
    { id: "New", label: `Yêu cầu mới (${statusCounts.new})` },
    { id: "InReview", label: `Đang xem xét (${statusCounts.inReview})` },
    { id: "Confirmed", label: `Đã tạo Ticket (${statusCounts.confirmed})` },
    { id: "Rejected", label: `Từ chối (${statusCounts.rejected})` },
    { id: "Duplicate", label: `Trùng lặp (${statusCounts.duplicate})` },
  ], [statusCounts]);

  const hasActiveFilter = selectedStatus !== "All" || selectedSource !== "All" || dateRange[0] !== null || dateRange[1] !== null || searchKeyword.trim() !== "";

  return (
    <div className={styles.filterCard}>
      <div className={styles.tabHeaderRow}>
        <TabBar activeId={selectedStatus} tabs={statusTabs} onChange={(tabId: string) => onSelectStatus(tabId as any)} />
      </div>

      <div className={styles.filterToolbar}>
        <div className={styles.searchCol}>
          <SearchBox value={searchKeyword} onChange={onSearchChange} placeholder="Tìm theo mã, người gửi, tiêu đề..." />
        </div>
        <div className={styles.selectCol}>
          <DropdownField label="" options={SOURCE_OPTIONS} value={selectedSource} onChange={(v) => onSelectSource(v as any)} placeholder="Kênh tiếp nhận" />
        </div>
        <div className={styles.dateCol}>
          <DateField label="" value={dateRange[0] ? dateRange[0].toISOString().slice(0, 10) : ""} onChange={(str) => onDateRangeChange([str ? new Date(str) : null, dateRange[1]])} />
        </div>
        <div className={styles.dateCol}>
          <DateField label="" value={dateRange[1] ? dateRange[1].toISOString().slice(0, 10) : ""} onChange={(str) => onDateRangeChange([dateRange[0], str ? new Date(str) : null])} />
        </div>
      </div>

      {/* Active Filter Chips & Pager */}
      <div className={styles.activeChipsRow}>
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap", flex: 1 }}>
          {hasActiveFilter ? (
            <>
              <span className={styles.chipsLabel}>Đang lọc:</span>
              {selectedStatus !== "All" && (
                <span className={styles.chipTag}>Trạng thái: <strong>{selectedStatus}</strong> <button type="button" className={styles.chipRemove} onClick={() => onSelectStatus("All")}><Icon iconName="Cancel" /></button></span>
              )}
              {selectedSource !== "All" && (
                <span className={styles.chipTag}>Kênh: <strong>{selectedSource}</strong> <button type="button" className={styles.chipRemove} onClick={() => onSelectSource("All")}><Icon iconName="Cancel" /></button></span>
              )}
              {searchKeyword && (
                <span className={styles.chipTag}>Từ khóa: <strong>"{searchKeyword}"</strong> <button type="button" className={styles.chipRemove} onClick={() => onSearchChange("")}><Icon iconName="Cancel" /></button></span>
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

import * as React from "react";
import { Icon } from "@fluentui/react";

import DropdownField from "@core/ui/fields/DropdownField";
import Pager from "@core/ui/pager/Pager";
import SearchBox from "@core/ui/SearchBox/SearchBox";
import TabBar, { type TabItem } from "@core/ui/tabs/Tab";
import type { IDropdownOption } from "@core/models";
import type { TicketSeverity, TicketSource } from "@features/supportCore";

import type { IntakeRequestStatus } from "../../models/IIntakeRequest";
import styles from "./TicketIntakeFilter.module.scss";

export interface ITicketIntakeFilterProps {
  selectedStatus: IntakeRequestStatus | "All";
  onSelectStatus(status: IntakeRequestStatus | "All"): void;
  statusCounts: { all: number; new: number; acknowledged: number; completed: number };
  selectedSource: TicketSource | "All";
  onSelectSource(source: TicketSource | "All"): void;
  selectedSeverity: TicketSeverity | "All";
  onSelectSeverity(severity: TicketSeverity | "All"): void;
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

const SEVERITY_OPTIONS: IDropdownOption[] = [
  { value: "All", label: "Tất cả mức độ ưu tiên" },
  { value: "Critical", label: "Khẩn cấp (Critical)" },
  { value: "High", label: "Cao (High)" },
  { value: "Medium", label: "Trung bình (Medium)" },
  { value: "Low", label: "Thấp (Low)" },
];

export const TicketIntakeFilter: React.FC<ITicketIntakeFilterProps> = ({
  selectedStatus,
  onSelectStatus,
  statusCounts,
  selectedSource,
  onSelectSource,
  selectedSeverity,
  onSelectSeverity,
  searchKeyword,
  onSearchChange,
  onResetFilters,
  currentPage,
  totalPages,
  totalItems,
  onPageChange,
  isMobile,
}) => {
  const hasActiveFilter =
    selectedStatus !== "All" ||
    selectedSource !== "All" ||
    selectedSeverity !== "All" ||
    searchKeyword.trim().length > 0;

  const statusTabs: TabItem[] = [
    { id: "All", label: `Tất cả (${statusCounts.all})` },
    { id: "New", label: `Yêu cầu mới (${statusCounts.new})` },
    { id: "Acknowledged", label: `Đã xác nhận (${statusCounts.acknowledged})` },
    { id: "Completed", label: `Đã hoàn tất (${statusCounts.completed})` },
  ];

  return (
    <div className={`${styles.filterCard} ${isMobile ? styles.mobile : ""}`}>
      {/* 1. Hàng TabBar từ src/core/ui/tabs/Tab.tsx */}
      <div className={styles.tabHeaderRow}>
        <TabBar
          tabs={statusTabs}
          activeId={selectedStatus}
          onChange={(id) => onSelectStatus(id as IntakeRequestStatus | "All")}
        />
      </div>

      {/* 2. Thanh bộ lọc Tìm kiếm & Dropdowns */}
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
            value={selectedSource}
            options={SOURCE_OPTIONS}
            onChange={(val) => onSelectSource((val as TicketSource | "All") || "All")}
            placeholder="Tất cả kênh tiếp nhận"
          />
        </div>

        <div className={styles.selectCol}>
          <DropdownField
            label="Mức độ ưu tiên"
            value={selectedSeverity}
            options={SEVERITY_OPTIONS}
            onChange={(val) => onSelectSeverity((val as TicketSeverity | "All") || "All")}
            placeholder="Tất cả mức độ ưu tiên"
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

              {selectedSeverity !== "All" && (
                <span className={styles.chipTag}>
                  Mức độ: <strong>{SEVERITY_OPTIONS.find((o) => o.value === selectedSeverity)?.label}</strong>
                  <button
                    type="button"
                    className={styles.chipRemove}
                    onClick={() => onSelectSeverity("All")}
                    aria-label="Xóa lọc mức độ"
                  >
                    <Icon iconName="Cancel" />
                  </button>
                </span>
              )}

              {searchKeyword.trim().length > 0 && (
                <span className={styles.chipTag}>
                  Từ khóa: <strong>"{searchKeyword}"</strong>
                  <button
                    type="button"
                    className={styles.chipRemove}
                    onClick={() => onSearchChange("")}
                    aria-label="Xóa lọc từ khóa"
                  >
                    <Icon iconName="Cancel" />
                  </button>
                </span>
              )}

              <button
                type="button"
                className={styles.clearAllChip}
                onClick={onResetFilters}
                title="Xóa tất cả bộ lọc"
              >
                <Icon iconName="FilterClear" />
                <span>Xóa tất cả</span>
              </button>
            </>
          ) : (
            <span className={styles.chipsLabel}>Hiển thị tất cả {totalItems} yêu cầu tiếp nhận</span>
          )}
        </div>

        {/* Core UI Pager luôn hiển thị cố định ở góc phải thanh Filter Card */}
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

import * as React from "react";
import { ActionButton } from "@core/ui/buttons";
import { DropdownField } from "@core/ui/fields";
import { SearchBox } from "@core/ui/SearchBox";
import type { IDropdownOption } from "@core/models";
import styles from "../../styles/FormTemplateCatalog.module.scss";

export interface IFormTemplateCatalogFilterProps {
  search: string;
  onSearch(value: string): void;
  selectedAction: string;
  onSelectAction(action: string): void;
  selectedScope: string;
  onSelectScope(scope: string): void;
  selectedStatus: string;
  onSelectStatus(status: string): void;
  onClearFilters(): void;
}

const actionFilterOptions: IDropdownOption[] = [
  { value: "ALL", label: "Tất cả giai đoạn" },
  { value: "Create", label: "Tạo mới" },
  { value: "Update", label: "Cập nhật" },
  { value: "Close", label: "Đóng yêu cầu" },
  { value: "Escalate", label: "Chuyển cấp" },
  { value: "Reopen", label: "Mở lại" },
  { value: "Cancel", label: "Hủy yêu cầu" },
];

const scopeFilterOptions: IDropdownOption[] = [
  { value: "ALL", label: "Tất cả phạm vi" },
  { value: "Default", label: "Mặc định hệ thống" },
  { value: "Project", label: "Dự án" },
  { value: "Customer", label: "Khách hàng" },
  { value: "TicketType", label: "Loại yêu cầu" },
  { value: "Severity", label: "Mức độ sự cố" },
  { value: "Status", label: "Trạng thái" },
];

const statusFilterOptions: IDropdownOption[] = [
  { value: "ALL", label: "Tất cả trạng thái" },
  { value: "Draft", label: "Bản nháp" },
  { value: "Published", label: "Đã phát hành" },
  { value: "Archived", label: "Đã lưu trữ" },
];

export const FormTemplateCatalogFilter: React.FC<IFormTemplateCatalogFilterProps> = ({
  search,
  onSearch,
  selectedAction,
  onSelectAction,
  selectedScope,
  onSelectScope,
  selectedStatus,
  onSelectStatus,
  onClearFilters,
}) => (
  <div className={styles.toolbar}>
    <div className={styles.filterField} role="search" aria-label="Tìm kiếm biểu mẫu">
      <SearchBox
        placeholder="Tìm kiếm biểu mẫu..."
        value={search}
        onChange={onSearch}
      />
    </div>
    <div className={styles.quickFilterControls} role="group" aria-label="Bộ lọc nhanh">
      <div className={styles.filterItem}>
        <DropdownField
          label="Giai đoạn xử lý"
          placeholder="Tất cả giai đoạn"
          value={selectedAction}
          options={actionFilterOptions}
          onChange={onSelectAction}
        />
      </div>
      <div className={styles.filterItem}>
        <DropdownField
          label="Phạm vi"
          placeholder="Tất cả phạm vi"
          value={selectedScope}
          options={scopeFilterOptions}
          onChange={onSelectScope}
        />
      </div>
      <div className={styles.filterItem}>
        <DropdownField
          label="Trạng thái"
          placeholder="Tất cả trạng thái"
          value={selectedStatus}
          options={statusFilterOptions}
          onChange={onSelectStatus}
        />
      </div>
      <ActionButton
        aria-label="Xóa bộ lọc"
        className={styles.quickFilterButton}
        iconName="ClearFilter"
        label="Xóa bộ lọc"
        onClick={onClearFilters}
        variant="ghost"
      />
    </div>
  </div>
);

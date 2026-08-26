import * as React from "react";
import { DefaultButton, Dropdown, type IDropdownOption } from "@fluentui/react";
import { SearchBox } from "@core/ui/SearchBox";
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
  { key: "ALL", text: "Tất cả giai đoạn" },
  { key: "Create", text: "Tạo mới" },
  { key: "Update", text: "Cập nhật" },
  { key: "Close", text: "Đóng yêu cầu" },
  { key: "Escalate", text: "Chuyển cấp" },
  { key: "Reopen", text: "Mở lại" },
  { key: "Cancel", text: "Hủy yêu cầu" },
];

const scopeFilterOptions: IDropdownOption[] = [
  { key: "ALL", text: "Tất cả phạm vi" },
  { key: "Default", text: "Mặc định hệ thống" },
  { key: "Project", text: "Dự án" },
  { key: "Customer", text: "Khách hàng" },
  { key: "TicketType", text: "Loại yêu cầu" },
  { key: "Severity", text: "Mức độ sự cố" },
  { key: "Status", text: "Trạng thái" },
];

const statusFilterOptions: IDropdownOption[] = [
  { key: "ALL", text: "Tất cả trạng thái" },
  { key: "Draft", text: "Bản nháp" },
  { key: "Published", text: "Đã phát hành" },
  { key: "Archived", text: "Đã lưu trữ" },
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
  <div className={styles.filterRow}>
    <div className={styles.searchBoxWrapper} role="search" aria-label="Tìm kiếm biểu mẫu">
      <SearchBox placeholder="Tìm kiếm biểu mẫu..." value={search} onChange={onSearch} />
    </div>
    <div className={styles.filterItem}>
      <Dropdown
        label="Giai đoạn xử lý"
        options={actionFilterOptions}
        selectedKey={selectedAction}
        onChange={(_event, option) => option && onSelectAction(String(option.key))}
      />
    </div>
    <div className={styles.filterItem}>
      <Dropdown
        label="Phạm vi"
        options={scopeFilterOptions}
        selectedKey={selectedScope}
        onChange={(_event, option) => option && onSelectScope(String(option.key))}
      />
    </div>
    <div className={styles.filterItem}>
      <Dropdown
        label="Trạng thái"
        options={statusFilterOptions}
        selectedKey={selectedStatus}
        onChange={(_event, option) => option && onSelectStatus(String(option.key))}
      />
    </div>
    <div className={styles.filterAction}>
      <DefaultButton
        text="Xóa bộ lọc"
        iconProps={{ iconName: "ClearFilter" }}
        onClick={onClearFilters}
      />
    </div>
  </div>
);

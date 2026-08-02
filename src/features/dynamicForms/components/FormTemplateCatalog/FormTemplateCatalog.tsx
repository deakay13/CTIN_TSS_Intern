import * as React from "react";
import {
  DefaultButton,
  Dropdown,
  type IDropdownOption,
  PrimaryButton,
} from "@fluentui/react";
import { SearchBox } from "@core/ui/SearchBox";
import { PageState } from "@core/ui/page/PageState";
import type { IFormTemplateVersion } from "../../models/formTemplate";
import styles from "./FormTemplateCatalog.module.scss";
import mainStyles from "../DynamicForms.module.scss";
import { FrmManagementLayout } from "../FrmManagementLayout/FrmManagementLayout";
import { FormTemplateCatalogResults } from "./FormTemplateCatalogResults";

export interface IFormTemplateCatalogProps {
  templates: readonly IFormTemplateVersion[];
  search: string;
  onSearch(value: string): void;
  onOpen(template: IFormTemplateVersion): void;
  onAdd(): void;
  onEmailTemplates(): void;
}

const actionFilterOptions: IDropdownOption[] = [
  { key: "ALL", text: "Tất cả thao tác" },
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

export const FormTemplateCatalog: React.FC<IFormTemplateCatalogProps> = ({
  templates,
  search,
  onSearch,
  onOpen,
  onAdd,
  onEmailTemplates,
}) => {
  const [selectedAction, setSelectedAction] = React.useState("ALL");
  const [selectedScope, setSelectedScope] = React.useState("ALL");
  const [selectedStatus, setSelectedStatus] = React.useState("ALL");

  const filteredTemplates = templates.filter((template) => {
    if (selectedAction !== "ALL" && template.action !== selectedAction) return false;
    if (selectedScope !== "ALL" && template.scope.type !== selectedScope) return false;
    return selectedStatus === "ALL" || template.status === selectedStatus;
  });
  const hasActiveFilters = search.trim()
    || selectedAction !== "ALL"
    || selectedScope !== "ALL"
    || selectedStatus !== "ALL";

  const clearFilters = (): void => {
    setSelectedAction("ALL");
    setSelectedScope("ALL");
    setSelectedStatus("ALL");
    onSearch("");
  };

  return (
    <FrmManagementLayout
      activeArea="templates"
      onTemplates={() => undefined}
      onEmailTemplates={onEmailTemplates}
    >
      <section aria-labelledby="frm-template-catalog-title">
        <div className={mainStyles.header}>
          <div>
            <h1 id="frm-template-catalog-title">Mẫu biểu mẫu</h1>
            <p>Quản lý và kiểm soát các mẫu biểu mẫu được sử dụng trong hệ thống.</p>
          </div>
          <div className={mainStyles.desktopOnly}>
            <PrimaryButton
              text="Thêm mẫu biểu mẫu"
              iconProps={{ iconName: "Add" }}
              onClick={onAdd}
            />
          </div>
        </div>

        <div className={styles.catalogCard}>
          <div className={styles.filterRow}>
            <div className={styles.searchBoxWrapper} role="search" aria-label="Tìm kiếm mẫu biểu mẫu">
              <SearchBox placeholder="Tìm kiếm template..." value={search} onChange={onSearch} />
            </div>
            <div className={styles.filterItem}>
              <Dropdown
                label="Hành động"
                options={actionFilterOptions}
                selectedKey={selectedAction}
                onChange={(_event, option) => option && setSelectedAction(String(option.key))}
              />
            </div>
            <div className={styles.filterItem}>
              <Dropdown
                label="Phạm vi"
                options={scopeFilterOptions}
                selectedKey={selectedScope}
                onChange={(_event, option) => option && setSelectedScope(String(option.key))}
              />
            </div>
            <div className={styles.filterItem}>
              <Dropdown
                label="Trạng thái"
                options={statusFilterOptions}
                selectedKey={selectedStatus}
                onChange={(_event, option) => option && setSelectedStatus(String(option.key))}
              />
            </div>
            <div className={styles.filterAction}>
              <DefaultButton
                text="Xóa bộ lọc"
                iconProps={{ iconName: "ClearFilter" }}
                onClick={clearFilters}
              />
            </div>
          </div>

          {filteredTemplates.length === 0 ? (
            <PageState
              kind="empty"
              message={hasActiveFilters
                ? "Không tìm thấy mẫu biểu mẫu phù hợp với từ khóa hoặc bộ lọc."
                : "Chưa có mẫu biểu mẫu. Tạo bản nháp đầu tiên để bắt đầu."}
            />
          ) : (
            <FormTemplateCatalogResults templates={filteredTemplates} onOpen={onOpen} />
          )}
        </div>
        <div className={mainStyles.mobileOnly}>
          <PrimaryButton text="Thêm mẫu biểu mẫu" onClick={onAdd} />
        </div>
      </section>
    </FrmManagementLayout>
  );
};

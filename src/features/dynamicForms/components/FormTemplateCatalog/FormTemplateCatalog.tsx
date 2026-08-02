import * as React from "react";
import {
  DefaultButton,
  Dropdown,
  IconButton,
  type IDropdownOption,
  PrimaryButton,
} from "@fluentui/react";
import { SearchBox } from "@core/ui/SearchBox";
import { PageState } from "@core/ui/page/PageState";
import type { IFormTemplateVersion } from "../../models/formTemplate";
import styles from "./FormTemplateCatalog.module.scss";
import mainStyles from "../DynamicForms.module.scss";
import { FrmManagementLayout } from "../FrmManagementLayout/FrmManagementLayout";
import {
  getFormActionLabel,
  getFormScopeLabel,
  getTemplateStatusLabel,
} from "../frmUiLabels";

export interface IFormTemplateCatalogProps {
  templates: readonly IFormTemplateVersion[];
  search: string;
  onSearch(value: string): void;
  onOpen(template: IFormTemplateVersion): void;
  onAdd(): void;
  onEmailTemplates(): void;
}

const getStatusClassName = (
  status: IFormTemplateVersion["status"],
): string => {
  switch (status) {
    case "Published":
      return `${styles.status} ${styles.statusPublished}`;
    case "Archived":
      return `${styles.status} ${styles.statusArchived}`;
    default:
      return `${styles.status} ${styles.statusDraft}`;
  }
};

const ACTION_FILTER_OPTIONS: IDropdownOption[] = [
  { key: "ALL", text: "Tất cả thao tác" },
  { key: "Create", text: "Tạo mới" },
  { key: "Update", text: "Cập nhật" },
  { key: "Close", text: "Đóng yêu cầu" },
  { key: "Escalate", text: "Chuyển cấp" },
  { key: "Reopen", text: "Mở lại" },
  { key: "Cancel", text: "Hủy yêu cầu" },
];

const SCOPE_FILTER_OPTIONS: IDropdownOption[] = [
  { key: "ALL", text: "Tất cả phạm vi" },
  { key: "Default", text: "Mặc định hệ thống" },
  { key: "Project", text: "Dự án" },
  { key: "Customer", text: "Khách hàng" },
  { key: "TicketType", text: "Loại yêu cầu" },
  { key: "Severity", text: "Mức độ sự cố" },
  { key: "Status", text: "Trạng thái" },
];

const STATUS_FILTER_OPTIONS: IDropdownOption[] = [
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
  const [selectedAction, setSelectedAction] = React.useState<string>("ALL");
  const [selectedScope, setSelectedScope] = React.useState<string>("ALL");
  const [selectedStatus, setSelectedStatus] = React.useState<string>("ALL");

  const filteredTemplates = templates.filter((template) => {
    if (selectedAction !== "ALL" && template.action !== selectedAction) return false;
    if (selectedScope !== "ALL" && template.scope.type !== selectedScope) return false;
    if (selectedStatus !== "ALL" && template.status !== selectedStatus) return false;
    return true;
  });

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
                options={ACTION_FILTER_OPTIONS}
                selectedKey={selectedAction}
                onChange={(_e, option) => option && setSelectedAction(String(option.key))}
              />
            </div>
            <div className={styles.filterItem}>
              <Dropdown
                label="Phạm vi"
                options={SCOPE_FILTER_OPTIONS}
                selectedKey={selectedScope}
                onChange={(_e, option) => option && setSelectedScope(String(option.key))}
              />
            </div>
            <div className={styles.filterItem}>
              <Dropdown
                label="Trạng thái"
                options={STATUS_FILTER_OPTIONS}
                selectedKey={selectedStatus}
                onChange={(_e, option) => option && setSelectedStatus(String(option.key))}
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
              message={search.trim() || selectedAction !== "ALL" || selectedScope !== "ALL" || selectedStatus !== "ALL"
                ? "Không tìm thấy mẫu biểu mẫu phù hợp với từ khóa hoặc bộ lọc."
                : "Chưa có mẫu biểu mẫu. Tạo bản nháp đầu tiên để bắt đầu."}
            />
          ) : (
            <>
              <div className={`${styles.tableWrapper} ${styles.desktopTableOnly}`}>
              <table className={styles.table}>
                <caption className={mainStyles.visuallyHidden}>
                  Danh sách mẫu biểu mẫu
                </caption>
                <thead>
                  <tr>
                    <th scope="col" style={{ width: "35%" }}>Mã / Thao tác</th>
                    <th scope="col" style={{ width: "35%" }}>Phạm vi · Phiên bản</th>
                    <th scope="col" style={{ width: "20%" }}>Trạng thái</th>
                    <th scope="col" style={{ width: "10%", textAlign: "center" }}>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTemplates.map((template) => (
                    <tr key={`${template.templateCode}-${template.version}`}>
                      <td>
                        <button
                          type="button"
                          className={mainStyles.templateRowButton}
                          aria-label={`Mở mẫu ${template.templateCode} phiên bản ${template.version}`}
                          onClick={() => onOpen(template)}
                        >
                          {template.templateCode} · {getFormActionLabel(template.action)}
                        </button>
                      </td>
                      <td>
                        {getFormScopeLabel(template.scope.type)}
                        {template.scope.valueKey ? `: ${template.scope.valueKey}` : ""}
                        {" · "}v{template.version}
                      </td>
                      <td>
                        <span className={getStatusClassName(template.status)}>
                          {getTemplateStatusLabel(template.status)}
                        </span>
                      </td>
                      <td style={{ textAlign: "center" }}>
                        <IconButton
                          iconProps={{ iconName: "More" }}
                          ariaLabel={`Thao tác khác cho mẫu ${template.templateCode}`}
                          menuProps={{
                            items: [
                              {
                                key: "open",
                                text: template.status === "Draft" ? "Mở bản nháp" : "Xem mẫu",
                                iconProps: { iconName: "Edit" },
                                onClick: () => onOpen(template),
                              },
                            ],
                          }}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
              <div className={styles.mobileCardList}>
              {filteredTemplates.map((template) => (
                <article
                  className={styles.templateMobileCard}
                  key={`${template.templateCode}-${template.version}`}
                >
                  <div className={styles.mobileCardHeader}>
                    <span className={mainStyles.templateMobileLabel}>Mã / Thao tác</span>
                    <IconButton
                      iconProps={{ iconName: "More" }}
                      ariaLabel={`Thao tác khác cho mẫu ${template.templateCode}`}
                      menuProps={{
                        items: [
                          {
                            key: "open",
                            text: template.status === "Draft" ? "Mở bản nháp" : "Xem mẫu",
                            iconProps: { iconName: "Edit" },
                            onClick: () => onOpen(template),
                          },
                        ],
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    className={mainStyles.templateRowButton}
                    aria-label={`Mở mẫu ${template.templateCode} phiên bản ${template.version}`}
                    onClick={() => onOpen(template)}
                  >
                    {template.templateCode} · {getFormActionLabel(template.action)}
                  </button>
                  <div>
                    <span className={mainStyles.templateMobileLabel}>Phạm vi · Phiên bản</span>
                    <span>
                      {getFormScopeLabel(template.scope.type)}
                      {template.scope.valueKey ? `: ${template.scope.valueKey}` : ""}
                      {" · "}v{template.version}
                    </span>
                  </div>
                  <div>
                    <span className={mainStyles.templateMobileLabel}>Trạng thái</span>
                    <span className={getStatusClassName(template.status)}>
                      {getTemplateStatusLabel(template.status)}
                    </span>
                  </div>
                </article>
              ))}
              </div>
            </>
          )}
        </div>
        <div className={mainStyles.mobileOnly}>
          <PrimaryButton text="Thêm mẫu biểu mẫu" onClick={onAdd} />
        </div>
      </section>
    </FrmManagementLayout>
  );
};

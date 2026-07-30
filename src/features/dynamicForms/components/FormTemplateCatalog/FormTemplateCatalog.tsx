import * as React from "react";
import { PrimaryButton } from "@fluentui/react";
import { SearchBox } from "@core/ui/SearchBox";
import { PageState } from "@core/ui/page/PageState";
import type { IFormTemplateVersion } from "../../models/formTemplate";
import styles from "../DynamicForms.module.scss";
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

export const FormTemplateCatalog: React.FC<IFormTemplateCatalogProps> = ({
  templates,
  search,
  onSearch,
  onOpen,
  onAdd,
  onEmailTemplates,
}) => (
  <FrmManagementLayout
    activeArea="templates"
    onTemplates={() => undefined}
    onEmailTemplates={onEmailTemplates}
  >
    <section aria-labelledby="frm-template-catalog-title">
      <div className={styles.header}>
        <h1 id="frm-template-catalog-title">Mẫu biểu mẫu</h1>
        <div className={styles.desktopOnly}>
          <PrimaryButton text="Thêm mẫu biểu mẫu" onClick={onAdd} />
        </div>
      </div>
      <div className={styles.toolbar} role="search" aria-label="Tìm kiếm mẫu biểu mẫu">
        <SearchBox placeholder="Tìm kiếm" value={search} onChange={onSearch} />
      </div>
      {templates.length === 0 ? (
        <PageState
          kind="empty"
          message={search.trim()
            ? "Không tìm thấy mẫu biểu mẫu phù hợp với từ khóa."
            : "Chưa có mẫu biểu mẫu. Tạo bản nháp đầu tiên để bắt đầu."}
        />
      ) : (
        <>
          <div className={styles.templateTableWrapper}>
            <table className={styles.templateTable}>
              <caption className={styles.visuallyHidden}>
                Danh sách mẫu biểu mẫu
              </caption>
              <thead>
                <tr>
                  <th scope="col">Mã / Thao tác</th>
                  <th scope="col">Phạm vi · Phiên bản</th>
                  <th scope="col">Trạng thái</th>
                </tr>
              </thead>
              <tbody>
                {templates.map((template) => (
                  <tr key={`${template.templateCode}-${template.version}`}>
                    <td>
                      <button
                        type="button"
                        className={styles.templateRowButton}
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className={styles.templateMobileList}>
            {templates.map((template) => (
              <article
                className={styles.templateMobileCard}
                key={`${template.templateCode}-${template.version}`}
              >
                <div>
                  <span className={styles.templateMobileLabel}>Mã / Thao tác</span>
                  <button
                    type="button"
                    className={styles.templateRowButton}
                    aria-label={`Mở mẫu ${template.templateCode} phiên bản ${template.version}`}
                    onClick={() => onOpen(template)}
                  >
                    {template.templateCode} · {getFormActionLabel(template.action)}
                  </button>
                </div>
                <div>
                  <span className={styles.templateMobileLabel}>Phạm vi · Phiên bản</span>
                  <span>
                    {getFormScopeLabel(template.scope.type)}
                    {template.scope.valueKey ? `: ${template.scope.valueKey}` : ""}
                    {" · "}v{template.version}
                  </span>
                </div>
                <div>
                  <span className={styles.templateMobileLabel}>Trạng thái</span>
                  <span className={getStatusClassName(template.status)}>
                    {getTemplateStatusLabel(template.status)}
                  </span>
                </div>
              </article>
            ))}
          </div>
        </>
      )}
      <div className={styles.mobileOnly}>
        <PrimaryButton text="Thêm mẫu biểu mẫu" onClick={onAdd} />
      </div>
    </section>
  </FrmManagementLayout>
);

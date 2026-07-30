import * as React from "react";
import {
  DefaultButton,
  PrimaryButton,
  SearchBox,
} from "@fluentui/react";
import type { IFormTemplateVersion } from "../../models/formTemplate";
import styles from "../DynamicForms.module.scss";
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

export const FormTemplateCatalog: React.FC<IFormTemplateCatalogProps> = ({
  templates,
  search,
  onSearch,
  onOpen,
  onAdd,
  onEmailTemplates,
}) => (
  <section className={styles.shell} aria-labelledby="frm-template-catalog-title">
    <div className={styles.header}>
      <div>
        <h1 id="frm-template-catalog-title">Mẫu biểu mẫu</h1>
        <p>Quản lý các phiên bản biểu mẫu được sử dụng trong quá trình xử lý yêu cầu.</p>
      </div>
      <PrimaryButton text="Thêm mẫu biểu mẫu" onClick={onAdd} />
    </div>
    <div className={styles.managementLayout}>
      <nav className={styles.managementNav} aria-label="Quản lý biểu mẫu động">
        <DefaultButton text="Mẫu biểu mẫu" aria-current="page" />
        <DefaultButton text="Thiết kế trường" disabled />
        <DefaultButton text="Mẫu email" onClick={onEmailTemplates} />
        <DefaultButton text="Biến email" onClick={onEmailTemplates} />
        <DefaultButton text="Xem trước" disabled />
      </nav>
      <div className={styles.content}>
        <div className={styles.toolbar}>
          <SearchBox
            ariaLabel="Tìm kiếm mẫu biểu mẫu"
            placeholder="Tìm kiếm"
            value={search}
            onChange={(_event, value) => onSearch(value || "")}
          />
          <span>{templates.length} phiên bản</span>
        </div>
        <div className={styles.cardGrid}>
          {templates.map((template) => (
            <article
              className={styles.card}
              key={`${template.templateCode}-${template.version}`}
            >
              <button
                type="button"
                className={styles.cardButton}
                onClick={() => onOpen(template)}
              >
                {template.templateCode} · {getFormActionLabel(template.action)}
              </button>
              <div className={styles.metadata}>
                <span>{template.name}</span>
                <span>
                  {getFormScopeLabel(template.scope.type)}
                  {template.scope.valueKey ? `: ${template.scope.valueKey}` : ""}
                  {" · "}v{template.version}
                </span>
                <span className={styles.status}>
                  Trạng thái: {getTemplateStatusLabel(template.status)}
                </span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  </section>
);

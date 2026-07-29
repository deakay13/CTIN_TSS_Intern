import * as React from "react";
import {
  DefaultButton,
  PrimaryButton,
  SearchBox,
} from "@fluentui/react";
import type { IFormTemplateVersion } from "../../models/formTemplate";
import styles from "../DynamicForms.module.scss";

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
        <h1 id="frm-template-catalog-title">Form Templates</h1>
        <p>Manage versioned forms used by Ticket actions.</p>
      </div>
      <PrimaryButton text="Add Form Template" onClick={onAdd} />
    </div>
    <div className={styles.managementLayout}>
      <nav className={styles.managementNav} aria-label="FRM management">
        <DefaultButton text="Form Templates" aria-current="page" />
        <DefaultButton text="Field Designer" disabled />
        <DefaultButton text="Email Templates" onClick={onEmailTemplates} />
        <DefaultButton text="Variables" onClick={onEmailTemplates} />
        <DefaultButton text="Preview" disabled />
      </nav>
      <div className={styles.content}>
        <div className={styles.toolbar}>
          <SearchBox
            ariaLabel="Search Form Templates"
            placeholder="Search"
            value={search}
            onChange={(_event, value) => onSearch(value || "")}
          />
          <span>{templates.length} version(s)</span>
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
                {template.templateCode} · {template.action}
              </button>
              <div className={styles.metadata}>
                <span>{template.name}</span>
                <span>
                  {template.scope.type}
                  {template.scope.valueKey ? `: ${template.scope.valueKey}` : ""}
                  {" · "}v{template.version}
                </span>
                <span className={styles.status}>Status: {template.status}</span>
              </div>
            </article>
          ))}
        </div>
      </div>
    </div>
  </section>
);

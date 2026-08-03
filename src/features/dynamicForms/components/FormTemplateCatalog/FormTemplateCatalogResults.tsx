import * as React from "react";
import { IconButton } from "@fluentui/react";
import type { IFormTemplateVersion } from "../../models/formTemplate";
import styles from "./FormTemplateCatalog.module.scss";
import mainStyles from "../DynamicForms.module.scss";
import {
  getFormActionLabel,
  getFormScopeLabel,
  getTemplateStatusLabel,
} from "../frmUiLabels";

export interface IFormTemplateCatalogResultsProps {
  templates: readonly IFormTemplateVersion[];
  onOpen(template: IFormTemplateVersion): void;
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

const TemplateActionMenu: React.FC<{
  template: IFormTemplateVersion;
  onOpen(template: IFormTemplateVersion): void;
}> = ({ template, onOpen }) => (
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
);

const TemplateName: React.FC<{
  template: IFormTemplateVersion;
  onOpen(template: IFormTemplateVersion): void;
}> = ({ template, onOpen }) => (
  <button
    type="button"
    className={mainStyles.templateRowButton}
    aria-label={`Mở mẫu ${template.templateCode} phiên bản ${template.version}`}
    onClick={() => onOpen(template)}
  >
    {template.templateCode} · {getFormActionLabel(template.action)}
  </button>
);

const TemplateScopeVersion: React.FC<{ template: IFormTemplateVersion }> = ({ template }) => (
  <>
    {getFormScopeLabel(template.scope.type)}
    {template.scope.valueKey ? `: ${template.scope.valueKey}` : ""}
    {" · "}v{template.version}
  </>
);

export const FormTemplateCatalogResults: React.FC<IFormTemplateCatalogResultsProps> = ({
  templates,
  onOpen,
}) => (
  <>
    <div className={`${styles.tableWrapper} ${styles.desktopTableOnly}`}>
      <table className={styles.table}>
        <caption className={mainStyles.visuallyHidden}>Danh sách mẫu biểu mẫu</caption>
        <thead>
          <tr>
            <th scope="col" style={{ width: "35%" }}>Mã / Thao tác</th>
            <th scope="col" style={{ width: "35%" }}>Phạm vi · Phiên bản</th>
            <th scope="col" style={{ width: "20%" }}>Trạng thái</th>
            <th scope="col" style={{ width: "10%", textAlign: "center" }}>Thao tác</th>
          </tr>
        </thead>
        <tbody>
          {templates.map((template) => (
            <tr key={`${template.templateCode}-${template.version}`}>
              <td><TemplateName template={template} onOpen={onOpen} /></td>
              <td><TemplateScopeVersion template={template} /></td>
              <td>
                <span className={getStatusClassName(template.status)}>
                  {getTemplateStatusLabel(template.status)}
                </span>
              </td>
              <td style={{ textAlign: "center" }}>
                <TemplateActionMenu template={template} onOpen={onOpen} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>

    <div className={styles.mobileCardList}>
      {templates.map((template) => (
        <article
          className={styles.templateMobileCard}
          key={`${template.templateCode}-${template.version}`}
        >
          <div className={styles.mobileCardHeader}>
            <span className={mainStyles.templateMobileLabel}>Mã / Thao tác</span>
            <TemplateActionMenu template={template} onOpen={onOpen} />
          </div>
          <TemplateName template={template} onOpen={onOpen} />
          <div>
            <span className={mainStyles.templateMobileLabel}>Phạm vi · Phiên bản</span>
            <span><TemplateScopeVersion template={template} /></span>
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
);

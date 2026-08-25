import * as React from "react";
import { IconButton } from "@fluentui/react";
import type { IFormTemplateVersion } from "../../models/formTemplate";
import styles from "../../styles/FormTemplateCatalog.module.scss";
import mainStyles from "../../styles/DynamicForms.module.scss";
import {
  getFormActionLabel,
  getFormScopeLabel,
  getFormTemplateVersionLabel,
  getTemplateStatusLabel,
} from "../frmUiLabels";

export type SortField =
  | "templateCode"
  | "name"
  | "action"
  | "scope"
  | "version"
  | "priority"
  | "effectiveFrom"
  | "status";

export interface IFormTemplateCatalogResultsProps {
  templates: readonly IFormTemplateVersion[];
  sortField?: SortField | null;
  sortDirection?: "asc" | "desc";
  onSort?(field: SortField): void;
  onOpen(template: IFormTemplateVersion): void;
  onEdit?(template: IFormTemplateVersion): void;
  onPreview?(template: IFormTemplateVersion): void;
  onArchive?(template: IFormTemplateVersion): void;
  onHistory?(template: IFormTemplateVersion): void;
  canEditTemplate?(template: IFormTemplateVersion): boolean;
  canArchiveTemplate?(template: IFormTemplateVersion): boolean;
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

const formatDate = (isoStr?: string): string => {
  if (!isoStr) return "";
  try {
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return isoStr;
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  } catch {
    return isoStr;
  }
};

const formatEffectivePeriod = (effectiveFrom?: string, effectiveTo?: string): string => {
  if (effectiveFrom && effectiveTo) {
    return `${formatDate(effectiveFrom)} - ${formatDate(effectiveTo)}`;
  }
  if (effectiveFrom) {
    return `Từ ${formatDate(effectiveFrom)}`;
  }
  if (effectiveTo) {
    return `Đến ${formatDate(effectiveTo)}`;
  }
  return "Vô thời hạn";
};

const ColumnHeader: React.FC<{
  field: SortField;
  label: string;
  width: string;
  sortField?: SortField | null;
  sortDirection?: "asc" | "desc";
  onSort?(field: SortField): void;
}> = ({ field, label, width, sortField, sortDirection, onSort }) => {
  const isSorted = sortField === field;
  const icon = isSorted ? (sortDirection === "asc" ? " ▲" : " ▼") : "";
  return (
    <th scope="col" style={{ width }}>
      {onSort ? (
        <button
          type="button"
          className={styles.sortHeaderButton}
          onClick={() => onSort(field)}
          aria-label={`Sắp xếp theo ${label}`}
        >
          {label}{icon}
        </button>
      ) : (
        <span>{label}{icon}</span>
      )}
    </th>
  );
};

const TemplateActionMenu: React.FC<{
  template: IFormTemplateVersion;
  onOpen(template: IFormTemplateVersion): void;
  onEdit?(template: IFormTemplateVersion): void;
  onPreview?(template: IFormTemplateVersion): void;
  onArchive?(template: IFormTemplateVersion): void;
  onHistory?(template: IFormTemplateVersion): void;
  canEditTemplate?(template: IFormTemplateVersion): boolean;
  canArchiveTemplate?(template: IFormTemplateVersion): boolean;
}> = ({ template, onOpen, onEdit, onPreview, onArchive, onHistory, canEditTemplate, canArchiveTemplate }) => (
  <IconButton
    className={styles.overflowActionButton}
    iconProps={{ iconName: "MoreVertical" }}
    ariaLabel={`Thao tác khác cho biểu mẫu ${template.templateCode}`}
    title={`Thao tác cho biểu mẫu ${template.templateCode}`}
    menuProps={{
      items: [
        {
          key: "view",
          text: "Xem chi tiết",
          iconProps: { iconName: "View" },
          onClick: () => onOpen(template),
        },
        {
          key: "edit",
          hidden: !onEdit || (!!canEditTemplate && !canEditTemplate(template)),
          text: "Chỉnh sửa bản nháp",
          iconProps: { iconName: "Edit" },
          onClick: () => (onEdit ? onEdit(template) : onOpen(template)),
        },
        {
          key: "history",
          hidden: !onHistory,
          text: "Xem lịch sử",
          iconProps: { iconName: "History" },
          disabled: !template.id,
          onClick: () => onHistory && onHistory(template),
        },
        {
          key: "preview",
          hidden: !onPreview,
          text: "Xem thử biểu mẫu",
          iconProps: { iconName: "ViewAll" },
          onClick: () => onPreview && onPreview(template),
        },
        {
          key: "archive",
          hidden: !onArchive || (!!canArchiveTemplate && !canArchiveTemplate(template)),
          text: "Lưu trữ",
          iconProps: { iconName: "Archive" },
          disabled: template.status !== "Published",
          onClick: () => onArchive && onArchive(template),
        },
      ].filter((item) => !item.hidden),
    }}
  />
);

const TemplateCodeButton: React.FC<{
  template: IFormTemplateVersion;
  onOpen(template: IFormTemplateVersion): void;
}> = ({ template, onOpen }) => (
  <button
    type="button"
    className={`${mainStyles.templateRowButton} ${styles.templateCodeBtn}`}
    aria-label={`Mở biểu mẫu ${template.templateCode}, ${getFormTemplateVersionLabel(template)}`}
    onClick={() => onOpen(template)}
  >
    {template.templateCode}
  </button>
);

export const FormTemplateCatalogResults: React.FC<IFormTemplateCatalogResultsProps> = ({
  templates,
  sortField,
  sortDirection,
  onSort,
  onOpen,
  onEdit,
  onPreview,
  onArchive,
  onHistory,
  canEditTemplate,
  canArchiveTemplate,
}) => (
  <>
    <div className={`${styles.tableWrapper} ${styles.desktopTableOnly}`}>
      <table className={styles.table}>
        <caption className={mainStyles.visuallyHidden}>Danh sách biểu mẫu</caption>
        <thead>
          <tr>
            <ColumnHeader field="templateCode" label="Mã biểu mẫu" width="15%" sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
            <ColumnHeader field="name" label="Tên biểu mẫu" width="16%" sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
            <ColumnHeader field="action" label="Giai đoạn xử lý" width="12%" sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
            <ColumnHeader field="scope" label="Phạm vi" width="13%" sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
            <ColumnHeader field="version" label="Phiên bản" width="6%" sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
            <ColumnHeader field="priority" label="Độ ưu tiên" width="6%" sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
            <ColumnHeader field="effectiveFrom" label="Thời gian hiệu lực" width="13%" sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
            <ColumnHeader field="status" label="Trạng thái" width="12%" sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
            <th scope="col" style={{ width: "7%", textAlign: "center" }}>Thao tác</th>
          </tr>
        </thead>
        <tbody>
          {templates.map((template) => (
            <tr key={`${template.templateCode}-${template.version}`}>
              <td>
                <TemplateCodeButton template={template} onOpen={onOpen} />
              </td>
              <td>{template.name || template.templateCode}</td>
              <td>{getFormActionLabel(template.action)}</td>
              <td>
                {getFormScopeLabel(template.scope.type)}
                {template.scope.valueKey ? `: ${template.scope.valueKey}` : ""}
              </td>
              <td>{getFormTemplateVersionLabel(template)}</td>
              <td>{template.priority}</td>
              <td>{formatEffectivePeriod(template.effectiveFrom, template.effectiveTo)}</td>
              <td>
                <span className={getStatusClassName(template.status)}>
                  {getTemplateStatusLabel(template.status)}
                </span>
              </td>
              <td style={{ textAlign: "center" }}>
                <TemplateActionMenu
                  template={template}
                  onOpen={onOpen}
                  onEdit={onEdit}
                  onPreview={onPreview}
                  onArchive={onArchive}
                  onHistory={onHistory}
                  canEditTemplate={canEditTemplate}
                  canArchiveTemplate={canArchiveTemplate}
                />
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
            <div className={styles.mobileCodeBadgeGroup}>
              <TemplateCodeButton template={template} onOpen={onOpen} />
              <span className={styles.versionBadge}>{getFormTemplateVersionLabel(template)}</span>
            </div>
            <div className={styles.mobileCardHeaderActions}>
              <span className={getStatusClassName(template.status)}>
                {getTemplateStatusLabel(template.status)}
              </span>
              <TemplateActionMenu
                template={template}
                onOpen={onOpen}
                onEdit={onEdit}
                onPreview={onPreview}
                onArchive={onArchive}
                onHistory={onHistory}
                canEditTemplate={canEditTemplate}
                canArchiveTemplate={canArchiveTemplate}
              />
            </div>
          </div>
          <div className={styles.mobileCardBody}>
            <div className={styles.mobileDetailItem}>
              <span className={styles.mobileDetailLabel}>Tên biểu mẫu:</span>
              <span className={styles.mobileDetailValue}>{template.name || template.templateCode}</span>
            </div>
            <div className={styles.mobileDetailGrid}>
              <div className={styles.mobileDetailItem}>
                <span className={styles.mobileDetailLabel}>Giai đoạn:</span>
                <span className={styles.mobileDetailValue}>{getFormActionLabel(template.action)}</span>
              </div>
              <div className={styles.mobileDetailItem}>
                <span className={styles.mobileDetailLabel}>Phạm vi:</span>
                <span className={styles.mobileDetailValue}>
                  {getFormScopeLabel(template.scope.type)}
                  {template.scope.valueKey ? `: ${template.scope.valueKey}` : ""}
                </span>
              </div>
            </div>
            <div className={styles.mobileDetailGrid}>
              <div className={styles.mobileDetailItem}>
                <span className={styles.mobileDetailLabel}>Ưu tiên:</span>
                <span className={styles.mobileDetailValue}>{template.priority}</span>
              </div>
              <div className={styles.mobileDetailItem}>
                <span className={styles.mobileDetailLabel}>Hiệu lực:</span>
                <span className={styles.mobileDetailValue}>{formatEffectivePeriod(template.effectiveFrom, template.effectiveTo)}</span>
              </div>
            </div>
          </div>
        </article>
      ))}
    </div>
  </>
);

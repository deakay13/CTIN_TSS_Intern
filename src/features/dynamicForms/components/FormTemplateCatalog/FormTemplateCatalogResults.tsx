import * as React from "react";
import { Icon, IconButton } from "@fluentui/react";
import { useHorizontalDragScroll } from "@core/ui/table/useHorizontalDragScroll";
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
  width?: string;
  minWidth?: string;
  align?: "left" | "center" | "right";
  sortField?: SortField | null;
  sortDirection?: "asc" | "desc";
  onSort?(field: SortField): void;
}> = ({ field, label, width, minWidth, align, sortField, sortDirection, onSort }) => {
  const isSorted = sortField === field;
  const icon = isSorted ? (sortDirection === "asc" ? " ▲" : " ▼") : "";
  return (
    <th scope="col" style={{ width, minWidth, textAlign: align ?? "left" }}>
      {onSort ? (
        <button
          type="button"
          className={styles.sortHeaderButton}
          onClick={() => onSort(field)}
          aria-label={`Sắp xếp theo ${label}`}
          style={align === "center" ? { justifyContent: "center", width: "100%" } : undefined}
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
}) => {
  const tableWrapperRef = React.useRef<HTMLDivElement>(null);
  useHorizontalDragScroll(tableWrapperRef);

  return (
    <>
      <div
        ref={tableWrapperRef}
        className={`${styles.tableWrapper} ${styles.desktopTableOnly}`}
      >
        <table className={styles.table}>
        <caption className={mainStyles.visuallyHidden}>Danh sách biểu mẫu</caption>
        <thead>
          <tr>
            <ColumnHeader field="templateCode" label="Mã biểu mẫu" width="210px" minWidth="210px" sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
            <ColumnHeader field="name" label="Tên biểu mẫu" minWidth="220px" sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
            <ColumnHeader field="action" label="Giai đoạn xử lý" width="140px" minWidth="140px" sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
            <ColumnHeader field="scope" label="Phạm vi" width="140px" minWidth="140px" sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
            <ColumnHeader field="version" label="Phiên bản" width="190px" minWidth="190px" sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
            <ColumnHeader field="priority" label="Độ ưu tiên" width="100px" minWidth="100px" align="center" sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
            <ColumnHeader field="effectiveFrom" label="Thời gian hiệu lực" width="170px" minWidth="170px" sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
            <ColumnHeader field="status" label="Trạng thái" width="150px" minWidth="150px" sortField={sortField} sortDirection={sortDirection} onSort={onSort} />
            <th
              scope="col"
              style={{
                width: "76px",
                minWidth: "76px",
                textAlign: "center",
                whiteSpace: "nowrap",
                position: "sticky",
                right: 0,
                zIndex: 4,
                backgroundColor: "#f8fafc",
                borderLeft: "1px solid #e2e8f0",
                boxShadow: "-4px 0 8px -3px rgba(0, 0, 0, 0.12)",
              }}
            >
              Thao tác
            </th>
          </tr>
        </thead>
        <tbody>
          {templates.map((template) => (
            <tr key={`${template.templateCode}-${template.version}`}>
              <td style={{ whiteSpace: "nowrap" }}>
                <TemplateCodeButton template={template} onOpen={onOpen} />
              </td>
              <td style={{ color: "#0f172a", fontWeight: 500, wordBreak: "break-word" }}>{template.name || template.templateCode}</td>
              <td style={{ color: "#334155", whiteSpace: "nowrap" }}>{getFormActionLabel(template.action)}</td>
              <td style={{ color: "#334155" }}>
                {getFormScopeLabel(template.scope.type)}
                {template.scope.valueKey ? `: ${template.scope.valueKey}` : ""}
              </td>
              <td style={{ color: "#475569", whiteSpace: "nowrap" }}>{getFormTemplateVersionLabel(template)}</td>
              <td style={{ color: "#334155", fontWeight: 500, textAlign: "center", whiteSpace: "nowrap" }}>{template.priority}</td>
              <td style={{ color: "#64748b", whiteSpace: "nowrap" }}>{formatEffectivePeriod(template.effectiveFrom, template.effectiveTo)}</td>
              <td style={{ whiteSpace: "nowrap" }}>
                <span className={getStatusClassName(template.status)}>
                  {getTemplateStatusLabel(template.status)}
                </span>
              </td>
              <td
                style={{
                  textAlign: "center",
                  position: "sticky",
                  right: 0,
                  zIndex: 3,
                  backgroundColor: "#ffffff",
                  borderLeft: "1px solid #e2e8f0",
                  boxShadow: "-4px 0 8px -3px rgba(0, 0, 0, 0.12)",
                }}
              >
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
      {templates.map((template) => {
        const canEdit = !!onEdit && (!canEditTemplate || canEditTemplate(template));
        const editLabel = template.status === "Draft" ? "Chỉnh sửa" : "Cập nhật";

        return (
          <article
            className={styles.templateMobileCard}
            key={`${template.templateCode}-${template.version}`}
          >
            <div className={styles.mobileCardHeader}>
              <div className={styles.mobileCodeBadgeGroup}>
                <span className={styles.mobileCodeBadge}>{template.templateCode}</span>
                <span className={styles.versionBadge}>{getFormTemplateVersionLabel(template)}</span>
              </div>
              <span className={getStatusClassName(template.status)}>
                {getTemplateStatusLabel(template.status)}
              </span>
            </div>

            <div className={styles.mobileCardSubtitle}>
              {template.name || template.templateCode}
            </div>

            <div className={styles.mobileCardFields}>
              <div className={styles.mobileCardField}>
                <span>Giai đoạn:</span>
                <strong>{getFormActionLabel(template.action)}</strong>
              </div>
              <div className={styles.mobileCardField}>
                <span>Phạm vi:</span>
                <strong>
                  {getFormScopeLabel(template.scope.type)}
                  {template.scope.valueKey ? `: ${template.scope.valueKey}` : ""}
                </strong>
              </div>
              <div className={styles.mobileCardField}>
                <span>Độ ưu tiên:</span>
                <strong>{template.priority}</strong>
              </div>
              <div className={styles.mobileCardField}>
                <span>Hiệu lực:</span>
                <strong>{formatEffectivePeriod(template.effectiveFrom, template.effectiveTo)}</strong>
              </div>
            </div>

            <div className={styles.mobileCardFooter}>
              {onHistory && (
                <button
                  type="button"
                  className={styles.mobileFooterButton}
                  onClick={() => onHistory(template)}
                  disabled={!template.id}
                  title="Xem lịch sử"
                  aria-label={`Xem lịch sử biểu mẫu ${template.templateCode}`}
                >
                  <Icon iconName="History" />
                  <span>Xem lịch sử</span>
                </button>
              )}
              {canEdit ? (
                <button
                  type="button"
                  className={`${styles.mobileFooterButton} ${styles.mobileFooterButtonPrimary}`}
                  onClick={() => onEdit(template)}
                  title={editLabel}
                  aria-label={`${editLabel} biểu mẫu ${template.templateCode}`}
                >
                  <Icon iconName="Edit" />
                  <span>{editLabel}</span>
                </button>
              ) : (
                <button
                  type="button"
                  className={`${styles.mobileFooterButton} ${styles.mobileFooterButtonPrimary}`}
                  onClick={() => onOpen(template)}
                  title="Xem chi tiết"
                  aria-label={`Xem chi tiết biểu mẫu ${template.templateCode}`}
                >
                  <Icon iconName="View" />
                  <span>Chi tiết</span>
                </button>
              )}
            </div>
          </article>
        );
      })}
    </div>
  </>
  );
};

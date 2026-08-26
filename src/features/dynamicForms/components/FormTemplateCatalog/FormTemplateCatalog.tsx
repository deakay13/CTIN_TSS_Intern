import * as React from "react";
import { PrimaryButton } from "@fluentui/react";
import { PageState } from "@core/ui/page/PageState";
import { PaginationControls } from "@core/ui/pagination";
import type { IFormTemplateVersion } from "../../models/formTemplate";
import styles from "../../styles/FormTemplateCatalog.module.scss";
import mainStyles from "../../styles/DynamicForms.module.scss";
import {
  getFormActionLabel,
  getFormScopeLabel,
  getTemplateStatusLabel,
} from "../frmUiLabels";
import { FrmManagementLayout } from "../FrmManagementLayout/FrmManagementLayout";
import { FormTemplateCatalogHeader } from "./FormTemplateCatalogHeader";
import { FormTemplateCatalogFilter } from "./FormTemplateCatalogFilter";
import {
  FormTemplateCatalogResults,
  type SortField,
} from "./FormTemplateCatalogResults";

export interface IFormTemplateCatalogProps {
  templates: readonly IFormTemplateVersion[];
  search: string;
  pageIndex?: number;
  pageSize?: number;
  totalPages?: number;
  totalItems?: number;
  onPageChange?(pageIndex: number): void;
  onPageSizeChange?(pageSize: number): void;
  onSearch(value: string): void;
  onOpen(template: IFormTemplateVersion): void;
  onEdit?(template: IFormTemplateVersion): void;
  onPreview?(template: IFormTemplateVersion): void;
  onArchive?(template: IFormTemplateVersion): void;
  onHistory?(template: IFormTemplateVersion): void;
  canEditTemplate?(template: IFormTemplateVersion): boolean;
  canArchiveTemplate?(template: IFormTemplateVersion): boolean;
  onAdd?(): void;
  onEmailTemplates(): void;
}

export const FormTemplateCatalog: React.FC<IFormTemplateCatalogProps> = ({
  templates,
  search,
  pageIndex = 1,
  pageSize = 10,
  totalPages = 1,
  totalItems,
  onPageChange,
  onPageSizeChange,
  onSearch,
  onOpen,
  onEdit,
  onPreview,
  onArchive,
  onHistory,
  canEditTemplate,
  canArchiveTemplate,
  onAdd,
  onEmailTemplates,
}) => {
  const [selectedAction, setSelectedAction] = React.useState("ALL");
  const [selectedScope, setSelectedScope] = React.useState("ALL");
  const [selectedStatus, setSelectedStatus] = React.useState("ALL");
  const [sortField, setSortField] = React.useState<SortField | null>(null);
  const [sortDirection, setSortDirection] = React.useState<"asc" | "desc">("asc");

  const filteredTemplates = templates.filter((template) => {
    if (selectedAction !== "ALL" && template.action !== selectedAction) return false;
    if (selectedScope !== "ALL" && template.scope.type !== selectedScope) return false;
    return selectedStatus === "ALL" || template.status === selectedStatus;
  });

  const sortedTemplates = React.useMemo(() => {
    if (!sortField) return filteredTemplates;
    const multiplier = sortDirection === "asc" ? 1 : -1;
    return [...filteredTemplates].sort((a, b) => {
      switch (sortField) {
        case "templateCode":
          return multiplier * a.templateCode.localeCompare(b.templateCode);
        case "name":
          return multiplier * (a.name || a.templateCode).localeCompare(b.name || b.templateCode);
        case "action":
          return multiplier * getFormActionLabel(a.action).localeCompare(getFormActionLabel(b.action));
        case "scope": {
          const aScope = `${getFormScopeLabel(a.scope.type)}:${a.scope.valueKey || ""}`;
          const bScope = `${getFormScopeLabel(b.scope.type)}:${b.scope.valueKey || ""}`;
          return multiplier * aScope.localeCompare(bScope);
        }
        case "version":
          return multiplier * (a.version - b.version);
        case "priority":
          return multiplier * (a.priority - b.priority);
        case "effectiveFrom": {
          const aTime = a.effectiveFrom ? new Date(a.effectiveFrom).getTime() : 0;
          const bTime = b.effectiveFrom ? new Date(b.effectiveFrom).getTime() : 0;
          return multiplier * (aTime - bTime);
        }
        case "status":
          return multiplier * getTemplateStatusLabel(a.status).localeCompare(getTemplateStatusLabel(b.status));
        default:
          return 0;
      }
    });
  }, [filteredTemplates, sortField, sortDirection]);

  const handleSort = (field: SortField): void => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDirection("asc");
    }
  };

  const hasActiveFilters = search.trim() !== ""
    || selectedAction !== "ALL"
    || selectedScope !== "ALL"
    || selectedStatus !== "ALL";

  const clearFilters = (): void => {
    setSelectedAction("ALL");
    setSelectedScope("ALL");
    setSelectedStatus("ALL");
    setSortField(null);
    setSortDirection("asc");
    onSearch("");
  };

  return (
    <FrmManagementLayout
      activeArea="templates"
      onTemplates={() => undefined}
      onEmailTemplates={onEmailTemplates}
    >
      <section
        aria-labelledby="frm-template-catalog-title"
        className={styles.catalogPage}
      >
        <FormTemplateCatalogHeader onAdd={onAdd} />

        <div className={styles.catalogCard}>
          <FormTemplateCatalogFilter
            search={search}
            onSearch={onSearch}
            selectedAction={selectedAction}
            onSelectAction={setSelectedAction}
            selectedScope={selectedScope}
            onSelectScope={setSelectedScope}
            selectedStatus={selectedStatus}
            onSelectStatus={setSelectedStatus}
            onClearFilters={clearFilters}
          />

          {sortedTemplates.length === 0 ? (
            <PageState
              kind="empty"
              message={hasActiveFilters
                ? "Không tìm thấy biểu mẫu phù hợp với từ khóa hoặc bộ lọc."
                : "Chưa có biểu mẫu. Tạo bản nháp đầu tiên để bắt đầu."}
            />
          ) : (
            <>
              <FormTemplateCatalogResults
                templates={sortedTemplates}
                sortField={sortField}
                sortDirection={sortDirection}
                onSort={handleSort}
                onOpen={onOpen}
                onEdit={onEdit}
                onPreview={onPreview}
                onArchive={onArchive}
                onHistory={onHistory}
                canEditTemplate={canEditTemplate}
                canArchiveTemplate={canArchiveTemplate}
              />
              {onPageChange && onPageSizeChange && (
                <PaginationControls
                  currentPage={pageIndex}
                  pageSize={pageSize}
                  totalPages={totalPages}
                  totalItems={totalItems !== undefined ? totalItems : sortedTemplates.length}
                  pageSizeOptions={[10, 20, 50]}
                  unit="biểu mẫu"
                  onPageChange={onPageChange}
                  onPageSizeChange={onPageSizeChange}
                />
              )}
            </>
          )}
        </div>
        {onAdd && (
          <div className={`${mainStyles.mobileOnly} ${styles.primaryAddButton}`}>
            <PrimaryButton
              text="Thêm biểu mẫu"
              iconProps={{ iconName: "Add" }}
              onClick={onAdd}
            />
          </div>
        )}
      </section>
    </FrmManagementLayout>
  );
};

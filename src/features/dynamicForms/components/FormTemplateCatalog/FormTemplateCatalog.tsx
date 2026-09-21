import * as React from "react";
import { PrimaryButton } from "@fluentui/react";
import { PageLayout } from "@core/ui/page/PageLayout";
import { ActionButton } from "@core/ui/buttons";
import { useIsMobile } from "@core/hooks";
import { PageState } from "@core/ui/page/PageState";
import { PaginationControls } from "@core/ui/pagination";
import type { IFormTemplateVersion } from "../../models/formTemplate";
import styles from "../../styles/FormTemplateCatalog.module.scss";
import {
  getFormActionLabel,
  getFormScopeLabel,
  getTemplateStatusLabel,
} from "../frmUiLabels";
import { FormTemplateCatalogFilter } from "./FormTemplateCatalogFilter";
import {
  FormTemplateCatalogMetrics,
  type FormTemplateMetricKey,
  type IFormTemplateMetricsValues,
} from "./FormTemplateCatalogMetrics";
import {
  FormTemplateCatalogResults,
  type SortField,
} from "./FormTemplateCatalogResults";

export interface IFormTemplateCatalogProps {
  templates: readonly IFormTemplateVersion[];
  search: string;
  metrics?: IFormTemplateMetricsValues;
  pageIndex?: number;
  pageSize?: number;
  totalPages?: number;
  totalItems?: number;
  isLoading?: boolean;
  isSaving?: boolean;
  onReload?(): void;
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
  metrics: customMetrics,
  pageIndex = 1,
  pageSize = 10,
  totalPages = 1,
  totalItems,
  isLoading = false,
  isSaving = false,
  onReload,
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
  const isMobile = useIsMobile(768);
  const [selectedAction, setSelectedAction] = React.useState("ALL");
  const [selectedScope, setSelectedScope] = React.useState("ALL");
  const [selectedStatus, setSelectedStatus] = React.useState("ALL");
  const [sortField, setSortField] = React.useState<SortField | null>(null);
  const [sortDirection, setSortDirection] = React.useState<"asc" | "desc">("asc");

  const computedMetrics = React.useMemo<IFormTemplateMetricsValues>(() => {
    let published = 0;
    let draft = 0;
    let defaultScope = 0;
    let archived = 0;

    for (const t of templates) {
      if (t.status === "Published") published++;
      else if (t.status === "Draft") draft++;
      else if (t.status === "Archived") archived++;

      if (t.scope.type === "Default") defaultScope++;
    }

    return {
      total: totalItems !== undefined ? totalItems : templates.length,
      published,
      draft,
      defaultScope,
      archived,
    };
  }, [templates, totalItems]);

  const activeMetric: FormTemplateMetricKey | undefined = React.useMemo(() => {
    if (selectedStatus === "Published") return "published";
    if (selectedStatus === "Draft") return "draft";
    if (selectedStatus === "Archived") return "archived";
    if (selectedScope === "Default" && selectedStatus === "ALL") return "default";
    if (selectedStatus === "ALL" && selectedScope === "ALL") return "all";
    return undefined;
  }, [selectedStatus, selectedScope]);

  const handleSelectMetric = (metric: FormTemplateMetricKey): void => {
    switch (metric) {
      case "all":
        setSelectedStatus("ALL");
        setSelectedScope("ALL");
        break;
      case "published":
        setSelectedStatus((prev) => (prev === "Published" ? "ALL" : "Published"));
        break;
      case "draft":
        setSelectedStatus((prev) => (prev === "Draft" ? "ALL" : "Draft"));
        break;
      case "default":
        setSelectedScope((prev) => (prev === "Default" ? "ALL" : "Default"));
        break;
      case "archived":
        setSelectedStatus((prev) => (prev === "Archived" ? "ALL" : "Archived"));
        break;
    }
  };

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
    <div className={styles.catalogPage}>
      <PageLayout
        title="Biểu mẫu"
        description="Quản lý và kiểm soát các biểu mẫu được sử dụng trong hệ thống."
        actions={
          !isMobile && (
            <div className={styles.headerActions}>
              <div className={styles.headerActionButtons}>
                {onReload && (
                  <ActionButton
                    aria-label="Tải lại danh sách"
                    iconName="Refresh"
                    label="Làm mới"
                    onClick={onReload}
                    variant="ghost"
                    loading={isLoading}
                    disabled={isLoading || isSaving}
                  />
                )}
                {onAdd && (
                  <PrimaryButton
                    className={styles.desktopAddTemplateButton}
                    text="Thêm biểu mẫu"
                    iconProps={{ iconName: "Add" }}
                    onClick={onAdd}
                    disabled={isSaving}
                  />
                )}
              </div>
            </div>
          )
        }
      >
        <FormTemplateCatalogMetrics
          metrics={customMetrics || computedMetrics}
          selectedMetric={activeMetric}
          onSelectMetric={handleSelectMetric}
        />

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
      </PageLayout>
    </div>
  );
};

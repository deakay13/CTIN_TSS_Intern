import { MessageBar, MessageBarType, PrimaryButton, Stack } from "@fluentui/react";
import * as React from "react";

import { DeleteButton, EditButton, EmptyState, Modal, ViewButton } from "@core";

import type { IReportSavedView } from "../../domain/models/ReportSavedView";
import type { IReportSavedViewsVM } from "../../viewmodels/useReportSavedViewsVM";
import ReportSavedViewForm, { type ReportSavedViewLayoutMode } from "./ReportSavedViewForm";
import styles from "./ReportPhase3.module.scss";

export interface IReportSavedViewsPanelProps {
  readonly vm: IReportSavedViewsVM;
  readonly viewportWidth?: number;
  readonly compact?: boolean;
}

const isOwner = (view: IReportSavedView, principalEmail: string): boolean =>
  view.ownerEmail.trim().toLowerCase() === principalEmail.trim().toLowerCase();

export const getReportSavedViewLayoutMode = (viewportWidth: number): ReportSavedViewLayoutMode => {
  if (viewportWidth <= 768) return "mobile";
  if (viewportWidth <= 1024) return "tablet";
  return "desktop";
};

const getWindowWidth = (): number => typeof window !== "undefined" &&
  Number.isFinite(window.innerWidth) ? window.innerWidth : 1025;

const useViewportWidth = (override?: number): number => {
  const [windowWidth, setWindowWidth] = React.useState(getWindowWidth);
  React.useEffect(() => {
    if (
      override !== undefined ||
      typeof window === "undefined" ||
      typeof window.addEventListener !== "function" ||
      typeof window.removeEventListener !== "function"
    ) return undefined;
    const update = (): void => setWindowWidth(getWindowWidth());
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [override]);
  return override === undefined ? windowWidth : override;
};

export const ReportSavedViewsPanel: React.FC<IReportSavedViewsPanelProps> = ({ vm, viewportWidth, compact = false }) => {
  const editing = vm.isFormOpen;
  const isSaving = vm.isSaving;
  const layoutMode = getReportSavedViewLayoutMode(useViewportWidth(viewportWidth));

  const hasViews = vm.views.length > 0;

  return (
    <section
      aria-label={compact ? "Danh sách bộ lọc đã lưu" : undefined}
      aria-labelledby={compact ? undefined : "report-saved-views-title"}
      className={`${styles.exportSection} ${compact ? styles.compactSection : ""}`}
      data-layout="report-saved-views-panel"
      data-layout-mode={layoutMode}
      role="region"
    >
      {/* HEADER ACTION BAR: Chỉ hiển thị nút tạo ở trên khi danh sách CÓ dữ liệu */}
      {(!compact || hasViews) && (
        <Stack
          data-responsive-actions="header"
          horizontal={layoutMode !== "mobile"}
          horizontalAlign={compact ? "end" : "space-between"}
          tokens={{ childrenGap: 8 }}
          verticalAlign="center"
          wrap={layoutMode === "tablet"}
        >
          {!compact && <h2 id="report-saved-views-title" className={styles.heading}>Bộ lọc đã lưu</h2>}
          {hasViews && (
            <PrimaryButton
              className={styles.primaryActionButton}
              disabled={isSaving}
              iconProps={{ iconName: "Add" }}
              onClick={vm.beginCreate}
              text="Tạo bộ lọc"
            />
          )}
        </Stack>
      )}

      {vm.error && (
        <MessageBar messageBarType={MessageBarType.error} role="alert">{vm.error}</MessageBar>
      )}

      <Modal
        isOpen={editing}
        onClose={vm.cancelEdit}
        title={vm.editingView ? "Sửa bộ lọc" : "Tạo bộ lọc"}
        headerIcon={vm.editingView ? "Edit" : "Filter"}
        size="medium"
        closeOnOverlayClick={!isSaving}
        closeOnEscape={!isSaving}
      >
        <ReportSavedViewForm
          canShare={vm.canShare}
          draft={vm.draft}
          isSaving={isSaving}
          layoutMode={layoutMode}
          sharedScopeOptions={vm.sharedScopeOptions}
          onCancel={vm.cancelEdit}
          onChange={vm.updateDraft}
          onSave={() => { void vm.save(); }}
        />
      </Modal>

      {vm.state === "loading" && <MessageBar role="status">Đang tải bộ lọc đã lưu...</MessageBar>}

      {/* TRẠNG THÁI TRỐNG: Nút tạo bộ lọc mới nằm ở giữa làm Call-To-Action chính */}
      {vm.state === "empty" && (
        <EmptyState
          compact={compact}
          description="Hãy tạo bộ lọc mới để lưu lại các tiêu chí tìm kiếm thường dùng."
          iconName="Filter"
          title="Chưa có bộ lọc đã lưu"
          action={
            <PrimaryButton
              className={styles.primaryActionButton}
              disabled={isSaving}
              iconProps={{ iconName: "Add" }}
              onClick={vm.beginCreate}
              text="Tạo bộ lọc mới"
            />
          }
        />
      )}

      {/* DANH SÁCH BỘ LỌC ĐÃ LƯU */}
      {hasViews && (
        <Stack as="ul" className={styles.savedViewsList} tokens={{ childrenGap: 8 }}>
          {vm.views.map((view) => {
            const owner = isOwner(view, vm.principalEmail);
            const isShared = !!view.sharedScope;
            return (
              <li key={view.id} className={styles.savedViewItemCard}>
                <Stack
                  data-responsive-actions="row"
                  horizontal={layoutMode !== "mobile"}
                  horizontalAlign="space-between"
                  tokens={{ childrenGap: 8 }}
                  verticalAlign="center"
                  wrap={layoutMode === "tablet"}
                >
                  <Stack horizontal tokens={{ childrenGap: 8 }} verticalAlign="center">
                    <span className={styles.savedViewItemName}>{view.viewName}</span>
                    {isShared && <span className={styles.sharedBadge}>Đã chia sẻ</span>}
                  </Stack>
                  <Stack horizontal tokens={{ childrenGap: 6 }} verticalAlign="center">
                    <ViewButton
                      className={styles.viewIconButton}
                      disabled={isSaving}
                      onClick={() => vm.open(view)}
                      title="Xem chi tiết bộ lọc"
                      aria-label="Xem chi tiết bộ lọc"
                      variant="icon"
                      size="medium"
                    />
                    {owner && (
                      <>
                        <EditButton
                          className={styles.editIconButton}
                          disabled={isSaving}
                          onClick={() => vm.beginEdit(view)}
                          title="Sửa bộ lọc"
                          aria-label="Sửa bộ lọc"
                          variant="icon"
                          size="medium"
                        />
                        <DeleteButton
                          className={styles.deleteIconButton}
                          disabled={isSaving}
                          onClick={() => { void vm.deleteView(view); }}
                          title="Xóa bộ lọc"
                          aria-label="Xóa bộ lọc"
                          variant="icon"
                          size="medium"
                          confirmDialog={{
                            title: "Xác nhận xóa bộ lọc",
                            message: `Bạn có chắc chắn muốn xóa bộ lọc "${view.viewName}"? Thao tác này không thể hoàn tác.`,
                            confirmLabel: "Xóa",
                            cancelLabel: "Hủy",
                          }}
                        />
                      </>
                    )}
                  </Stack>
                </Stack>
              </li>
            );
          })}
        </Stack>
      )}
    </section>
  );
};

export default ReportSavedViewsPanel;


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

// Dữ liệu mẫu hardcode để kiểm tra UI cả 2 trạng thái
const MOCK_PREVIEW_VIEWS: readonly IReportSavedView[] = [
  {
    id: 1,
    etag: '"1"',
    viewName: "Báo cáo sự cố VIP - Tháng này",
    reportType: "Dashboard",
    ownerEmail: "user@ctin.vn",
    sharedScope: "rep:v1:ALL:All:0",
    filterJson: "{}",
  },
  {
    id: 2,
    etag: '"1"',
    viewName: "Theo dõi SLA quá hạn",
    reportType: "Dashboard",
    ownerEmail: "user@ctin.vn",
    sharedScope: undefined,
    filterJson: "{}",
  },
  {
    id: 3,
    etag: '"1"',
    viewName: "Phân tích tải công việc Đội HTKT",
    reportType: "Workload",
    ownerEmail: "admin@ctin.vn",
    sharedScope: "rep:v1:TEAM:Team:1",
    filterJson: "{}",
  },
];

export const ReportSavedViewsPanel: React.FC<IReportSavedViewsPanelProps> = ({ vm, viewportWidth, compact = false }) => {
  // Mặc định chọn mock-list để hiển thị ngay giao diện có dữ liệu mẫu
  const [mockMode, setMockMode] = React.useState<"mock-list" | "mock-empty" | "live">("mock-list");
  const [mockViewsList, setMockViewsList] = React.useState<readonly IReportSavedView[]>(MOCK_PREVIEW_VIEWS);
  const editing = vm.isFormOpen;
  const isSaving = vm.isSaving;
  const layoutMode = getReportSavedViewLayoutMode(useViewportWidth(viewportWidth));

  const effectiveViews = React.useMemo(() => {
    if (mockMode === "mock-empty") return [];
    if (mockMode === "mock-list") return mockViewsList;
    return vm.views;
  }, [mockMode, mockViewsList, vm.views]);

  const effectiveState = React.useMemo(() => {
    if (mockMode === "mock-empty" || (mockMode === "mock-list" && mockViewsList.length === 0)) return "empty";
    if (mockMode === "mock-list") return "ready";
    return vm.state;
  }, [mockMode, mockViewsList.length, vm.state]);

  const hasViews = effectiveViews.length > 0;

  const handleDeleteView = React.useCallback(async (view: IReportSavedView): Promise<void> => {
    if (mockMode === "mock-list") {
      setMockViewsList(prev => {
        const next = prev.filter(v => v.id !== view.id);
        if (next.length === 0) setMockMode("mock-empty");
        return next;
      });
      return;
    }
    await vm.deleteView(view);
  }, [mockMode, vm]);

  return (
    <section
      aria-label={compact ? "Danh sách bộ lọc đã lưu" : undefined}
      aria-labelledby={compact ? undefined : "report-saved-views-title"}
      className={`${styles.exportSection} ${compact ? styles.compactSection : ""}`}
      data-layout="report-saved-views-panel"
      data-layout-mode={layoutMode}
      role="region"
    >
      {/* THANH CHUYỂN ĐỔI CHẾ ĐỘ XEM THỬ UI (HARDCODE TEST TOOLBAR) */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          backgroundColor: "#eff6ff",
          border: "1px solid #bfdbfe",
          borderRadius: "6px",
          padding: "8px 12px",
          marginBottom: "12px",
        }}
      >
        <span style={{ fontSize: "12px", color: "#1e40af", fontWeight: 600 }}>
          🛠️ Xem thử UI:
        </span>
        <div style={{ display: "flex", gap: "6px" }}>
          <button
            type="button"
            onClick={() => setMockMode("mock-list")}
            style={{
              padding: "4px 10px",
              fontSize: "12px",
              borderRadius: "4px",
              border: "1px solid",
              borderColor: mockMode === "mock-list" ? "#1e40af" : "#cbd5e1",
              backgroundColor: mockMode === "mock-list" ? "#1e40af" : "#ffffff",
              color: mockMode === "mock-list" ? "#ffffff" : "#334155",
              cursor: "pointer",
              fontWeight: mockMode === "mock-list" ? 600 : 400,
            }}
          >
            Có dữ liệu ({MOCK_PREVIEW_VIEWS.length})
          </button>
          <button
            type="button"
            onClick={() => setMockMode("mock-empty")}
            style={{
              padding: "4px 10px",
              fontSize: "12px",
              borderRadius: "4px",
              border: "1px solid",
              borderColor: mockMode === "mock-empty" ? "#1e40af" : "#cbd5e1",
              backgroundColor: mockMode === "mock-empty" ? "#1e40af" : "#ffffff",
              color: mockMode === "mock-empty" ? "#ffffff" : "#334155",
              cursor: "pointer",
              fontWeight: mockMode === "mock-empty" ? 600 : 400,
            }}
          >
            Trạng thái trống
          </button>
          <button
            type="button"
            onClick={() => setMockMode("live")}
            style={{
              padding: "4px 10px",
              fontSize: "12px",
              borderRadius: "4px",
              border: "1px solid",
              borderColor: mockMode === "live" ? "#1e40af" : "#cbd5e1",
              backgroundColor: mockMode === "live" ? "#1e40af" : "#ffffff",
              color: mockMode === "live" ? "#ffffff" : "#334155",
              cursor: "pointer",
              fontWeight: mockMode === "live" ? 600 : 400,
            }}
          >
            Dữ liệu thật
          </button>
        </div>
      </div>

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

      {effectiveState === "loading" && <MessageBar role="status">Đang tải bộ lọc đã lưu...</MessageBar>}

      {/* TRẠNG THÁI TRỐNG: Nút tạo bộ lọc mới nằm ở giữa làm Call-To-Action chính */}
      {effectiveState === "empty" && (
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
          {effectiveViews.map((view) => {
            const owner = isOwner(view, vm.principalEmail) || mockMode === "mock-list";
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
                      onClick={() => { void vm.open(view); }}
                      title="Mở bộ lọc"
                      aria-label="Mở bộ lọc"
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
                          onClick={() => { void handleDeleteView(view); }}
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

import * as React from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "@fluentui/react/lib/Icon";
import { Callout, DirectionalHint } from "@fluentui/react/lib/Callout";
import {
  SearchBox,
  formControlStyles,
  InlineAlert,
  DataLoader,
  usePagination,
  PaginationControls,
} from "@core/ui";
import DataTable, { type Column } from "@core/ui/table/DataTable";
import { DeleteButton, EditButton, ViewButton } from "@core/ui/buttons";
import { useIsMobile, useDebounce } from "@core/hooks";
import { usePlanContext } from "../../context/PlanContext";
import type { IPlan } from "../../models/IPlan";
import { getCurrentWeek } from "@features/reports/services/WeekHelper";
import { ACTIVITY_TYPE_LABELS } from "../../models/IPlan";
import { PAGE_SIZE } from "../../config/constants";
import PlanMobileCard from "../../components/PlanMobileCard/PlanMobileCard";
import styles from "./ListPage.module.scss";

// ── Helpers ─────────────────────────────────────────────────────────────────
function getISOWeekInfo(d: Date): { week: number; year: number } {
  const date = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  return {
    week: Math.ceil(((date.getTime() - yearStart.getTime()) / 86400000 + 1) / 7),
    year: date.getUTCFullYear(),
  };
}

const PlanListPage: React.FC = () => {
  const ctx = usePlanContext();
  const navigate = useNavigate();
  const isMobile = useIsMobile();
  const [localSearch, setLocalSearch] = React.useState("");
  const debouncedSearch = useDebounce(localSearch, 250);
  const [deleteTarget, setDeleteTarget] = React.useState<IPlan | null>(null);
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [historyPanelPlan, setHistoryPanelPlan] = React.useState<IPlan | null>(null);
  
  const [historyCalloutOpen, setHistoryCalloutOpen] = React.useState(false);
  const historyBtnRef = React.useRef<HTMLButtonElement>(null);

  const currentWeekInfo = getCurrentWeek();

  React.useEffect(() => {
    ctx.setSearchTerm(debouncedSearch);
  }, [debouncedSearch, ctx.setSearchTerm]);

  const { paginatedItems, currentPage, totalPages, pageSize, setCurrentPage, setPageSize } =
    usePagination(ctx.filteredPlans, PAGE_SIZE, [debouncedSearch]);

  const isFirstLoad = ctx.loading && ctx.plans.length === 0;

  const recentChanges = React.useMemo(() => {
    const all: { planTitle: string; planId: number; action: string; details?: string; timestamp: string }[] = [];
    for (const p of ctx.plans) {
      for (const evt of (p.histories || [])) {
        all.push({
          planTitle: p.title,
          planId: p.id,
          action: evt.action,
          details: evt.details,
          timestamp: evt.timestamp,
        });
      }
    }
    return all
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 20);
  }, [ctx.plans]);

  const handleDeleteConfirm = React.useCallback(async (plan: IPlan) => {
    setIsDeleting(true);
    const ok = await ctx.handleDelete(plan.id);
    setIsDeleting(false);
    if (ok) setDeleteTarget(null);
  }, [ctx]);

  const columns: Column<IPlan>[] = React.useMemo(
    () => [
      {
        title: "Cập nhật",
        width: "120px",
        sticky: "left",
        sortAccessor: (p) => (p.modifiedAt ? new Date(p.modifiedAt) : null),
        render: (p) => {
          if (!p.modifiedAt) return "—";
          const d = new Date(p.modifiedAt);
          const modifiedWeekInfo = getISOWeekInfo(d);
          const isCurrent =
            modifiedWeekInfo.week === currentWeekInfo.week &&
            modifiedWeekInfo.year === currentWeekInfo.year;
          
          const dateStr = d.toLocaleDateString("vi-VN", { day: '2-digit', month: '2-digit', year: 'numeric' });
          const timeStr = d.toLocaleTimeString("vi-VN", { hour: '2-digit', minute: '2-digit' });

          return (
            <button
              type="button"
              className={styles.updateCellBtn}
              onClick={(e) => { e.stopPropagation(); setHistoryPanelPlan(p); }}
              title="Xem lịch sử thay đổi"
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                {isCurrent ? (
                  <span style={{ display: 'inline-block', width: 6, height: 6, borderRadius: '50%', backgroundColor: '#10b981', flexShrink: 0 }} />
                ) : (
                  <span style={{ display: 'inline-block', width: 6, height: 6, borderRadius: '50%', backgroundColor: '#d1d5db', flexShrink: 0 }} />
                )}
                <span style={{ fontSize: 13, fontWeight: 500, color: '#374151' }}>{dateStr}</span>
              </div>
              <div style={{ display: 'flex', gap: 6, alignItems: 'center', paddingLeft: 12 }}>
                <span style={{ 
                  fontSize: 11, 
                  padding: '2px 6px', 
                  borderRadius: 4, 
                  backgroundColor: isCurrent ? '#ecfdf5' : '#f3f4f6', 
                  color: isCurrent ? '#059669' : '#6b7280',
                  border: `1px solid ${isCurrent ? '#a7f3d0' : '#e5e7eb'}`,
                  fontWeight: 500
                }}>
                  Tuần {modifiedWeekInfo.week}
                </span>
                <span style={{ fontSize: 11, color: '#9ca3af' }}>{timeStr}</span>
              </div>
            </button>
          );
        },
      },
      {
        title: "Loại",
        width: "96px",
        render: (p) => (
          <span className={`${styles.typeBadge} ${(styles as any)[`type${p.activityType}`] ?? ""}`}>
            {ACTIVITY_TYPE_LABELS[p.activityType] || p.activityType}
          </span>
        ),
      },
      {
        title: "Tiêu đề",
        sortAccessor: (p) => p.title,
        wrapText: true,
        render: (p) => (
          <button
            type="button"
            className={styles.titleLink}
            onClick={() => navigate(`/plans/${p.id}`)}
            title={`Xem chi tiết: ${p.title}`}
          >
            {p.title}
          </button>
        ),
      },
      {
        title: "Nội dung",
        wrapText: true,
        render: (p) =>
          p.content ? (
            <span className={styles.contentText}>
              {p.content.length > 60 ? p.content.substring(0, 60) + "..." : p.content}
            </span>
          ) : (
            "—"
          ),
      },
      {
        title: "Danh mục",
        sortAccessor: (p) => p.categoryTitle || "",
        wrapText: true,
        render: (p) => p.categoryTitle || "—",
      },
      {
        title: "Trạng thái",
        sortAccessor: (p) => p.statusTitle || "",
        wrapText: true,
        render: (p) => p.statusTitle || "—",
      },
      {
        title: "Kết thúc",
        width: "100px",
        sortAccessor: (p) => (p.endDate ? new Date(p.endDate) : null),
        render: (p) =>
          p.endDate ? new Date(p.endDate).toLocaleDateString("vi-VN") : "—",
      },
      {
        title: "Hành động",
        width: "96px",
        render: (p) => (
          <div className={styles.actionBtns} onClick={(e) => e.stopPropagation()}>
            <ViewButton variant="icon" onClick={() => navigate(`/plans/${p.id}`)} />
            <EditButton variant="icon" onClick={() => navigate(`/plans/edit/${p.id}`)} />
            <DeleteButton
              variant="icon"
              onClick={async () => {
                await ctx.handleDelete(p.id);
              }}
              confirmDialog={{
                title: "Xóa kế hoạch",
                message: `Bạn có chắc muốn xóa kế hoạch "${p.title}" không?`,
              }}
            />
          </div>
        ),
      },
    ],
    [ctx, currentWeekInfo, navigate]
  );

  return (
    <DataLoader
      loading={!ctx.roleResolved || (ctx.loading && ctx.plans.length === 0)}
      loadingMessage="Đang tải kế hoạch..."
      hasAccess={ctx.canView}
      accessDeniedMessage="Bạn không có quyền truy cập module Kế hoạch."
      showBackButton={false}
    >
      <div className={styles.listPageWrap}>
        {/* ── Header ── */}
        <div className={styles.headerContainer}>
          <div className={styles.headerLayout}>
            <h2 style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Icon iconName="TaskManager" style={{ fontSize: 22, color: "#006aad" }} />
              Kế hoạch của tôi
            </h2>
          </div>

          <div className={styles.actions} style={isMobile ? { flexDirection: "row" } : undefined}>
            <div style={{ flex: 1, maxWidth: isMobile ? "none" : 320 }}>
              <SearchBox
                value={localSearch}
                onChange={setLocalSearch}
                placeholder="Tìm kiếm kế hoạch..."
              />
            </div>
            
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <button
                type="button"
                ref={historyBtnRef}
                className={`${styles.historyToggle} ${historyCalloutOpen ? styles.historyToggleActive : ""}`}
                onClick={() => setHistoryCalloutOpen(!historyCalloutOpen)}
                style={isMobile ? { padding: "0 10px", justifyContent: "center", flexShrink: 0 } : undefined}
                title="Thay đổi gần đây"
              >
                <Icon iconName="History" style={{ fontSize: 14 }} />
                {!isMobile && "Thay đổi gần đây"}
              </button>

              {!isMobile && (
                <button
                  type="button"
                  className={formControlStyles.buttonPrimary}
                  onClick={() => navigate("create")}
                >
                  <Icon iconName="Add" style={{ marginRight: 6 }} />
                  Thêm kế hoạch
                </button>
              )}
            </div>
          </div>
        </div>

        <InlineAlert type="error" message={ctx.error} />
        <InlineAlert type="warning" message={ctx.categoryWarning} />

        {/* ── Desktop table / Mobile cards ── */}
        {isMobile ? (
          <div className={styles.mobileCardList}>
            {isFirstLoad ? (
              <div className={styles.mobileLoading}>
                <Icon iconName="ProgressRingDots" style={{ fontSize: 24, color: "#006aad" }} />
                <span>Đang tải kế hoạch...</span>
              </div>
            ) : paginatedItems.length === 0 ? (
              <div className={styles.mobileEmpty}>
                <Icon iconName="TaskManager" style={{ fontSize: 40, color: "#d1d5db", display: "block", marginBottom: 12 }} />
                <p style={{ margin: 0, fontWeight: 600, color: "#6b7280" }}>Chưa có kế hoạch nào</p>
                <p style={{ margin: "4px 0 0", fontSize: 13, color: "#9ca3af" }}>
                  {localSearch ? "Không tìm thấy kế hoạch phù hợp." : "Thêm kế hoạch mới để bắt đầu."}
                </p>
              </div>
            ) : (
              (paginatedItems as IPlan[]).map((plan) => (
                <PlanMobileCard
                  key={plan.id}
                  plan={plan}
                  onClick={(p) => navigate(`/plans/${p.id}`)}
                  onEdit={(p) => navigate(`/plans/edit/${p.id}`)}
                  onDelete={(p) => setDeleteTarget(p)}
                />
              ))
            )}
          </div>
        ) : (
          <div className={styles.tableWrap}>
            <DataTable
              items={paginatedItems as IPlan[]}
              columns={columns}
              loading={isFirstLoad}
              wrapperStyle={{ maxHeight: "none" }}
              onRowClick={(p: IPlan) => navigate(`/plans/${p.id}`)}
              emptyTitle="Chưa có kế hoạch nào"
              emptyDescription={
                localSearch
                  ? "Không tìm thấy kế hoạch phù hợp với từ khóa tìm kiếm."
                  : "Thêm kế hoạch mới để bắt đầu quản lý."
              }
            />
          </div>
        )}

        <PaginationControls
          currentPage={currentPage}
          totalPages={totalPages}
          pageSize={pageSize}
          totalItems={ctx.filteredPlans.length}
          onPageChange={setCurrentPage}
          onPageSizeChange={setPageSize}
        />

        {/* ── FAB (Mobile) ── */}
        {isMobile && (
          <button
            type="button"
            className={styles.fab}
            onClick={() => navigate("create")}
            title="Thêm kế hoạch mới"
          >
            <Icon iconName="Add" style={{ fontSize: 24, color: "#fff" }} />
          </button>
        )}

        {/* ── Delete confirm dialog ── */}
        {deleteTarget && (
          <div className={styles.confirmOverlay}>
            <div className={styles.confirmDialog}>
              <h3>Xóa kế hoạch</h3>
              <p>Bạn có chắc muốn xóa kế hoạch <strong>"{deleteTarget.title}"</strong> không?</p>
              <div className={styles.confirmActions}>
                <button
                  type="button"
                  className={formControlStyles.buttonGhost}
                  onClick={() => setDeleteTarget(null)}
                  disabled={isDeleting}
                >
                  Huỷ
                </button>
                <button
                  type="button"
                  className={formControlStyles.buttonDanger}
                  onClick={() => handleDeleteConfirm(deleteTarget)}
                  disabled={isDeleting}
                >
                  {isDeleting ? "Đang xóa..." : "Xóa"}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ── History Side Panel ── */}
        {historyPanelPlan && (
          <>
            {/* Overlay */}
            <div
              style={{
                position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.25)', zIndex: 999,
              }}
              onClick={() => setHistoryPanelPlan(null)}
            />
            {/* Panel */}
            <div style={{
              position: 'fixed', top: 0, right: 0, bottom: 0,
              width: isMobile ? '100%' : 420,
              backgroundColor: '#fff', zIndex: 1000,
              boxShadow: '-4px 0 24px rgba(0,0,0,0.15)',
              display: 'flex', flexDirection: 'column',
            }}>
              {/* Header */}
              <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '16px 20px', borderBottom: '1px solid #e5e7eb',
                backgroundColor: '#f9fafb',
              }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: '#111827' }}>
                    Lịch sử thay đổi
                  </h3>
                  <p style={{ margin: '2px 0 0', fontSize: 13, color: '#6b7280' }}>
                    {historyPanelPlan.title}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setHistoryPanelPlan(null)}
                  style={{
                    border: 'none', background: 'none', cursor: 'pointer',
                    padding: 6, borderRadius: 6, color: '#6b7280', fontSize: 18, lineHeight: 1,
                  }}
                  title="Đóng"
                >
                  ×
                </button>
              </div>

              {/* Body */}
              <div style={{ flex: 1, overflowY: 'auto', padding: '16px 20px' }}>
                {(!historyPanelPlan.histories || historyPanelPlan.histories.length === 0) ? (
                  <div style={{ textAlign: 'center', padding: '40px 0', color: '#9ca3af' }}>
                    <Icon iconName="History" style={{ fontSize: 32, display: 'block', margin: '0 auto 12px', color: '#d1d5db' }} />
                    <p style={{ margin: 0, fontWeight: 500 }}>Chưa có lịch sử hoạt động</p>
                  </div>
                ) : (
                  <div style={{ position: 'relative', paddingLeft: 8 }}>
                    {[...historyPanelPlan.histories]
                      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
                      .map((evt, idx, arr) => (
                        <div key={idx} style={{ position: 'relative', marginBottom: 20, paddingLeft: 30 }}>
                          {/* Line Segment separating dots */}
                          {idx < arr.length - 1 && (
                            <div style={{ position: 'absolute', left: 10, top: 12, bottom: -32, width: 2, backgroundColor: '#e5e7eb' }} />
                          )}
                          {/* Dot */}
                          <div style={{
                            position: 'absolute', left: 5, top: 6,
                            width: 12, height: 12, borderRadius: '50%',
                            border: '2px solid #006aad', backgroundColor: '#fff', zIndex: 1,
                          }} />
                          {/* Card */}
                          <div style={{
                            backgroundColor: '#f9fafb', border: '1px solid #e5e7eb',
                            borderRadius: 8, padding: '12px 14px',
                          }}>
                            <p style={{ margin: '0 0 4px', fontWeight: 600, fontSize: 13, color: '#111827' }}>
                              {evt.action}
                            </p>
                            <p style={{ margin: '0 0 6px', fontSize: 12, color: '#9ca3af' }}>
                              {new Date(evt.timestamp).toLocaleString('vi-VN', {
                                hour: '2-digit', minute: '2-digit',
                                day: '2-digit', month: '2-digit', year: 'numeric'
                              })}
                              {evt.actorName ? ` — ${evt.actorName}` : ''}
                            </p>
                            {evt.details && (
                              <p style={{
                                margin: 0, fontSize: 12, color: '#4b5563',
                                whiteSpace: 'pre-line', wordBreak: 'break-word',
                                backgroundColor: '#fff', borderRadius: 6,
                                padding: '8px 10px', border: '1px solid #e5e7eb',
                              }}>
                                {evt.details}
                              </p>
                            )}
                          </div>
                        </div>
                      ))}
                  </div>
                )}
              </div>

              {/* Footer */}
              <div style={{ padding: '12px 20px', borderTop: '1px solid #e5e7eb', backgroundColor: '#f9fafb' }}>
                <button
                  type="button"
                  onClick={() => navigate(`/plans/${historyPanelPlan.id}`)}
                  style={{
                    width: '100%', padding: '9px 0', borderRadius: 8,
                    border: '1px solid #006aad', backgroundColor: 'transparent',
                    color: '#006aad', fontWeight: 600, fontSize: 13, cursor: 'pointer',
                  }}
                >
                  Xem chi tiết kế hoạch
                </button>
              </div>
            </div>
          </>
        )}

      </div>

      {/* ── History Callout (Desktop + Mobile) ── */}
      {historyCalloutOpen && (
        <Callout
          target={historyBtnRef.current}
          onDismiss={() => setHistoryCalloutOpen(false)}
          directionalHint={DirectionalHint.bottomAutoEdge}
          isBeakVisible={false}
          gapSpace={4}
          setInitialFocus
          styles={{
            calloutMain: {
              padding: 0,
              width: isMobile ? "100%" : 480,
              maxWidth: isMobile ? "min(calc(100vw - 24px), 360px)" : undefined,
              maxHeight: "75vh",
              overflowY: "auto",
              borderRadius: 8,
              boxShadow: "0 10px 15px -3px rgba(0, 0, 0, 0.1), 0 4px 6px -2px rgba(0, 0, 0, 0.05)",
            }
          }}
        >
          <div style={{ padding: "12px 16px", borderBottom: "1px solid #e5e7eb", backgroundColor: "#f9fafb", borderTopLeftRadius: 8, borderTopRightRadius: 8 }}>
            <h4 style={{ margin: 0, fontSize: 14, color: "#111827", fontWeight: 600 }}>Thay đổi gần đây</h4>
          </div>
          <div style={{ maxHeight: 420, overflowY: "auto", padding: "8px 16px 16px" }}>
            {recentChanges.length === 0 ? (
              <div style={{ padding: 20, textAlign: "center", color: "#9ca3af", fontSize: 13, fontStyle: "italic" }}>
                Chưa có thay đổi nào trong danh sách.
              </div>
            ) : (
              <div className={styles.timeline}>
                {recentChanges.map((evt, i) => (
                  <div key={i} className={styles.timelineItem}>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span className={styles.timelineAction}>{evt.action}</span>
                    </div>
                    {evt.details && (
                      <div className={styles.timelineDetails}>{evt.details}</div>
                    )}
                    <div className={styles.timelineDate}>
                      {new Date(evt.timestamp).toLocaleDateString("vi-VN")} {new Date(evt.timestamp).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
                      {" — "}{evt.planTitle}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Callout>
      )}
    </DataLoader>
  );
};

export default PlanListPage;

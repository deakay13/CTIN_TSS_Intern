import * as React from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { Icon } from "@fluentui/react/lib/Icon";
import { Spinner } from "@fluentui/react/lib/Spinner";
import { TooltipHost } from "@fluentui/react/lib/Tooltip";
import { useProjectContext } from "../../context/ProjectContext";
import { DataLoader, InlineAlert, BackButton, formControlStyles, useToast } from "@core/ui";
import TabBar, { type TabItem } from "@core/ui/tabs/Tab";
import type { IProject, IProjectHistoryEvent, SyncCodeStatus } from "../../models/IProject";
import type { IApcProjectCandidate } from "../../models/IApcProject";
import type { ISyncTimeline } from "../../services/SyncService";
import { convertToVietnameseFormat } from "@core/helper";
import { SRMRole } from "@core/repositories/DepartmentRepository";
import SyncConfirmDialog from "../../components/SyncConfirmDialog/SyncConfirmDialog";

// ── Hook: detect mobile viewport ─────────────────────────────────────────────
function useIsMobile(breakpoint = 768): boolean {
  const [isMobile, setIsMobile] = React.useState(
    () => window.innerWidth <= breakpoint,
  );
  React.useEffect(() => {
    const handler = (): void => setIsMobile(window.innerWidth <= breakpoint);
    window.addEventListener("resize", handler);
    return () => window.removeEventListener("resize", handler);
  }, [breakpoint]);
  return isMobile;
}

// ── Styles ────────────────────────────────────────────────────────────────────
const pageStyle: React.CSSProperties = {
  padding: "24px",
  maxWidth: 900,
  margin: "0 auto",
  paddingBottom: 0,
};

const mobilePageStyle: React.CSSProperties = {
  padding: "0",
  maxWidth: "100%",
  margin: "0 auto",
};

// ── Field renderer (Desktop) ──────────────────────────────────────────────────
const Field: React.FC<{ label: string; value: React.ReactNode; fullWidth?: boolean }> = ({
  label,
  value,
  fullWidth,
}) => (
  <div style={{ gridColumn: fullWidth ? "1 / -1" : undefined, marginBottom: 16 }}>
    <p style={{ margin: 0, fontSize: 13, color: "#6b7280", fontWeight: 500 }}>{label}</p>
    <div style={{ margin: "4px 0 0", fontSize: 14, color: "#111827", fontWeight: 500, wordBreak: "break-word" }}>
      {value || "—"}
    </div>
  </div>
);

const HField: React.FC<{ label: string; value: React.ReactNode; fullWidth?: boolean; alignTop?: boolean }> = ({
  label,
  value,
  fullWidth,
  alignTop,
}) => (
  <div style={{ gridColumn: fullWidth ? "1 / -1" : undefined, display: fullWidth ? "block" : "flex", alignItems: alignTop ? "flex-start" : "center", padding: "12px 16px", borderBottom: "1px solid #f3f4f6" }}>
    <div style={{ minWidth: 140, fontSize: 13, color: "#6b7280", fontWeight: 500, marginBottom: fullWidth ? 6 : 0 }}>
      {label}
    </div>
    <div style={{ flex: 1, fontSize: 14, color: "#111827", fontWeight: 500, wordBreak: "break-word" }}>
      {value || "—"}
    </div>
  </div>
);

// ── Mobile field renderers ────────────────────────────────────────────────────
const MobileField: React.FC<{ label: string; value: React.ReactNode; muted?: boolean; fullWidth?: boolean }> = ({
  label,
  value,
  muted,
  fullWidth,
}) => (
  <div style={{
    gridColumn: fullWidth ? "1 / -1" : undefined,
    display: "flex",
    flexDirection: "column",
    gap: 2,
  }}>
    <span style={{
      fontSize: 10,
      fontWeight: 700,
      textTransform: "uppercase",
      letterSpacing: "0.04em",
      color: muted ? "#9ca3af" : "#6b7280",
    }}>
      {label}
    </span>
    <span style={{
      fontSize: 13,
      color: "#1f2937",
      fontWeight: 500,
      wordBreak: "break-word",
    }}>
      {value || "—"}
    </span>
  </div>
);

// ── SyncStatusBadge ───────────────────────────────────────────────────────────
const SYNC_STATUS_CONFIG: Record<SyncCodeStatus, { label: string; bg: string; color: string; icon: string }> = {
  approved:           { label: "Đã cấp mã",      bg: "#ecfdf5", color: "#059669", icon: "CheckMark" },
  pendingBUApproval:  { label: "Chờ BU duyệt",   bg: "#fff7ed", color: "#ea580c", icon: "Clock" },
  pendingBODApproval: { label: "Chờ BOD duyệt",  bg: "#fefce8", color: "#ca8a04", icon: "Clock" },
  notFound:           { label: "Không tìm thấy", bg: "#f9fafb", color: "#6b7280", icon: "Unknown" },
  error:              { label: "Lỗi kết nối",    bg: "#fef2f2", color: "#dc2626", icon: "Warning" },
  none:               { label: "Chưa theo dõi",  bg: "#f9fafb", color: "#9ca3af", icon: "Sync" },
};

const SyncStatusBadge: React.FC<{ status: SyncCodeStatus }> = ({ status }) => {
  const cfg = SYNC_STATUS_CONFIG[status];
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 5,
      padding: "3px 10px", borderRadius: 12, fontSize: 12, fontWeight: 600,
      background: cfg.bg, color: cfg.color,
    }}>
      <Icon iconName={cfg.icon} style={{ fontSize: 11 }} />
      {cfg.label}
    </span>
  );
};

// ── SyncProgressTab (Desktop) ─────────────────────────────────────────────────
const SyncProgressTab: React.FC<{
  project: IProject;
  onOpenFollowDialog: () => void;
  isLoadingTimeline: boolean;
  timeline: ISyncTimeline[];
  liveCode?: string;
}> = ({ project, onOpenFollowDialog, isLoadingTimeline, timeline, liveCode }) => {
  if (!project.projectCode) {
    return (
      <div style={{ padding: "32px 24px", textAlign: "center" }}>
        <Icon iconName="Sync" style={{ fontSize: 36, color: "#d1d5db", display: "block", margin: "0 auto 12px" }} />
        <p style={{ margin: "0 0 6px", fontSize: 15, fontWeight: 600, color: "#374151" }}>
          Chưa liên kết với dự án APC
        </p>
        <p style={{ margin: "0 0 20px", fontSize: 13, color: "#6b7280" }}>
          Bật theo dõi để liên kết và nhận trạng thái cấp mã từ APC.
        </p>
        <button
          type="button"
          className={formControlStyles.buttonPrimary}
          onClick={onOpenFollowDialog}
        >
          <Icon iconName="Sync" style={{ marginRight: 6 }} />
          Bật theo dõi ngay
        </button>
      </div>
    );
  }

  return (
    <div style={{ padding: "20px 24px" }}>
      {/* Info row */}
      <div style={{ display: "flex", gap: 24, marginBottom: 20, flexWrap: "wrap" }}>
        <div>
          <p style={{ margin: "0 0 4px", fontSize: 12, color: "#6b7280", fontWeight: 500 }}>Token đang theo dõi</p>
          <code style={{ fontSize: 13, background: "#f3f4f6", padding: "3px 8px", borderRadius: 4, color: "#374151" }}>
            {project.projectCode}
          </code>
        </div>
        {liveCode && liveCode !== project.projectCode && (
          <div>
            <p style={{ margin: "0 0 4px", fontSize: 12, color: "#6b7280", fontWeight: 500 }}>Mã DA chính thức</p>
            <span style={{ fontSize: 14, fontWeight: 700, color: "#059669" }}>{liveCode}</span>
          </div>
        )}
        <div>
          <p style={{ margin: "0 0 4px", fontSize: 12, color: "#6b7280", fontWeight: 500 }}>Trạng thái</p>
          <SyncStatusBadge status={project.syncCodeStatus ?? "none"} />
        </div>
      </div>

      {/* Timeline */}
      {isLoadingTimeline ? (
        <Spinner label="Đang kiểm tra trạng thái APC..." />
      ) : (
        <div style={{ position: "relative", paddingLeft: 16 }}>
          <div style={{ position: "absolute", left: 22, top: 16, bottom: 16, width: 2, backgroundColor: "#e5e7eb" }} />
          {timeline.map((step, idx) => (
            <div key={idx} style={{ position: "relative", marginBottom: 20, paddingLeft: 36 }}>
              <div style={{
                position: "absolute", left: 0, top: 2,
                width: 14, height: 14, borderRadius: "50%", border: "2px solid",
                borderColor: step.isCompleted ? "#059669" : step.isActive ? "#006aad" : "#d1d5db",
                backgroundColor: step.isCompleted ? "#059669" : step.isActive ? "#eff6ff" : "#fff",
                zIndex: 1,
              }} />
              <p style={{
                margin: 0, fontSize: 14, fontWeight: step.isActive ? 600 : 400,
                color: step.isCompleted ? "#059669" : step.isActive ? "#006aad" : "#9ca3af",
              }}>
                {step.label}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// ── Placeholder steps khi chưa theo dõi ──────────────────────────────────────
const EMPTY_SYNC_STEPS = [
  "Liên kết với dự án APC",
  "Chờ BU phê duyệt",
  "Chờ BOD phê duyệt",
  "Cấp mã dự án chính thức",
];

// ── MobileSyncProgressTab ─────────────────────────────────────────────────────
const MobileSyncProgressTab: React.FC<{
  project: IProject;
  onOpenFollowDialog: () => void;
  isLoadingTimeline: boolean;
  timeline: ISyncTimeline[];
  liveCode?: string;
  showFollowButton: boolean;
  isSearching: boolean;
}> = ({ project, onOpenFollowDialog, isLoadingTimeline, timeline, liveCode, showFollowButton, isSearching }) => {
  const hasToken = !!project.projectCode;

  return (
    <div style={{ padding: "16px" }}>
      {/* ── Header ── */}
      <p style={{
        margin: "0 0 4px",
        fontSize: 11, fontWeight: 700, textTransform: "uppercase",
        letterSpacing: "0.05em", color: "#9ca3af",
      }}>
        Tiến trình đồng bộ
      </p>

      {/* ── Nút Bật theo dõi (chỉ hiện khi Manager + chưa approved) ── */}
      {showFollowButton && !hasToken && (
        <button
          type="button"
          onClick={onOpenFollowDialog}
          disabled={isSearching}
          style={{
            display: "inline-flex", alignItems: "center", gap: 6,
            marginBottom: 16, padding: "8px 16px",
            background: "#006aad", color: "#fff",
            border: "none", borderRadius: 8,
            fontSize: 13, fontWeight: 600, cursor: "pointer",
            opacity: isSearching ? 0.7 : 1,
          }}
        >
          <Icon iconName="Sync" style={{ fontSize: 13 }} />
          {isSearching ? "Đang tìm..." : "Bật theo dõi"}
        </button>
      )}

      {/* ── Token info (hiện khi đã theo dõi) ── */}
      {hasToken && (
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 14, flexWrap: "wrap" }}>
          <code style={{
            fontSize: 12, background: "#f3f4f6",
            padding: "2px 8px", borderRadius: 4, color: "#374151",
          }}>
            {project.projectCode}
          </code>
          {liveCode && liveCode !== project.projectCode && (
            <span style={{ fontSize: 13, fontWeight: 700, color: "#059669" }}>{liveCode}</span>
          )}
          <SyncStatusBadge status={project.syncCodeStatus ?? "none"} />
        </div>
      )}

      {/* ── Timeline ── */}
      {isLoadingTimeline ? (
        <Spinner label="Đang kiểm tra..." />
      ) : (
        <div style={{ position: "relative", paddingLeft: 12 }}>
          {/* Vertical line */}
          <div style={{
            position: "absolute",
            left: 18,
            top: 8,
            bottom: 8,
            width: 2,
            backgroundColor: hasToken ? "#e5e7eb" : "#f3f4f6",
          }} />

          {/* Steps */}
          {hasToken ? (
            timeline.map((step, idx) => {
              const isFailed  = step.step === "failed";
              const isPending = step.isActive && !step.isCompleted;

              // Node colors
              const nodeBorder = isFailed   ? "#ef4444"
                               : isPending  ? "#f97316"
                               : step.isCompleted ? "#006aad"
                               : "#d1d5db";
              const nodeBg    = step.isCompleted && !isFailed ? "#006aad" : "#fff";
              const textColor = isFailed   ? "#ef4444"
                               : isPending  ? "#f97316"
                               : step.isCompleted ? "#1f2937"
                               : "#9ca3af";

              return (
                <div key={idx} style={{ position: "relative", marginBottom: 16, paddingLeft: 28 }}>
                  {/* Node */}
                  <div style={{
                    position: "absolute", left: 0, top: 3,
                    width: 14, height: 14, borderRadius: "50%",
                    border: `2px solid ${nodeBorder}`,
                    backgroundColor: nodeBg,
                    zIndex: 1,
                  }} />
                  {/* Label */}
                  <p style={{
                    margin: 0,
                    fontSize: 13,
                    fontWeight: isPending || isFailed ? 600 : 400,
                    color: textColor,
                    lineHeight: 1.4,
                  }}>
                    {step.label}
                    {isPending && (
                      <span style={{ fontSize: 11, fontWeight: 400, color: "#f97316", marginLeft: 4 }}>(Optional)</span>
                    )}
                  </p>
                </div>
              );
            })
          ) : (
            /* Placeholder khi chưa theo dõi */
            EMPTY_SYNC_STEPS.map((label, idx) => (
              <div key={idx} style={{ position: "relative", marginBottom: 16, paddingLeft: 28 }}>
                <div style={{
                  position: "absolute", left: 0, top: 3,
                  width: 14, height: 14, borderRadius: "50%",
                  border: "2px solid #e5e7eb",
                  backgroundColor: "#fff",
                  zIndex: 1,
                }} />
                <p style={{ margin: 0, fontSize: 13, color: "#d1d5db" }}>{label}</p>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};

// ── History Timeline ──────────────────────────────────────────────────────────
const HistoryTimeline: React.FC<{ histories: IProjectHistoryEvent[]; compact?: boolean }> = ({ histories, compact }) => {
  if (!histories || histories.length === 0) {
    return (
      <div style={{ padding: "40px 0", textAlign: "center", color: "#6b7280" }}>
        <Icon iconName="History" style={{ fontSize: 32, display: "block", margin: "0 auto 12px", color: "#d1d5db" }} />
        <p style={{ margin: 0, fontWeight: 500 }}>Chưa có lịch sử hoạt động</p>
      </div>
    );
  }

  const sorted = [...histories].sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  if (compact) {
    return (
      <div style={{ position: "relative", padding: "12px 16px" }}>
        <div style={{ position: "absolute", left: 23, top: 20, bottom: 0, width: 2, backgroundColor: "#e5e7eb" }} />
        {sorted.map((item, idx) => (
          <div key={idx} style={{ position: "relative", marginBottom: 16, paddingLeft: 30 }}>
            <div style={{
              position: "absolute", left: -2, top: 4, width: 10, height: 10,
              borderRadius: "50%", border: "2px solid #006aad", backgroundColor: "#fff", zIndex: 1,
            }} />
            <div style={{ backgroundColor: "#f9fafb", border: "1px solid #f0f1f3", borderRadius: 8, padding: "10px 12px" }}>
              <p style={{ margin: "0 0 3px", fontWeight: 600, fontSize: 13, color: "#111827" }}>{item.action}</p>
              <p style={{ margin: 0, fontSize: 11, color: "#9ca3af" }}>
                {new Date(item.timestamp).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" })}
                {item.actorName ? ` — ${item.actorName}` : ""}
              </p>
              {item.details && (
                <p style={{ margin: "6px 0 0", fontSize: 12, color: "#4b5563", whiteSpace: "pre-line", wordBreak: "break-word" }}>
                  {item.details}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>
    );
  }

  return (
    <div style={{ position: "relative", paddingLeft: 16, paddingTop: 16 }}>
      <div style={{ position: "absolute", left: 21, top: 24, bottom: 0, width: 2, backgroundColor: "#e5e7eb" }} />
      {sorted.map((item, idx) => (
        <div key={idx} style={{ position: "relative", marginBottom: 24, paddingLeft: 32 }}>
          <div style={{
            position: "absolute", left: -1, top: 4, width: 12, height: 12,
            borderRadius: "50%", border: "2px solid #006aad", backgroundColor: "#fff", zIndex: 1,
          }} />
          <TooltipHost content={item.details || "Không có chi tiết"}>
            <div style={{ backgroundColor: "#fff", border: "1px solid #e5e7eb", borderRadius: 8, padding: 16 }}>
              <p style={{ margin: "0 0 6px", fontWeight: 500, fontSize: 14, color: "#111827" }}>{item.action}</p>
              <p style={{ margin: 0, fontSize: 13, color: "#9ca3af" }}>
                ({new Date(item.timestamp).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric" })}) - {item.actorName}
              </p>
              {item.details && (
                <p style={{ margin: "8px 0 0", fontSize: 13, color: "#4b5563", whiteSpace: "pre-line", wordBreak: "break-word" }}>
                  {item.details}
                </p>
              )}
            </div>
          </TooltipHost>
        </div>
      ))}
    </div>
  );
};

// ── Tabs config ───────────────────────────────────────────────────────────────
const TABS: TabItem[] = [
  { id: "detail",   label: "Chi tiết" },
  { id: "sync",     label: "Tiến trình đồng bộ" },
  { id: "history",  label: "Lịch sử" },
];

const MOBILE_TABS: TabItem[] = [
  { id: "detail",   label: "Chi tiết" },
  { id: "history",  label: "Lịch sử" },
  { id: "sync",     label: "Đồng bộ" },
];

// ── Mobile Detail Content ─────────────────────────────────────────────────────
const MobileDetailTab: React.FC<{ project: IProject }> = ({ project: p }) => (
  <div style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 14 }}>
    {/* Sync status */}
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <SyncStatusBadge status={p.syncCodeStatus ?? "none"} />
      {p.isSyncedFromPMS && p.projectCode && (
        <span style={{
          fontSize: 12, fontWeight: 700, color: "#059669",
          background: "#ecfdf5", border: "1px solid #a7f3d0",
          borderRadius: 6, padding: "2px 8px",
        }}>
          {p.projectCode}
        </span>
      )}
    </div>

    {/* Info grid 2 cols */}
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px 16px" }}>
      <MobileField label="Mã dự án" value={p.internalCode} />
      <MobileField label="Trạng thái đồng bộ" value={<SyncStatusBadge status={p.syncCodeStatus ?? "none"} />} />
      <MobileField label="Bắt đầu" value={p.startDate ? convertToVietnameseFormat(p.startDate) : undefined} muted />
      <MobileField label="Trạng thái" value={p.statusTitle} />
      <MobileField label="Khách hàng" value={p.customer} />
      <MobileField label="BU" value={<strong style={{ color: "#006aad" }}>{p.businessUnitCode}</strong>} />
      <MobileField label="AM" value={p.am} muted />
      <MobileField label="Phụ trách" value={p.leaderName} />
      {p.description && (
        <MobileField label="Miêu tả" value={p.description} fullWidth />
      )}
      {p.memberNames && p.memberNames.length > 0 && (
        <MobileField label="Thành viên" value={p.memberNames.join(", ")} fullWidth />
      )}
      {p.technologyTitles && p.technologyTitles.length > 0 && (
        <MobileField label="Công nghệ" value={p.technologyTitles.join(", ")} fullWidth />
      )}
    </div>
  </div>
);

// ── Main component ────────────────────────────────────────────────────────────
const ProjectDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const ctx = useProjectContext();
  const navigate = useNavigate();
  const location = useLocation();
  const toast = useToast();
  const isMobile = useIsMobile();

  const [project, setProject] = React.useState<IProject | undefined>();
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [activeTab, setActiveTab] = React.useState("detail");

  // ── Follow dialog state ──
  const [isDialogOpen, setIsDialogOpen] = React.useState(false);
  const [candidates, setCandidates] = React.useState<IApcProjectCandidate[]>([]);
  const [isSearching, setIsSearching] = React.useState(false);
  const [isConfirming, setIsConfirming] = React.useState(false);

  // ── Sync timeline state ──
  const [timeline, setTimeline] = React.useState<ISyncTimeline[]>([]);
  const [liveCode, setLiveCode] = React.useState<string | undefined>();
  const [isLoadingTimeline, setIsLoadingTimeline] = React.useState(false);

  // ── Load project ──
  React.useEffect(() => {
    if (!id) return;
    setLoading(true);
    ctx.service
      .getById(parseInt(id, 10))
      .then((p) => {
        setProject(p);
        if (!p) setError("Không tìm thấy dự án.");
      })
      .catch(() => setError("Lỗi khi tải dự án."))
      .finally(() => setLoading(false));
  }, [id]);

  // ── Cập nhật breadcrumb ──
  React.useEffect(() => {
    if (!project?.title) return;
    const currentLabel = (location.state as any)?.breadcrumbLabel;
    if (currentLabel !== project.title) {
      navigate(location.pathname, {
        replace: true,
        state: { ...(location.state as object), breadcrumbLabel: project.title },
      });
    }
  }, [project?.title]);

  // ── Load timeline khi chuyển sang tab sync ──
  React.useEffect(() => {
    if (activeTab !== "sync" || !project) return;
    if (!project.projectCode) return;
    setIsLoadingTimeline(true);
    ctx.syncService
      .getLiveStatus(project)
      .then((status) => {
        setTimeline(ctx.syncService.buildTimeline(status));
        setLiveCode(status?.code);
      })
      .catch(() => {
        setTimeline(ctx.syncService.buildTimeline(null));
      })
      .finally(() => setIsLoadingTimeline(false));
  }, [activeTab, project?.projectCode]);

  const canEdit = project ? ctx.canEditProject(project) : false;

  // ── Permissions ──
  const isManager = ctx.scopeInfo?.role === SRMRole.Manager;
  const isApproved = !!project?.isSyncedFromPMS;
  const hasToken = !!project?.projectCode;
  const showFollowButton = isManager && !isApproved && project;
  const followButtonLabel = hasToken ? "Chọn lại dự án theo dõi" : "Bật theo dõi";

  // ── Follow handlers ──
  const openFollowDialog = React.useCallback(async () => {
    if (!project) return;
    setIsSearching(true);
    setIsDialogOpen(true);
    try {
      const results = await ctx.syncService.findCandidates(project);
      setCandidates(results);
    } catch {
      toast.error("Không thể tìm kiếm dự án APC. Vui lòng kiểm tra kết nối.");
      setIsDialogOpen(false);
    } finally {
      setIsSearching(false);
    }
  }, [project, ctx.syncService]);

  const handleFollowConfirm = React.useCallback(
    async (selectedProjectId: string) => {
      if (!project) return;
      setIsConfirming(true);
      try {
        const isReselect = !!project.projectCode;
        const updated = await ctx.service.followProject(
          project.id,
          selectedProjectId,
          ctx.syncRepo,
          isReselect
        );
        setIsDialogOpen(false);
        setProject(updated);
        ctx.updateProjectInList(updated.id, updated);
        setActiveTab("sync");
        toast.success(
          isReselect ? "Đã cập nhật dự án theo dõi." : "Đã bật theo dõi dự án thành công."
        );
      } catch (err: any) {
        toast.error(err?.message ?? "Có lỗi xảy ra, vui lòng thử lại.");
      } finally {
        setIsConfirming(false);
      }
    },
    [project, ctx]
  );

  // ── Mobile layout ─────────────────────────────────────────────────────────
  if (isMobile) {
    return (
      <DataLoader loading={loading} loadingMessage="Đang tải dự án..." showBackButton={false}>
        <div style={mobilePageStyle}>
          <InlineAlert type="error" message={error} />

          {project && (
            <>
              {/* ── Mobile sticky header: Quay lại + tên dự án ── */}
              <div style={{
                position: "sticky", top: 0, zIndex: 20,
                backgroundColor: "#fff",
                borderBottom: "1px solid #e5e7eb",
              }}>
                {/* Back row */}
                <div style={{
                  display: "flex", alignItems: "center", gap: 10,
                  padding: "10px 16px 0",
                }}>
                  <BackButton label="Quay lại" onClick={() => navigate("/projects")} />
                  <span style={{
                    fontSize: 15, fontWeight: 700, color: "#111827",
                    whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis",
                    flex: 1,
                  }}>
                    {project.title}
                  </span>
                </div>

                {/* Tab bar */}
                <TabBar
                  tabs={MOBILE_TABS}
                  activeId={activeTab}
                  onChange={setActiveTab}
                />
              </div>

              {/* ── Tab content ── */}
              <div style={{ overflowY: "auto" }}>
                {/* Tab Chi tiết */}
                {activeTab === "detail" && (
                  <div style={{ backgroundColor: "#fff", margin: "12px", borderRadius: 12, border: "1px solid #e5e7eb", overflow: "hidden" }}>
                    {/* Card header */}
                    <div style={{ padding: "12px 16px", borderBottom: "1px solid #f3f4f6", backgroundColor: "#f9fafb" }}>
                      <p style={{ margin: "0 0 2px", fontSize: 11, color: "#9ca3af", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.04em" }}>Tên dự án</p>
                      <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "#111827" }}>{project.title}</p>
                    </div>
                    <MobileDetailTab project={project} />
                  </div>
                )}

                {/* Tab Lịch sử */}
                {activeTab === "history" && (
                  <div style={{ margin: "12px" }}>
                    <HistoryTimeline histories={project.histories || []} compact />
                  </div>
                )}

                {/* Tab Đồng bộ — Mobile specific */}
                {activeTab === "sync" && (
                  <div style={{ backgroundColor: "#fff", margin: "12px", borderRadius: 12, border: "1px solid #e5e7eb", overflow: "hidden" }}>
                    <MobileSyncProgressTab
                      project={project}
                      onOpenFollowDialog={openFollowDialog}
                      isLoadingTimeline={isLoadingTimeline}
                      timeline={timeline}
                      liveCode={liveCode}
                      showFollowButton={!!showFollowButton}
                      isSearching={isSearching}
                    />
                  </div>
                )}
              </div>

              {/* ── Mobile FAB: Sửa ── */}
              {canEdit && (
                <button
                  type="button"
                  onClick={() => navigate(`/projects/edit/${project.id}`)}
                  title="Sửa dự án"
                  style={{
                    position: "fixed",
                    bottom: 24,
                    right: 20,
                    width: 52,
                    height: 52,
                    borderRadius: "50%",
                    background: "#006aad",
                    border: "none",
                    boxShadow: "0 4px 16px rgba(0,106,173,0.40), 0 2px 6px rgba(0,0,0,0.18)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                    zIndex: 100,
                  }}
                >
                  <Icon iconName="Edit" style={{ fontSize: 20, color: "#fff" }} />
                </button>
              )}

              {/* ── Mobile: Nút Bật theo dõi (nếu cần) ── */}
              {showFollowButton && activeTab === "sync" && !project.projectCode && (
                <div style={{ position: "fixed", bottom: 88, right: 20, zIndex: 100 }}>
                  <button
                    id="btn-follow-project-mobile"
                    type="button"
                    style={{
                      background: "#fff",
                      border: "1px solid #006aad",
                      color: "#006aad",
                      borderRadius: 24,
                      padding: "10px 18px",
                      fontSize: 13,
                      fontWeight: 600,
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      boxShadow: "0 2px 8px rgba(0,106,173,0.25)",
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                    }}
                    onClick={openFollowDialog}
                    disabled={isSearching}
                  >
                    {isSearching ? <Spinner size={1} /> : <Icon iconName="Sync" />}
                    {isSearching ? "Đang tìm..." : followButtonLabel}
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* ── Follow Dialog ── */}
        <SyncConfirmDialog
          isOpen={isDialogOpen}
          candidates={candidates}
          isSearching={isSearching}
          isConfirming={isConfirming}
          mode={hasToken ? "reselect" : "follow"}
          onConfirm={handleFollowConfirm}
          onDismiss={() => !isConfirming && setIsDialogOpen(false)}
        />
      </DataLoader>
    );
  }

  // ── Desktop layout ────────────────────────────────────────────────────────
  return (
    <DataLoader loading={loading} loadingMessage="Đang tải dự án..." showBackButton={false}>
      <div style={pageStyle}>
        {/* ── Header ── */}
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 20 }}>
          <BackButton label="Quay lại" onClick={() => navigate("/projects")} />

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {showFollowButton && (
              <button
                id="btn-follow-project"
                type="button"
                className={formControlStyles.buttonGhost}
                style={{ whiteSpace: "nowrap" }}
                onClick={openFollowDialog}
                disabled={isSearching}
              >
                {isSearching ? (
                  <Spinner size={1} />
                ) : (
                  <Icon iconName="Sync" style={{ marginRight: 6 }} />
                )}
                {isSearching ? "Đang tìm..." : followButtonLabel}
              </button>
            )}
            {canEdit && project && (
              <button
                type="button"
                className={formControlStyles.buttonPrimary}
                style={{ whiteSpace: "nowrap" }}
                onClick={() => navigate(`/projects/edit/${project.id}`)}
              >
                <Icon iconName="Edit" style={{ marginRight: 6 }} />
                Sửa
              </button>
            )}
          </div>
        </div>

        <InlineAlert type="error" message={error} />

        {project && (
          <div style={{ display: "flex", gap: 24, marginTop: 16, alignItems: "flex-start" }}>
            {/* Left Column */}
            <div style={{ width: 280, flexShrink: 0, backgroundColor: "#fff", border: "1px solid #e5e7eb", borderRadius: 8, padding: 20 }}>
              {/* Sync status badge */}
              <div style={{ marginBottom: 16 }}>
                <SyncStatusBadge status={project.syncCodeStatus ?? "none"} />
              </div>

              {/* Mã DA (chỉ hiển thị khi approved) */}
              {project.isSyncedFromPMS && project.projectCode && (
                <Field
                  label="Mã DA"
                  value={<span style={{ fontWeight: 600, color: "#059669" }}>{project.projectCode}</span>}
                />
              )}
              <Field label="Mã nội bộ" value={project.internalCode || "—"} />
              <Field
                label="Tên dự án"
                value={<span style={{ fontWeight: 600, color: "#006aad" }}>{project.title}</span>}
              />
              <Field label="Bắt đầu" value={project.startDate ? convertToVietnameseFormat(project.startDate) : "—"} />
              <Field label="Cập nhật gần nhất" value={project.modifiedAt ? convertToVietnameseFormat(project.modifiedAt) : "—"} />
              <Field label="Trạng thái" value={project.statusTitle} />
            </div>

            {/* Right Column */}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ backgroundColor: "#fff", border: "1px solid #e5e7eb", borderRadius: 8, overflow: "hidden" }}>
                <div style={{ borderBottom: "1px solid #e5e7eb", backgroundColor: "#f9fafb" }}>
                  <TabBar tabs={TABS} activeId={activeTab} onChange={setActiveTab} />
                </div>

                <div>
                  {activeTab === "detail" && (
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr" }}>
                      <HField label="Khách hàng" value={project.customer} />
                      <HField label="BU" value={project.businessUnitCode} />
                      <HField label="Giai đoạn" value={project.milestoneTitle} />
                      <HField label="Tiến độ" value={project.progressTitle} />
                      <HField label="AM" value={project.am} />
                      <HField label="Phụ trách" value={project.leaderName} />
                      <HField label="Miêu tả" value={project.description} fullWidth alignTop />
                      {project.memberNames && project.memberNames.length > 0 && (
                        <HField label="Thành viên" value={project.memberNames.join(", ")} fullWidth />
                      )}
                      {project.technologyTitles && project.technologyTitles.length > 0 && (
                        <HField label="Công nghệ" value={project.technologyTitles.join(", ")} fullWidth />
                      )}
                    </div>
                  )}

                  {activeTab === "sync" && (
                    <SyncProgressTab
                      project={project}
                      onOpenFollowDialog={openFollowDialog}
                      isLoadingTimeline={isLoadingTimeline}
                      timeline={timeline}
                      liveCode={liveCode}
                    />
                  )}

                  {activeTab === "history" && (
                    <div style={{ padding: 24 }}>
                      <HistoryTimeline histories={project.histories || []} />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Follow Dialog ── */}
      <SyncConfirmDialog
        isOpen={isDialogOpen}
        candidates={candidates}
        isSearching={isSearching}
        isConfirming={isConfirming}
        mode={hasToken ? "reselect" : "follow"}
        onConfirm={handleFollowConfirm}
        onDismiss={() => !isConfirming && setIsDialogOpen(false)}
      />
    </DataLoader>
  );
};

export default ProjectDetailPage;

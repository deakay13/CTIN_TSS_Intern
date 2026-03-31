import * as React from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { Icon } from "@fluentui/react/lib/Icon";
import { TooltipHost } from "@fluentui/react/lib/Tooltip";
import { useProjectContext } from "../../context/ProjectContext";
import { BackButton, DataLoader, InlineAlert, formControlStyles } from "@core/ui";
import TabBar, { type TabItem } from "@core/ui/tabs/Tab";
import type { IAPCProject, IAPCProjectCode } from "../../models/IApcProject";
import type { IProject, IProjectHistoryEvent } from "../../models/IProject";
import { convertToVietnameseFormat } from "@core/helper";
import type { ISyncTimelineStep } from "../../services/SyncService";
import SyncConfirmDialog from "../../components/SyncConfirmDialog/SyncConfirmDialog";
import SyncTimeline from "../../components/SyncTimeline/SyncTimeline";

const pageStyle: React.CSSProperties = {
  padding: "24px",
  maxWidth: 900,
  margin: "0 auto",
  paddingBottom: 0,
};

const TABS: TabItem[] = [
  { id: "detail", label: "Chi tiết" },
  { id: "history", label: "Lịch sử" },
];

const Field: React.FC<{
  label: string;
  value: React.ReactNode;
  fullWidth?: boolean;
}> = ({ label, value, fullWidth }) => (
  <div style={{ gridColumn: fullWidth ? "1 / -1" : undefined, marginBottom: 16 }}>
    <p style={{ margin: 0, fontSize: 13, color: "#6b7280", fontWeight: 500 }}>
      {label}
    </p>
    <div
      style={{
        margin: "4px 0 0",
        fontSize: 14,
        color: "#111827",
        fontWeight: 500,
        wordBreak: "break-word",
      }}
    >
      {value || "—"}
    </div>
  </div>
);

const HField: React.FC<{
  label: string;
  value: React.ReactNode;
  fullWidth?: boolean;
  alignTop?: boolean;
}> = ({ label, value, fullWidth, alignTop }) => (
  <div
    style={{
      gridColumn: fullWidth ? "1 / -1" : undefined,
      display: fullWidth ? "block" : "flex",
      alignItems: alignTop ? "flex-start" : "center",
      padding: "12px 16px",
      borderBottom: "1px solid #f3f4f6",
    }}
  >
    <div
      style={{
        minWidth: 140,
        fontSize: 13,
        color: "#6b7280",
        fontWeight: 500,
        marginBottom: fullWidth ? 6 : 0,
      }}
    >
      {label}
    </div>
    <div
      style={{
        flex: 1,
        fontSize: 14,
        color: "#111827",
        fontWeight: 500,
        wordBreak: "break-word",
      }}
    >
      {value || "—"}
    </div>
  </div>
);

const HistoryTimeline: React.FC<{ histories: IProjectHistoryEvent[] }> = ({
  histories,
}) => {
  if (!histories || histories.length === 0) {
    return (
      <div style={{ padding: "40px 0", textAlign: "center", color: "#6b7280" }}>
        <Icon
          iconName="History"
          style={{
            fontSize: 32,
            display: "block",
            margin: "0 auto 12px",
            color: "#d1d5db",
          }}
        />
        <p style={{ margin: 0, fontWeight: 500 }}>Chưa có lịch sử hoạt động</p>
      </div>
    );
  }

  const sorted = [...histories].sort(
    (first, second) =>
      new Date(second.timestamp).getTime() - new Date(first.timestamp).getTime(),
  );

  return (
    <div style={{ position: "relative", paddingLeft: 16, paddingTop: 16 }}>
      <div
        style={{
          position: "absolute",
          left: 21,
          top: 24,
          bottom: 0,
          width: 2,
          backgroundColor: "#e5e7eb",
        }}
      />
      {sorted.map((item, index) => (
        <div
          key={index}
          style={{ position: "relative", marginBottom: 24, paddingLeft: 32 }}
        >
          <div
            style={{
              position: "absolute",
              left: -1,
              top: 4,
              width: 12,
              height: 12,
              borderRadius: "50%",
              border: "2px solid #006aad",
              backgroundColor: "#fff",
              zIndex: 1,
            }}
          />
          <TooltipHost content={item.details || "Không có chi tiết"}>
            <div
              style={{
                backgroundColor: "#fff",
                border: "1px solid #e5e7eb",
                borderRadius: 8,
                padding: 16,
              }}
            >
              <p
                style={{
                  margin: "0 0 6px",
                  fontWeight: 500,
                  fontSize: 14,
                  color: "#111827",
                }}
              >
                {item.action}
              </p>
              <p style={{ margin: 0, fontSize: 13, color: "#9ca3af" }}>
                (
                {new Date(item.timestamp).toLocaleString("vi-VN", {
                  hour: "2-digit",
                  minute: "2-digit",
                  day: "2-digit",
                  month: "2-digit",
                  year: "numeric",
                })}
                ) - {item.actorName}
              </p>
              {item.details && (
                <p
                  style={{
                    margin: "8px 0 0",
                    fontSize: 13,
                    color: "#4b5563",
                    whiteSpace: "pre-line",
                    wordBreak: "break-word",
                  }}
                >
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

function getSyncStatusDisplay(project?: IProject): {
  text: string;
  color: string;
} {
  if (!project?.isSyncedFromPMS) {
    return { text: "Chưa theo dõi", color: "#6b7280" };
  }

  if (project.syncCodeStatus === "Approved" && project.projectCode) {
    return { text: "Đã cấp mã", color: "#16a34a" };
  }

  if (
    project.syncCodeStatus === "PendingBUApproval" ||
    project.syncCodeStatus === "PendingBODApproval"
  ) {
    return { text: "Chờ xác nhận", color: "#2563eb" };
  }

  return { text: "Đang theo dõi", color: "#2563eb" };
}

const ProjectDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const ctx = useProjectContext();
  const navigate = useNavigate();
  const location = useLocation();

  const [project, setProject] = React.useState<IProject | undefined>();
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [activeTab, setActiveTab] = React.useState("detail");
  const [syncSearching, setSyncSearching] = React.useState(false);
  const [syncSaving, setSyncSaving] = React.useState(false);
  const [syncDialogOpen, setSyncDialogOpen] = React.useState(false);
  const [syncCandidates, setSyncCandidates] = React.useState<IAPCProject[]>([]);
  const [timelineSteps, setTimelineSteps] = React.useState<ISyncTimelineStep[]>([]);
  const [syncError, setSyncError] = React.useState<string | null>(null);
  const [liveCodeStatus, setLiveCodeStatus] = React.useState<IAPCProjectCode | null>(null);

  React.useEffect(() => {
    if (!id) return;

    setLoading(true);
    ctx.service
      .getById(parseInt(id, 10))
      .then((loadedProject) => {
        setProject(loadedProject);
        if (!loadedProject) {
          setError("Không tìm thấy dự án.");
        }
      })
      .catch(() => setError("Lỗi khi tải dự án."))
      .finally(() => setLoading(false));
  }, [ctx.service, id]);

  React.useEffect(() => {
    if (!project?.title) return;

    const currentLabel = (location.state as { breadcrumbLabel?: string } | null)?.breadcrumbLabel;
    if (currentLabel !== project.title) {
      navigate(location.pathname, {
        replace: true,
        state: { ...(location.state as object), breadcrumbLabel: project.title },
      });
    }
  }, [location.pathname, location.state, navigate, project?.title]);

  React.useEffect(() => {
    if (activeTab === "sync" && !project?.isSyncedFromPMS) {
      setActiveTab("detail");
    }
  }, [activeTab, project?.isSyncedFromPMS]);

  React.useEffect(() => {
    let cancelled = false;

    const loadSyncState = async () => {
      if (!project?.isSyncedFromPMS) {
        setLiveCodeStatus(null);
        setTimelineSteps([]);
        return;
      }

      try {
        const codeStatus = await ctx.syncService.getProjectCodeStatus(project);
        const apcProject = await ctx.syncService.getApcProject(project, codeStatus);

        if (cancelled) return;

        setLiveCodeStatus(codeStatus);
        setTimelineSteps(ctx.syncService.buildTimeline(project, apcProject, codeStatus));
        setSyncError(null);
      } catch {
        if (cancelled) return;

        setLiveCodeStatus(null);
        setTimelineSteps([]);
        setSyncError("Không thể tải tiến trình đồng bộ.");
      }
    };

    void loadSyncState();

    return () => {
      cancelled = true;
    };
  }, [ctx.syncService, project]);

  const canEdit = project ? ctx.canEditProject(project) : false;
  const syncStatusDisplay = getSyncStatusDisplay(project);
  const canOpenFollowDialog =
    !!project &&
    ctx.isManager &&
    (!project.isSyncedFromPMS || project.syncCodeStatus !== "Approved");

  const displayTabs = React.useMemo(() => {
    const baseTabs = [...TABS];
    if (project?.isSyncedFromPMS) {
      baseTabs.push({ id: "sync", label: "Tiến trình đồng bộ" });
    }
    return baseTabs;
  }, [project?.isSyncedFromPMS]);

  const openFollowDialog = React.useCallback(async () => {
    if (!project) return;

    setSyncError(null);
    setSyncSearching(true);
    try {
      const candidates = await ctx.syncService.findCandidates(project);
      setSyncCandidates(candidates);
      setSyncDialogOpen(true);
    } catch {
      setSyncError("Không thể tìm kiếm dự án APC.");
    } finally {
      setSyncSearching(false);
    }
  }, [ctx.syncService, project]);

  const handleFollowConfirm = React.useCallback(
    async (selected: IAPCProject) => {
      if (!project) return;

      setSyncDialogOpen(false);
      setSyncSaving(true);
      setSyncError(null);

      try {
        const followFn =
          ctx.service.followProject?.bind(ctx.service) ||
          ctx.service.syncProject?.bind(ctx.service);

        if (!followFn) {
          throw new Error("Follow action is not available.");
        }

        const updatedProject = await followFn(
          project.id,
          selected.projectId,
          `Theo dõi dự án APC: ${selected.projectName} (${selected.projectId})`,
          selected.projectName,
        );

        setProject(updatedProject);
        ctx.updateProjectInList(updatedProject.id, updatedProject);
        setActiveTab("sync");
      } catch {
        setSyncError("Không thể lưu theo dõi dự án. Vui lòng thử lại.");
      } finally {
        setSyncSaving(false);
      }
    },
    [ctx, project],
  );

  return (
    <DataLoader
      loading={loading}
      loadingMessage="Đang tải dự án..."
      showBackButton={false}
    >
      <div style={pageStyle}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginBottom: 20,
          }}
        >
          <BackButton label="Quay lại" onClick={() => navigate("/projects")} />

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            {project && canOpenFollowDialog && (
              <button
                type="button"
                className={formControlStyles.buttonSecondary}
                style={{ minWidth: 140, whiteSpace: "nowrap" }}
                disabled={syncSearching || syncSaving}
                onClick={openFollowDialog}
              >
                <Icon iconName="Sync" style={{ marginRight: 6, fontSize: 12 }} />
                {syncSearching
                  ? "Đang tìm..."
                  : project.isSyncedFromPMS
                    ? "Chọn lại dự án theo dõi"
                    : "Bật theo dõi"}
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
          <div
            style={{
              display: "flex",
              gap: 24,
              marginTop: 16,
              alignItems: "flex-start",
            }}
          >
            <div
              style={{
                width: 280,
                flexShrink: 0,
                backgroundColor: "#fff",
                border: "1px solid #e5e7eb",
                borderRadius: 8,
                padding: 20,
              }}
            >
              <Field
                label="Trạng thái đồng bộ"
                value={
                  <span style={{ color: syncStatusDisplay.color }}>
                    {syncStatusDisplay.text}
                  </span>
                }
              />
              <Field
                label="Mã DA"
                value={
                  <span style={{ fontWeight: 600, color: "#059669" }}>
                    {project.projectCode || "—"}
                  </span>
                }
              />
              <Field label="Mã nội bộ" value={project.internalCode || "—"} />
              <Field
                label="Tên dự án"
                value={<span style={{ fontWeight: 600, color: "#006aad" }}>{project.title}</span>}
              />
              <Field
                label="Bắt đầu"
                value={
                  project.startDate
                    ? convertToVietnameseFormat(project.startDate)
                    : "—"
                }
              />
              <Field
                label="Cập nhật gần nhất"
                value={
                  project.modifiedAt
                    ? convertToVietnameseFormat(project.modifiedAt)
                    : "—"
                }
              />
              <Field label="Trạng thái" value={project.statusTitle} />
            </div>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                style={{
                  backgroundColor: "#fff",
                  border: "1px solid #e5e7eb",
                  borderRadius: 8,
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    borderBottom: "1px solid #e5e7eb",
                    backgroundColor: "#f9fafb",
                  }}
                >
                  <TabBar
                    tabs={displayTabs}
                    activeId={activeTab}
                    onChange={setActiveTab}
                  />
                </div>

                <div style={{ padding: 0 }}>
                  {activeTab === "detail" && (
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr" }}>
                      <HField label="Khách hàng" value={project.customer} />
                      <HField label="BU" value={project.businessUnitCode} />
                      <HField label="Giai đoạn" value={project.milestoneTitle} />
                      <HField label="Tiến độ" value={project.progressTitle} />
                      <HField label="AM" value={project.am} />
                      <HField label="Phụ trách" value={project.leaderName} />
                      <HField
                        label="Miêu tả"
                        value={project.description}
                        fullWidth
                        alignTop
                      />

                      {project.memberNames && project.memberNames.length > 0 && (
                        <HField
                          label="Thành viên"
                          value={project.memberNames.join(", ")}
                          fullWidth
                        />
                      )}
                      {project.technologyTitles &&
                        project.technologyTitles.length > 0 && (
                          <HField
                            label="Công nghệ"
                            value={project.technologyTitles.join(", ")}
                            fullWidth
                          />
                        )}
                    </div>
                  )}

                  {activeTab === "history" && (
                    <div style={{ padding: 24 }}>
                      <HistoryTimeline histories={project.histories || []} />
                    </div>
                  )}

                  {activeTab === "sync" && (
                    <div style={{ padding: "16px 24px" }}>
                      {syncError && (
                        <div style={{ marginBottom: 16 }}>
                          <InlineAlert type="error" message={syncError} />
                        </div>
                      )}
                      {timelineSteps.length > 0 ? (
                        <SyncTimeline steps={timelineSteps} />
                      ) : (
                        <div
                          style={{
                            textAlign: "center",
                            color: "#6b7280",
                            padding: "40px 0",
                          }}
                        >
                          Không thể tải tiến trình đồng bộ.
                        </div>
                      )}

                      {liveCodeStatus?.status && (
                        <div
                          style={{
                            marginTop: 16,
                            padding: "12px 16px",
                            borderRadius: 8,
                            backgroundColor: "#f9fafb",
                            border: "1px solid #e5e7eb",
                            fontSize: 13,
                            color: "#4b5563",
                          }}
                        >
                          Trạng thái hiện tại:{" "}
                          <strong style={{ color: syncStatusDisplay.color }}>
                            {liveCodeStatus.status}
                          </strong>
                          {project.projectCode && (
                            <>
                              {" "}
                              · Mã DA:{" "}
                              <strong style={{ color: "#059669" }}>
                                {project.projectCode}
                              </strong>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {syncDialogOpen && project && (
        <SyncConfirmDialog
          amName={project.am || ""}
          bu={project.businessUnitCode || ""}
          customer={project.customer || ""}
          candidates={syncCandidates}
          onCancel={() => setSyncDialogOpen(false)}
          onConfirm={handleFollowConfirm}
        />
      )}
    </DataLoader>
  );
};

export default ProjectDetailPage;

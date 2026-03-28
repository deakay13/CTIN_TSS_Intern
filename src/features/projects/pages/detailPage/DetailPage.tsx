import * as React from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Icon } from "@fluentui/react/lib/Icon";
import { useProjectContext } from "../../context/ProjectContext";
import { DataLoader, InlineAlert, BackButton, formControlStyles } from "@core/ui";
import TabBar, { type TabItem } from "@core/ui/tabs/Tab";
import type { IProject } from "../../models/IProject";
import { convertToVietnameseFormat } from "@core/helper";

// ── Styles ────────────────────────────────────────────────────────────────────
const pageStyle: React.CSSProperties = {
  padding: "24px",
  maxWidth: 900,
  margin: "0 auto",
};
const headerStyle: React.CSSProperties = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "flex-start",
  marginBottom: 24,
};
const titleBlockStyle: React.CSSProperties = {
  display: "flex",
  flexDirection: "column",
  gap: 4,
};
const h2Style: React.CSSProperties = { margin: 0, fontSize: 20, fontWeight: 700, color: "#111827" };
const codeStyle: React.CSSProperties = { margin: 0, fontSize: 13, color: "#6b7280" };

// ── Field renderer ────────────────────────────────────────────────────────────
const Field: React.FC<{ label: string; value: React.ReactNode; fullWidth?: boolean }> = ({
  label,
  value,
  fullWidth,
}) => (
  <div style={{ gridColumn: fullWidth ? "1 / -1" : undefined }}>
    <p style={{ margin: 0, fontSize: 12, color: "#9ca3af", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>
      {label}
    </p>
    <p style={{ margin: "4px 0 0", fontSize: 14, color: "#111827", wordBreak: "break-word" }}>
      {value || "—"}
    </p>
  </div>
);

// ── Section wrapper ────────────────────────────────────────────────────────────
const Section: React.FC<{ icon: string; title: string; children: React.ReactNode }> = ({
  icon,
  title,
  children,
}) => (
  <div style={{ marginBottom: 28 }}>
    <h3
      style={{
        margin: "0 0 16px 0",
        fontSize: 14,
        fontWeight: 600,
        color: "#374151",
        paddingBottom: 10,
        borderBottom: "1px solid #e5e7eb",
        display: "flex",
        alignItems: "center",
        gap: 8,
      }}
    >
      <Icon iconName={icon} style={{ color: "#006aad" }} />
      {title}
    </h3>
    <div
      style={{
        display: "grid",
        gridTemplateColumns: "1fr 1fr",
        gap: "14px 24px",
      }}
    >
      {children}
    </div>
  </div>
);

// ── Badge ─────────────────────────────────────────────────────────────────────
const SyncBadge: React.FC<{ synced: boolean }> = ({ synced }) => (
  <span
    style={{
      display: "inline-block",
      padding: "4px 12px",
      borderRadius: 9999,
      fontSize: 12,
      fontWeight: 500,
      background: synced ? "#dcfce7" : "#f3f4f6",
      color: synced ? "#15803d" : "#6b7280",
      border: `1px solid ${synced ? "#bbf7d0" : "#e5e7eb"}`,
    }}
  >
    {synced ? "Đã đồng bộ PMS" : "Chưa đồng bộ"}
  </span>
);

// ── Sync Progress Block ───────────────────────────────────────────────────────
const SyncProgressTracker: React.FC<{
  isSynced: boolean;
  lastSyncAt?: string;
}> = ({ isSynced, lastSyncAt }) => {
  if (!isSynced) {
    return (
      <div
        style={{
          marginBottom: 24,
          padding: 16,
          backgroundColor: "#f9fafb",
          border: "1px dashed #d1d5db",
          borderRadius: 8,
          display: "flex",
          alignItems: "center",
          gap: 12,
        }}
      >
        <Icon iconName="Sync" style={{ fontSize: 24, color: "#9ca3af" }} />
        <div>
          <h4 style={{ margin: 0, fontSize: 14, color: "#374151" }}>Chưa đồng bộ PMS</h4>
          <p style={{ margin: "4px 0 0", fontSize: 13, color: "#6b7280" }}>
            Dự án này được tạo thủ công hoặc chưa liên kết với hệ thống quản lý dự án (PMS).
          </p>
        </div>
      </div>
    );
  }

  return (
    <div
      style={{
        marginBottom: 24,
        padding: 16,
        backgroundColor: "#f0fdf4",
        border: "1px solid #bbf7d0",
        borderRadius: 8,
        display: "flex",
        alignItems: "center",
        gap: 12,
      }}
    >
      <Icon iconName="CloudCheck" style={{ fontSize: 24, color: "#16a34a" }} />
      <div>
        <h4 style={{ margin: 0, fontSize: 14, color: "#166534" }}>Kết nối PMS đang hoạt động</h4>
        <p style={{ margin: "4px 0 0", fontSize: 13, color: "#15803d" }}>
          Thông tin cấu trúc dự án và khách hàng được quản lý bởi PMS.
          {lastSyncAt && (
            <span style={{ display: "block", marginTop: 4, fontWeight: 500 }}>
              Đồng bộ lần cuối: {new Date(lastSyncAt).toLocaleString("vi-VN")}
            </span>
          )}
        </p>
      </div>
    </div>
  );
};

// ── Tabs config ───────────────────────────────────────────────────────────────
const TABS: TabItem[] = [
  { id: "detail", label: "Chi tiết" },
  { id: "history", label: "Lịch sử thay đổi", disabled: true },
];

// ── Main component ────────────────────────────────────────────────────────────
const ProjectDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const ctx = useProjectContext();
  const navigate = useNavigate();

  const [project, setProject] = React.useState<IProject | undefined>();
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [activeTab, setActiveTab] = React.useState("detail");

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

  const canEdit = project ? ctx.canEditProject(project) : false;

  return (
    <DataLoader
      loading={loading}
      loadingMessage="Đang tải dự án..."
      showBackButton={false}
    >
      <div style={pageStyle}>
        {/* ── Header ── */}
        <div style={headerStyle}>
          <div style={titleBlockStyle}>
            <BackButton label="Quay lại" onClick={() => navigate("/projects")} />
            <div style={{ marginTop: 8 }}>
              <h2 style={h2Style}>{project?.title ?? "Chi tiết dự án"}</h2>
              <p style={codeStyle}>
                Mã: {project?.internalCode || project?.projectCode || "—"}
              </p>
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8 }}>
            {project && <SyncBadge synced={project.isSyncedFromPMS} />}
            {canEdit && project && (
              <button
                type="button"
                className={formControlStyles.buttonPrimary}
                onClick={() => navigate(`/projects/edit/${project.id}`)}
              >
                <Icon iconName="Edit" style={{ marginRight: 6 }} />
                Chỉnh sửa
              </button>
            )}
          </div>
        </div>

        <InlineAlert type="error" message={error} />

        {/* ── Tabs ── */}
        <TabBar
          tabs={TABS}
          activeId={activeTab}
          onChange={setActiveTab}
        />

        <div style={{ marginTop: 24 }}>
          {/* ── Detail tab ── */}
          {activeTab === "detail" && project && (
            <>
              <SyncProgressTracker
                isSynced={project.isSyncedFromPMS}
                lastSyncAt={project.lastSyncAt}
              />

              <Section icon="Info" title="Thông tin chung">
                <Field label="Tên dự án" value={project.title} fullWidth />
                <Field label="Mã nội bộ" value={project.internalCode || project.projectCode} />
                <Field label="Business Unit" value={project.businessUnitCode} />
                <Field label="Khách hàng" value={project.customer} />
                <Field label="AM phụ trách" value={project.am} />
              </Section>

              <Section icon="Tag" title="Trạng thái & phân loại">
                <Field label="Giai đoạn" value={project.milestoneTitle} />
                <Field label="Tiến độ" value={project.progressTitle} />
                <Field label="Trạng thái" value={project.statusTitle} />
                <Field
                  label="Ngày bắt đầu"
                  value={project.startDate ? convertToVietnameseFormat(project.startDate) : "—"}
                />
              </Section>

              <Section icon="People" title="Nhân sự">
                <Field label="Người phụ trách" value={project.leaderName} />
                <Field
                  label="Thành viên"
                  value={project.memberNames?.join(", ")}
                  fullWidth
                />
              </Section>

              {(project.technologyTitles?.length || project.description) && (
                <Section icon="Code" title="Công nghệ & mô tả">
                  {project.technologyTitles && project.technologyTitles.length > 0 && (
                    <Field
                      label="Công nghệ"
                      value={project.technologyTitles.join(", ")}
                      fullWidth
                    />
                  )}
                  {project.description && (
                    <Field label="Mô tả" value={project.description} fullWidth />
                  )}
                </Section>
              )}

              <Section icon="Clock" title="Thông tin hệ thống">
                <Field
                  label="Ngày tạo"
                  value={project.createdAt ? convertToVietnameseFormat(project.createdAt) : "—"}
                />
                <Field
                  label="Cập nhật lần cuối"
                  value={project.modifiedAt ? convertToVietnameseFormat(project.modifiedAt) : "—"}
                />
              </Section>
            </>
          )}

          {/* ── History tab ── */}
          {activeTab === "history" && (
            <div style={{ color: "#9ca3af", textAlign: "center", padding: "64px 0" }}>
              <Icon iconName="History" style={{ fontSize: 40, display: "block", margin: "0 auto 12px" }} />
              <p style={{ margin: 0, fontWeight: 500 }}>Lịch sử thay đổi sẽ được triển khai sau.</p>
            </div>
          )}
        </div>
      </div>
    </DataLoader>
  );
};

export default ProjectDetailPage;

import * as React from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Icon } from "@fluentui/react/lib/Icon";
import { Callout, DirectionalHint } from "@fluentui/react/lib/Callout";
import { TooltipHost } from "@fluentui/react/lib/Tooltip";
import { useProjectContext } from "../../context/ProjectContext";
import { DataLoader, InlineAlert, BackButton, formControlStyles } from "@core/ui";
import TabBar, { type TabItem } from "@core/ui/tabs/Tab";
import type { IProject, IProjectHistoryEvent } from "../../models/IProject";
import { convertToVietnameseFormat } from "@core/helper";

// ── Styles ────────────────────────────────────────────────────────────────────
const pageStyle: React.CSSProperties = {
  padding: "24px",
  maxWidth: 900,
  margin: "0 auto",
  paddingBottom: 0,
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
const Field: React.FC<{ label: string; value: React.ReactNode; fullWidth?: boolean; vertical?: boolean }> = ({
  label,
  value,
  fullWidth,
  vertical = true,
}) => (
  <div style={{ gridColumn: fullWidth ? "1 / -1" : undefined, marginBottom: 16 }}>
    <p style={{ margin: 0, fontSize: 13, color: "#6b7280", fontWeight: 500 }}>
      {label}
    </p>
    <div style={{ margin: "4px 0 0", fontSize: 14, color: "#111827", fontWeight: 500, wordBreak: "break-word" }}>
      {value || "—"}
    </div>
  </div>
);

// ── Horizontal Field (For Right Pane Grid) ──────────────────────────────────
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

// ── Tabs config ───────────────────────────────────────────────────────────────
const TABS: TabItem[] = [
  { id: "detail", label: "Chi tiết" },
  { id: "history", label: "Lịch sử" },
];

// ── History Timeline Component ────────────────────────────────────────────────
const HistoryTimeline: React.FC<{ histories: IProjectHistoryEvent[] }> = ({ histories }) => {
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

  return (
    <div style={{ position: "relative", paddingLeft: 16, paddingTop: 16 }}>
      <div style={{ position: "absolute", left: 21, top: 24, bottom: 0, width: 2, backgroundColor: "#e5e7eb" }} />
      {sorted.map((item, idx) => (
        <div key={idx} style={{ position: "relative", marginBottom: 24, paddingLeft: 32 }}>
          <div
            style={{
              position: "absolute", left: -1, top: 4, width: 12, height: 12,
              borderRadius: "50%", border: "2px solid #006aad", backgroundColor: "#fff", zIndex: 1
            }}
          />
          <TooltipHost content={item.details || "Không có chi tiết (hoặc dữ liệu cũ chưa được ghi nhận)"}>
            <div style={{ backgroundColor: "#fff", border: "1px solid #e5e7eb", borderRadius: 8, padding: 16 }}>
               <p style={{ margin: "0 0 6px", fontWeight: 500, fontSize: 14, color: "#111827" }}>{item.action}</p>
               <p style={{ margin: 0, fontSize: 13, color: "#9ca3af" }}>
                 ({new Date(item.timestamp).toLocaleString("vi-VN", { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' })}) - {item.actorName}
               </p>
               {item.details && <p style={{ margin: "8px 0 0", fontSize: 13, color: "#4b5563", whiteSpace: "pre-line", wordBreak: "break-word" }}>{item.details}</p>}
            </div>
          </TooltipHost>
        </div>
      ))}
    </div>
  );
};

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
        {/* ── Breadcrumb & Header actions ── */}
        <div style={headerStyle}>
          <div style={titleBlockStyle}>
             <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14, color: '#4b5563', marginBottom: 12 }}>
                <span style={{ cursor: 'pointer', fontWeight: 600, color: '#111827' }}>SRM</span>
                <Icon iconName="ChevronRightSmall" style={{ fontSize: 10 }} />
                <span style={{ cursor: 'pointer' }} onClick={() => navigate("/projects")}>Danh sách dự án</span>
                <Icon iconName="ChevronRightSmall" style={{ fontSize: 10 }} />
                <span style={{ color: '#006aad', fontWeight: 500 }}>Chi tiết [{project?.title || "..."}]</span>
             </div>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <button
               type="button"
               className={formControlStyles.buttonSecondary}
               style={{ minWidth: 120 }}
            >
               Đồng bộ dự án
            </button>
            {canEdit && project && (
              <button
                type="button"
                className={formControlStyles.buttonPrimary}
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
           <div style={{ display: "flex", gap: 24, marginTop: 16, alignItems: 'stretch' }}>
              {/* Left Column */}
              <div style={{ width: 280, flexShrink: 0, backgroundColor: "#fff", border: "1px solid #e5e7eb", borderRadius: 8, padding: 20 }}>
                 <Field 
                   label="Trạng thái đồng bộ" 
                   value={<span style={{ color: project.isSyncedFromPMS ? "#16a34a" : "#6b7280" }}>{project.isSyncedFromPMS ? "Đã đồng bộ" : "Chưa đồng bộ"}</span>} 
                 />
                 <Field label="Mã DA" value={project.internalCode || project.projectCode} />
                 <Field label="Tên dự án" value={<span style={{ fontWeight: 600, color: '#006aad' }}>{project.title}</span>} />
                 <Field label="Bắt đầu" value={project.startDate ? convertToVietnameseFormat(project.startDate) : "—"} />
                 <Field label="Cập nhật gần nhất" value={project.modifiedAt ? convertToVietnameseFormat(project.modifiedAt) : "—"} />
                 
                 {/* Extras not in prototype but useful to have left pane */}
                 <Field label="Trạng thái" value={project.statusTitle} />
              </div>

              {/* Right Column */}
              <div style={{ flex: 1, minWidth: 0 }}>
                 <div style={{ backgroundColor: "#fff", border: "1px solid #e5e7eb", borderRadius: 8, overflow: 'hidden' }}>
                    <div style={{ borderBottom: "1px solid #e5e7eb", backgroundColor: '#f9fafb' }}>
                       <TabBar
                         tabs={TABS}
                         activeId={activeTab}
                         onChange={setActiveTab}
                       />
                    </div>
                    
                    <div style={{ padding: "0" }}>
                       {activeTab === "detail" && (
                         <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr" }}>
                            <HField label="Khách hàng" value={project.customer} />
                            <HField label="BU" value={project.businessUnitCode} />
                            
                            <HField label="Giai đoạn" value={project.milestoneTitle} />
                            <HField label="Tiến độ" value={project.progressTitle} />
                            
                            <HField label="AM" value={project.am} />
                            <HField label="Phụ trách" value={project.leaderName} />
                            
                            <HField label="Miêu tả" value={project.description} fullWidth alignTop />

                            {(project.memberNames && project.memberNames.length > 0) && (
                                <HField label="Thành viên" value={project.memberNames.join(", ")} fullWidth />
                            )}
                            {(project.technologyTitles && project.technologyTitles.length > 0) && (
                                <HField label="Công nghệ" value={project.technologyTitles.join(", ")} fullWidth />
                            )}
                         </div>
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
    </DataLoader>
  );
};

export default ProjectDetailPage;

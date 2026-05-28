import * as React from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { Icon } from "@fluentui/react/lib/Icon";
import { TooltipHost } from "@fluentui/react/lib/Tooltip";
import { usePlanContext } from "../../context/PlanContext";
import { BackButton, DataLoader, InlineAlert, formControlStyles, useToast } from "@core/ui";
import TabBar, { type TabItem } from "@core/ui/tabs/Tab";
import { ACTIVITY_TYPE_LABELS, type IPlanHistoryEvent } from "../../models/IPlan";
import { convertToVietnameseFormat } from "@core/helper";
import { useIsMobile } from "@core/hooks";
import type { IPlan } from "../../models/IPlan";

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

const TABS: TabItem[] = [
  { id: "detail", label: "Chi tiết" },
  { id: "history", label: "Lịch sử" },
];

// ── Field renderer (Desktop) ──────────────────────────────────────────────────
const Field: React.FC<{ label: string; value: React.ReactNode; fullWidth?: boolean }> = ({
  label,
  value,
  fullWidth,
}) => (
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
        whiteSpace: alignTop ? "pre-wrap" : "normal",
      }}
    >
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
      whiteSpace: fullWidth ? "pre-wrap" : "normal",
    }}>
      {value || "—"}
    </span>
  </div>
);

// ── History Timeline ──────────────────────────────────────────────────────────
const HistoryTimeline: React.FC<{ histories: IPlanHistoryEvent[]; compact?: boolean }> = ({ histories, compact }) => {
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

  if (compact) {
    return (
      <div style={{ position: "relative", padding: "12px 16px" }}>
        {sorted.map((item, idx, arr) => (
          <div key={idx} style={{ position: "relative", marginBottom: 16, paddingLeft: 30 }}>
            {idx < arr.length - 1 && (
              <div style={{ position: "absolute", left: 2, top: 9, bottom: -25, width: 2, backgroundColor: "#e5e7eb" }} />
            )}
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
      {sorted.map((item, index, arr) => (
        <div
          key={index}
          style={{ position: "relative", marginBottom: 24, paddingLeft: 32 }}
        >
          {index < arr.length - 1 && (
            <div
              style={{
                position: "absolute",
                left: 4,
                top: 10,
                bottom: -34,
                width: 2,
                backgroundColor: "#e5e7eb",
              }}
            />
          )}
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


// ── Mobile Detail Content ─────────────────────────────────────────────────────
const MobileDetailTab: React.FC<{ plan: IPlan }> = ({ plan: p }) => (
  <div style={{ padding: "14px 16px", display: "flex", flexDirection: "column", gap: 14 }}>
    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <span style={{
        fontSize: 12, fontWeight: 700, color: "#374151",
        background: "#f3f4f6", border: "1px solid #e5e7eb",
        borderRadius: 6, padding: "2px 8px",
      }}>
        {ACTIVITY_TYPE_LABELS[p.activityType] || p.activityType}
      </span>
      {p.statusTitle && (
        <span style={{
          fontSize: 12, fontWeight: 700, color: "#059669",
          background: "#ecfdf5", border: "1px solid #a7f3d0",
          borderRadius: 6, padding: "2px 8px",
        }}>
          {p.statusTitle}
        </span>
      )}
    </div>

    {/* Info grid 2 cols */}
    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px 16px" }}>
      <MobileField label="Tên kế hoạch" value={<strong style={{ color: "#006aad" }}>{p.title}</strong>} fullWidth />
      <MobileField label="Công nghệ" value={p.categoryTitle} />
      <MobileField label="Giai đoạn" value={p.phaseTitle} />
      <MobileField label="Hoàn thành" value={p.endDate ? convertToVietnameseFormat(p.endDate) : undefined} muted />
      <MobileField label="Người tạo" value={p.createdByName || p.createdByEmail} />
      {/* Fields present on desktop sidebar but missing on mobile */}
      <MobileField
        label="Ngày tạo"
        value={p.createdAt ? convertToVietnameseFormat(p.createdAt) : undefined}
        muted
      />
      <MobileField
        label="Cập nhật gần nhất"
        value={p.modifiedAt ? convertToVietnameseFormat(p.modifiedAt) : undefined}
        muted
      />
      {p.content && (
        <MobileField label="Mô tả chi tiết" value={p.content} fullWidth />
      )}
    </div>
  </div>
);


const PlanDetailPage: React.FC = () => {
  const ctx = usePlanContext();
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams<{ id: string }>();
  const isMobile = useIsMobile();

  const [activeTab, setActiveTab] = React.useState("detail");

  const planId = id ? parseInt(id, 10) : undefined;
  const plan = React.useMemo(
    () => ctx.plans.find((p) => p.id === planId),
    [ctx.plans, planId]
  );

  React.useEffect(() => {
    if (!plan?.title) return;

    const currentLabel = (location.state as { breadcrumbLabel?: string } | null)?.breadcrumbLabel;
    if (currentLabel !== plan.title) {
      navigate(location.pathname, {
        replace: true,
        state: { ...(location.state as object), breadcrumbLabel: plan.title },
      });
    }
  }, [location.pathname, location.state, navigate, plan?.title]);


  return (
    <DataLoader
      loading={!ctx.roleResolved || (ctx.loading && !plan)}
      loadingMessage="Đang tải kế hoạch..."
      showBackButton={false}
      hasAccess={ctx.canView}
      accessDeniedMessage="Bạn không có quyền truy cập module Kế hoạch."
    >
      <div style={isMobile ? mobilePageStyle : pageStyle}>
        {!ctx.loading && !plan && <InlineAlert type="error" message="Không tìm thấy kế hoạch." />}

        {isMobile && plan && (
          <div style={{ background: "#fff", padding: "12px 16px", borderBottom: "1px solid #e5e7eb", position: "sticky", top: 0, zIndex: 10 }}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
              <BackButton label="Quay lại" onClick={() => navigate("/plans")} />
              <button
                type="button"
                className={formControlStyles.buttonPrimary}
                style={{ padding: "4px 12px", fontSize: 13, height: 32 }}
                onClick={() => navigate(`/plans/edit/${plan.id}`)}
              >
                <Icon iconName="Edit" style={{ marginRight: 4 }} />
                Sửa
              </button>
            </div>
            <h2 style={{ margin: 0, fontSize: 18, color: "#111827", lineHeight: 1.3 }}>{plan.title}</h2>
          </div>
        )}

        {isMobile && plan && (
          <>
            <div style={{ borderBottom: "1px solid #e5e7eb", background: "#fdfdfd" }}>
              <TabBar tabs={TABS} activeId={activeTab} onChange={setActiveTab} />
            </div>

            <div style={{ paddingBottom: 24 }}>
              {activeTab === "detail" && <MobileDetailTab plan={plan} />}
              {activeTab === "history" && (
                <HistoryTimeline histories={plan.histories || []} compact />
              )}
            </div>
          </>
        )}

        {!isMobile && (
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: 20,
            }}
          >
            <BackButton label="Quay lại" onClick={() => navigate("/plans")} />
            
            <div style={{ display: "flex", gap: 12 }}>
              {plan && (
                <button
                  type="button"
                  className={formControlStyles.buttonPrimary}
                  style={{ whiteSpace: "nowrap" }}
                  onClick={() => navigate(`/plans/edit/${plan.id}`)}
                >
                  <Icon iconName="Edit" style={{ marginRight: 6 }} />
                  Sửa
                </button>
              )}
            </div>
          </div>
        )}

        {!isMobile && plan && (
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
                label="Loại kế hoạch"
                value={
                  <span style={{ fontWeight: 600, color: "#374151" }}>
                    {ACTIVITY_TYPE_LABELS[plan.activityType] || plan.activityType}
                  </span>
                }
              />
              <Field
                label="Tên kế hoạch"
                value={<span style={{ fontWeight: 600, color: "#006aad" }}>{plan.title}</span>}
              />
              <Field
                label="Thời gian tạo"
                value={
                  plan.createdAt
                    ? convertToVietnameseFormat(plan.createdAt)
                    : "—"
                }
              />
              <Field
                label="Cập nhật gần nhất"
                value={
                  plan.modifiedAt
                    ? convertToVietnameseFormat(plan.modifiedAt)
                    : "—"
                }
              />
              <Field label="Người tạo" value={plan.createdByName || plan.createdByEmail} />
              <Field label="Kết quả dự án" value={plan.statusTitle} />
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
                    tabs={TABS}
                    activeId={activeTab}
                    onChange={setActiveTab}
                  />
                </div>

                <div style={{ padding: 0 }}>
                  {activeTab === "detail" && (
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr" }}>
                      <HField label="Công nghệ" value={plan.categoryTitle} />
                      <HField label="Giai đoạn" value={plan.phaseTitle} />
                      <HField label="Mục tiêu hoàn thành" value={plan.endDate ? convertToVietnameseFormat(plan.endDate) : undefined} />
                      <HField
                        label="Nội dung"
                        value={plan.content}
                        fullWidth
                        alignTop
                      />
                    </div>
                  )}

                  {activeTab === "history" && (
                    <div style={{ padding: 24 }}>
                      <HistoryTimeline histories={plan.histories || []} />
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

export default PlanDetailPage;

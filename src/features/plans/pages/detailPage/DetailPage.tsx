import * as React from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { Icon } from "@fluentui/react/lib/Icon";
import { usePlanContext } from "../../context/PlanContext";
import { BackButton, DataLoader, InlineAlert, formControlStyles } from "@core/ui";
import { ACTIVITY_TYPE_LABELS } from "../../models/IPlan";
import { convertToVietnameseFormat } from "@core/helper";
import styles from "./DetailPage.module.scss";

// Reusable simple meta item without icons
const MetaItem: React.FC<{ label: string; value: React.ReactNode }> = ({ label, value }) => (
  <div className={styles.metaItem}>
    <span className={styles.metaLabel}>{label}</span>
    <span className={styles.metaValue}>{value || "—"}</span>
  </div>
);

const PlanDetailPage: React.FC = () => {
  const ctx = usePlanContext();
  const navigate = useNavigate();
  const location = useLocation();
  const { id } = useParams<{ id: string }>();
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
      loading={ctx.loading && !plan}
      loadingMessage="Đang tải kế hoạch..."
      showBackButton={false}
      hasAccess={true}
    >
      <div className={styles.detailWrap}>
        {!ctx.loading && !plan && <InlineAlert type="error" message="Không tìm thấy kế hoạch." />}

        {plan && (
          <>
            {/* ── Header Actions ── */}
            <div className={styles.header}>
              <BackButton label="Quay lại" onClick={() => navigate("/plans")} />
              <div className={styles.headerActions}>
                <button
                  type="button"
                  className={formControlStyles.buttonPrimary}
                  onClick={() => navigate(`/plans/edit/${plan.id}`)}
                >
                  <Icon iconName="Edit" style={{ marginRight: 6 }} />
                  Sửa kế hoạch
                </button>
              </div>
            </div>

            {/* ── Document Title ── */}
            <div className={styles.titleArea}>
              <div className={styles.badges}>
                <span className={styles.typeBadge}>
                  {ACTIVITY_TYPE_LABELS[plan.activityType] || plan.activityType}
                </span>
                {plan.statusTitle && (
                  <span className={styles.statusBadge}>
                    {plan.statusTitle}
                  </span>
                )}
              </div>
              <h1 className={styles.planTitle}>{plan.title}</h1>
            </div>

            {/* ── Flat Meta Grid ── */}
            <div className={styles.metaContainer}>
              <div className={styles.metaGrid}>
                <MetaItem label="Danh mục" value={plan.categoryTitle} />
                <MetaItem label="Giai đoạn" value={plan.phaseTitle} />
                <MetaItem label="Ngày kết thúc" value={plan.endDate ? convertToVietnameseFormat(plan.endDate) : undefined} />
                <MetaItem label="Người tạo" value={plan.createdByName || plan.createdByEmail} />
                <MetaItem label="Thời gian tạo" value={new Date(plan.createdAt || new Date()).toLocaleDateString("vi-VN")} />
                <MetaItem label="Cập nhật lần cuối" value={new Date(plan.modifiedAt || new Date()).toLocaleString("vi-VN")} />
              </div>
            </div>

            {/* ── Content Text ── */}
            <div className={styles.contentArea}>
              <h3>Mô tả chi tiết</h3>
              {plan.content ? (
                <div className={styles.contentBody}>{plan.content}</div>
              ) : (
                <div className={styles.contentEmpty}>Không có thông tin mô tả chi tiết.</div>
              )}
            </div>
          </>
        )}
      </div>
    </DataLoader>
  );
};

export default PlanDetailPage;

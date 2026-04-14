import * as React from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { DataLoader, InlineAlert } from "@core/ui";
import { usePlanContext } from "../../context/PlanContext";
import PlanForm from "../../components/PlanForm/PlanForm";

const PlanEditPage: React.FC = () => {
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
    const currentLabel = (location.state as any)?.breadcrumbLabel;
    if (currentLabel !== plan.title) {
      navigate(location.pathname, {
        replace: true,
        state: { ...(location.state as object), breadcrumbLabel: plan.title },
      });
    }
  }, [location.pathname, location.state, navigate, plan?.title]);

  return (
    <DataLoader
      loading={!ctx.roleResolved || ctx.loading}
      loadingMessage={
        !ctx.roleResolved
          ? "Đang kiểm tra phân quyền..."
          : "Đang tải kế hoạch..."
      }
      hasAccess={ctx.canView}
      accessDeniedMessage="Bạn không có quyền truy cập module Kế hoạch."
      showBackButton={false}
    >
      {!planId || !plan ? (
        <InlineAlert
          type="error"
          message="Không tìm thấy kế hoạch hoặc bạn không có quyền chỉnh sửa."
        />
      ) : (
        <PlanForm
          context={ctx.context}
          planId={planId}
          canEdit
          onSaved={() => {
            ctx.reload();
            navigate("/plans");
          }}
          onCancel={() => navigate("/plans")}
        />
      )}
    </DataLoader>
  );
};

export default PlanEditPage;

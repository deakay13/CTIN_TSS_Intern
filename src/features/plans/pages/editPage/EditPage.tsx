import * as React from "react";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import { usePlanContext } from "../../context/PlanContext";
import { Spinner } from "@core/ui";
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
  
  const canEdit = !!plan;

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


  if (ctx.loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", minHeight: 320, alignItems: "center" }}>
        <Spinner size="large" label="Đang tải..." />
      </div>
    );
  }

  return (
    <PlanForm
      context={ctx.context}
      planId={planId}
      canEdit={canEdit}
      onSaved={() => {
        ctx.reload();
        navigate("/plans");
      }}
      onCancel={() => navigate("/plans")}
    />
  );
};

export default PlanEditPage;

import * as React from "react";
import { useNavigate } from "react-router-dom";
import { DataLoader } from "@core/ui";
import { usePlanContext } from "../../context/PlanContext";
import PlanForm from "../../components/PlanForm/PlanForm";

const PlanCreatePage: React.FC = () => {
  const ctx = usePlanContext();
  const navigate = useNavigate();

  return (
    <DataLoader
      loading={!ctx.roleResolved}
      loadingMessage="Đang kiểm tra phân quyền..."
      hasAccess={ctx.canView}
      accessDeniedMessage="Bạn không có quyền truy cập module Kế hoạch."
      showBackButton={false}
    >
      <PlanForm
        context={ctx.context}
        onSaved={() => {
          ctx.reload();
          navigate("/plans");
        }}
        onCancel={() => navigate("/plans")}
      />
    </DataLoader>
  );
};

export default PlanCreatePage;

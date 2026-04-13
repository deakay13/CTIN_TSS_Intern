import * as React from "react";
import { useNavigate } from "react-router-dom";
import { usePlanContext } from "../../context/PlanContext";
import PlanForm from "../../components/PlanForm/PlanForm";

const PlanCreatePage: React.FC = () => {
  const ctx = usePlanContext();
  const navigate = useNavigate();

  return (
    <PlanForm
      context={ctx.context}
      onSaved={() => {
        ctx.reload();
        navigate("/plans");
      }}
      onCancel={() => navigate("/plans")}
    />
  );
};

export default PlanCreatePage;

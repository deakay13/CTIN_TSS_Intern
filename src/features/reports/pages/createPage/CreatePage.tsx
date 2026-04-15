import * as React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import { DataLoader } from "@core/ui";
import type { ActivityType } from "../../models/IWorklog";
import WorklogForm from "../../components/WorklogForm/WorklogForm";
import { useReportContext } from "../../context/ReportContext";

interface ICreatePageProps {
  context: WebPartContext;
}

const CreatePage: React.FC<ICreatePageProps> = ({ context }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const ctx = useReportContext();

  const params = new URLSearchParams(location.search);
  const projectIdParam = params.get("projectId");
  const planIdParam = params.get("planId");
  const activityTypeParam = params.get("activityType");

  const preselectedProjectId = projectIdParam ? Number(projectIdParam) : undefined;
  const preselectedPlanId = planIdParam ? Number(planIdParam) : undefined;
  const preselectedActivityType =
    activityTypeParam &&
    ["Project", "Learning", "Seminar", "Other"].includes(activityTypeParam)
      ? (activityTypeParam as ActivityType)
      : undefined;

  return (
    <DataLoader
      loading={!ctx.roleResolved || ctx.loading}
      loadingMessage={
        !ctx.roleResolved
          ? "Đang kiểm tra phân quyền..."
          : "Đang tải dữ liệu nhật ký công việc..."
      }
      hasAccess={ctx.canCreate}
      accessDeniedMessage="Bạn không có quyền tạo nhật ký công việc."
      showBackButton={false}
    >
      <WorklogForm
        context={context}
        preselectedProjectId={preselectedProjectId}
        preselectedPlanId={preselectedPlanId}
        preselectedActivityType={preselectedActivityType}
        onSaved={() => {
          ctx.reload();
          navigate("/reports");
        }}
        onCancel={() => navigate("/reports")}
      />
    </DataLoader>
  );
};

export default CreatePage;

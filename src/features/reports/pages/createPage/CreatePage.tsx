import * as React from "react";
import { useNavigate, useLocation } from "react-router-dom";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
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
  const preselectedProjectId = params.get("projectId")
    ? Number(params.get("projectId"))
    : undefined;

  return (
    <WorklogForm
      context={context}
      preselectedProjectId={preselectedProjectId}
      onSaved={() => {
        ctx.reload();
        navigate("/reports");
      }}
      onCancel={() => navigate("/reports")}
    />
  );
};

export default CreatePage;

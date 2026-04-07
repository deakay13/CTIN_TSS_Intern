import * as React from "react";
import { useNavigate, useParams } from "react-router-dom";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import WorklogForm from "../../components/WorklogForm/WorklogForm";
import { useReportContext } from "../../context/ReportContext";

interface IEditPageProps {
  context: WebPartContext;
}

const EditPage: React.FC<IEditPageProps> = ({ context }) => {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const ctx = useReportContext();
  const worklogId = id ? Number(id) : undefined;

  if (!worklogId || isNaN(worklogId)) {
    return <div style={{ padding: 40, color: "#ef4444" }}>ID không hợp lệ.</div>;
  }

  return (
    <WorklogForm
      context={context}
      worklogId={worklogId}
      onSaved={() => {
        ctx.reload();
        navigate("/reports");
      }}
      onCancel={() => navigate("/reports")}
    />
  );
};

export default EditPage;

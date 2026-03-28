import * as React from "react";
import { useNavigate } from "react-router-dom";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import WorklogForm from "../../components/WorklogForm/WorklogForm";

interface ICreatePageProps {
  context: WebPartContext;
}

const CreatePage: React.FC<ICreatePageProps> = ({ context }) => {
  const navigate = useNavigate();

  return (
    <WorklogForm
      context={context}
      onSaved={() => navigate("/reports")}
      onCancel={() => navigate("/reports")}
    />
  );
};

export default CreatePage;

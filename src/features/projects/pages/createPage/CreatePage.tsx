import * as React from "react";
import { useNavigate } from "react-router-dom";
import { useProjectContext } from "../../context/ProjectContext";
import ProjectForm from "../../components/ProjectForm/ProjectForm";

const ProjectCreatePage: React.FC = () => {
  const ctx = useProjectContext();
  const navigate = useNavigate();

  return (
    <ProjectForm
      context={ctx.context}
      creatorDeptCode={ctx.scopeInfo?.departmentCode}
      onSaved={() => {
        ctx.reload();
        navigate("/projects");
      }}
      onCancel={() => navigate("/projects")}
    />
  );
};

export default ProjectCreatePage;

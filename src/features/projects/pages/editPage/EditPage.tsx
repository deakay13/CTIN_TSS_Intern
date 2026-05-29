import * as React from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useProjectContext } from "../../context/ProjectContext";
import { Spinner } from "@core/ui";
import ProjectForm from "../../components/ProjectForm/ProjectForm";

const ProjectEditPage: React.FC = () => {
  const ctx = useProjectContext();
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const projectId = id ? parseInt(id, 10) : undefined;

  const existingProject = React.useMemo(
    () => ctx.projects.find((p) => p.id === projectId),
    [ctx.projects, projectId]
  );
  const canEdit = existingProject ? ctx.canEditProject(existingProject) : false;

  if (ctx.loading) {
    return (
      <div style={{ display: "flex", justifyContent: "center", minHeight: 320, alignItems: "center" }}>
        <Spinner size="large" label="Đang kiểm tra quyền..." />
      </div>
    );
  }

  return (
    <ProjectForm
      context={ctx.context}
      projectId={projectId}
      canEdit={canEdit}
      onSaved={() => {
        ctx.reload();
        navigate("/projects", { state: { highlightProjectId: projectId } });
      }}
      onCancel={() => navigate("/projects", { state: { highlightProjectId: projectId } })}
    />
  );
};

export default ProjectEditPage;

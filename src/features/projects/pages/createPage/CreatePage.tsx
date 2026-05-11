import * as React from "react";
import { useNavigate } from "react-router-dom";
import { DataLoader } from "@core/ui";
import { useProjectContext } from "../../context/ProjectContext";
import ProjectForm from "../../components/ProjectForm/ProjectForm";

const ProjectCreatePage: React.FC = () => {
  const ctx = useProjectContext();
  const navigate = useNavigate();

  return (
    <DataLoader
      loading={!ctx.roleResolved || ctx.loading}
      loadingMessage={
        !ctx.roleResolved
          ? "Đang kiểm tra phân quyền..."
          : "Đang tải dữ liệu dự án..."
      }
      hasAccess={ctx.canCreate}
      accessDeniedMessage="Bạn không có quyền tạo dự án."
      showBackButton={false}
    >
      <ProjectForm
        context={ctx.context}
        onSaved={() => {
          ctx.reload();
          navigate("/projects");
        }}
        onCancel={() => navigate("/projects")}
      />
    </DataLoader>
  );
};

export default ProjectCreatePage;

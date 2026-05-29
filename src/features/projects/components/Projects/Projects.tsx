import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { ICurrentUser } from "@core/models";
import { Routes, Route, useMatch } from "react-router-dom";
import { useProjectListVM } from "../../viewmodels/useProjectListVM";
import { ProjectContext } from "../../context/ProjectContext";
import ProjectListPage from "../../pages/listPage/ListPage";
import ProjectCreatePage from "../../pages/createPage/CreatePage";
import ProjectEditPage from "../../pages/editPage/EditPage";
import ProjectDetailPage from "../../pages/detailPage/DetailPage";
import styles from "./Projects.module.scss";

interface IProjectsProps {
  context: WebPartContext;
  currentUser: ICurrentUser;
}

const Projects: React.FC<IProjectsProps> = ({ context, currentUser }) => {
  const vm = useProjectListVM(context, currentUser.email ?? "");
  const isListPage = useMatch("/projects");

  return (
    <ProjectContext.Provider value={{ ...vm, context, currentUser }}>
      <div className={styles.root}>
        <div className={styles.layout}>
          <div className={styles.pageContainer + (isListPage ? ` ${styles.pageContainerFill}` : "")}>
            <Routes>
              <Route index element={<ProjectListPage />} />
              <Route path="create" element={<ProjectCreatePage />} />
              <Route path="edit/:id" element={<ProjectEditPage />} />
              <Route path=":id" element={<ProjectDetailPage />} />
            </Routes>
          </div>
        </div>
      </div>
    </ProjectContext.Provider>
  );
};

export default Projects;

import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { ICurrentUser } from "@core/models";
import { Routes, Route, useMatch } from "react-router-dom";
import { useWorklogListVM } from "../../viewmodels/useWorklogListVM";
import { ReportContext } from "../../context/ReportContext";
import WorklogListPage from "../../pages/listPage/ListPage";
import CreatePage from "../../pages/createPage/CreatePage";
import EditPage from "../../pages/editPage/EditPage";
import ReportPage from "../../pages/reportPage/ReportPage";
import ExportPage from "../../pages/exportPage/ExportPage";
import styles from "./Reports.module.scss";

interface IReportsProps {
  context: WebPartContext;
  currentUser: ICurrentUser;
}

const Reports: React.FC<IReportsProps> = ({ context, currentUser }) => {
  const vm = useWorklogListVM(context, currentUser.email ?? "");
  const isListPage = useMatch("/reports");

  return (
    <ReportContext.Provider value={{ ...vm, context, currentUser }}>
      <div className={styles.root}>
        <div className={styles.layout}>
          <div className={styles.pageContainer + (isListPage ? ` ${styles.pageContainerFill}` : "")}>
            <Routes>
              <Route index element={<WorklogListPage />} />
              <Route path="create" element={<CreatePage context={context} />} />
              <Route path="edit/:id" element={<EditPage context={context} />} />
              <Route path="weekly" element={<ReportPage context={context} />} />
              <Route path="export" element={<ExportPage context={context} />} />
            </Routes>
          </div>
        </div>
      </div>
    </ReportContext.Provider>
  );
};

export default Reports;

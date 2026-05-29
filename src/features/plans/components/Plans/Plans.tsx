import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { ICurrentUser } from "@core/models";
import { Routes, Route, useMatch } from "react-router-dom";
import { usePlanListVM } from "../../viewmodels/usePlanListVM";
import { PlanContext } from "../../context/PlanContext";
import PlanListPage from "../../pages/listPage/ListPage";
import PlanCreatePage from "../../pages/createPage/CreatePage";
import PlanEditPage from "../../pages/editPage/EditPage";
import PlanDetailPage from "../../pages/detailPage/DetailPage";
import styles from "./Plans.module.scss";

interface IPlansProps {
  context: WebPartContext;
  currentUser: ICurrentUser;
}

const Plans: React.FC<IPlansProps> = ({ context, currentUser }) => {
  const vm = usePlanListVM(context, currentUser.email ?? "");
  const isListPage = useMatch("/plans");

  return (
    <PlanContext.Provider value={{ ...vm, context, currentUser }}>
      <div className={styles.root}>
        <div className={styles.layout}>
          <div className={styles.pageContainer + (isListPage ? ` ${styles.pageContainerFill}` : "")}>
            <Routes>
              <Route index element={<PlanListPage />} />
              <Route path="create" element={<PlanCreatePage />} />
              <Route path="edit/:id" element={<PlanEditPage />} />
              <Route path=":id" element={<PlanDetailPage />} />
            </Routes>
          </div>
        </div>
      </div>
    </PlanContext.Provider>
  );
};

export default Plans;

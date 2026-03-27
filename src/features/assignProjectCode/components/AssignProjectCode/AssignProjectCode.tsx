import * as React from "react";
import { Routes, Route } from "react-router-dom";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { ICurrentUser } from "@core/models";
import { AssignProjectCodeContext } from "../../context/AssignProjectCodeContext";
import { useAssignProjectCodeListVM } from "../../viewmodels/list/useAssignProjectCodeListVM";
import ListPage from "../../pages/listPage/ListPage";
import CreatePage from "../../pages/createPage/CreatePage";
import EditPage from "../../pages/editPage/EditPage";
import styles from "./AssignProjectCode.module.scss";

export interface IAssignProjectCodeProps {
  context: WebPartContext;
  currentUser: ICurrentUser;
}

export const AssignProjectCode: React.FC<IAssignProjectCodeProps> = ({
  context,
  currentUser,
}) => {
  const data = useAssignProjectCodeListVM(context, currentUser.email);

  const ctxValue = React.useMemo(
    () => ({ context, currentUser, ...data }),
    [context, currentUser, data],
  );

  return (
    <AssignProjectCodeContext.Provider value={ctxValue}>
      <div className={styles.root}>
        <div className={styles.layout}>
          <div className={styles.pageContainer}>
            <Routes>
              <Route index element={<ListPage />} />
              <Route path="create" element={<CreatePage />} />
              <Route path="edit/:id" element={<EditPage />} />
            </Routes>
          </div>
        </div>
      </div>
    </AssignProjectCodeContext.Provider>
  );
};

export default AssignProjectCode;


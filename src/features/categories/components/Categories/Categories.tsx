import * as React from "react";
import { Routes, Route } from "react-router-dom";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { ICurrentUser } from "@core/models";
import { useCategoryListVM } from "../../viewmodels/useCategoryListVM";
import { CategoryContext } from "../../context/CategoryContext";
import ListPage from "../../pages/listPage/ListPage";
import CreatePage from "../../pages/createPage/CreatePage";
import EditPage from "../../pages/editPage/EditPage";
import styles from "./Categories.module.scss";

export interface ICategoriesProps {
  context: WebPartContext;
  currentUser: ICurrentUser;
}

export const Categories: React.FC<ICategoriesProps> = ({
  context,
  currentUser,
}) => {
  const vm = useCategoryListVM(context, currentUser.email);

  const ctxValue = React.useMemo(
    () => ({ context, currentUser, ...vm }),
    [context, currentUser, vm],
  );

  return (
    <CategoryContext.Provider value={ctxValue}>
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
    </CategoryContext.Provider>
  );
};

export default Categories;

import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { ICurrentUser } from "@core/models";
import type { UseCategoryListVMReturn } from "../viewmodels/useCategoryListVM";

export interface ICategoryContextValue extends UseCategoryListVMReturn {
  context: WebPartContext;
  currentUser: ICurrentUser;
}

export const CategoryContext = React.createContext<ICategoryContextValue>(
  {} as ICategoryContextValue,
);

export const useCategoryContext = (): ICategoryContextValue =>
  React.useContext(CategoryContext);

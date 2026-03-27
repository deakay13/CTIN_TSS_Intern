import { createContext, useContext } from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { ICurrentUser } from "@core/models";
import type { UseAssignProjectCodeListVMReturn } from "../viewmodels/list/useAssignProjectCodeListVM";

export interface IAssignProjectCodeContext
  extends UseAssignProjectCodeListVMReturn {
  context: WebPartContext;
  currentUser: ICurrentUser;
}

export const AssignProjectCodeContext =
  createContext<IAssignProjectCodeContext | null>(null);

export const useAssignProjectCodeContext = (): IAssignProjectCodeContext => {
  const ctx = useContext(AssignProjectCodeContext);
  if (!ctx) {
    throw new Error(
      "useAssignProjectCodeContext must be used within AssignProjectCodeContext.Provider",
    );
  }
  return ctx;
};

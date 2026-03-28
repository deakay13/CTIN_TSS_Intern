import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { ICurrentUser } from "@core/models";
import type { UseProjectListVMReturn } from "../viewmodels/useProjectListVM";

export interface IProjectContextValue extends UseProjectListVMReturn {
  context: WebPartContext;
  currentUser: ICurrentUser;
}

export const ProjectContext = React.createContext<IProjectContextValue>(
  {} as IProjectContextValue,
);

export const useProjectContext = (): IProjectContextValue =>
  React.useContext(ProjectContext);

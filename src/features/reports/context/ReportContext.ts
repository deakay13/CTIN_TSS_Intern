import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { ICurrentUser } from "@core/models";
import type { UseWorklogListVMReturn } from "../viewmodels/useWorklogListVM";

export interface IReportContextValue extends UseWorklogListVMReturn {
  context: WebPartContext;
  currentUser: ICurrentUser;
}

export const ReportContext = React.createContext<IReportContextValue>(
  {} as IReportContextValue,
);

export const useReportContext = (): IReportContextValue =>
  React.useContext(ReportContext);

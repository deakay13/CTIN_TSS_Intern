import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { ICurrentUser } from "@core/models";
import type { UsePlanListVMReturn } from "../viewmodels/usePlanListVM";

export interface IPlanContextValue extends UsePlanListVMReturn {
  context: WebPartContext;
  currentUser: ICurrentUser;
}

export const PlanContext = React.createContext<IPlanContextValue>(
  {} as IPlanContextValue
);

export const usePlanContext = (): IPlanContextValue =>
  React.useContext(PlanContext);

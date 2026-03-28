import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { ICurrentUser } from "@core/models";
import { AssignProjectCode } from "@features/assignProjectCode";
import { Categories } from "@features/categories";
import Projects from "@features/projects/components/Projects/Projects";
import Reports from "@features/reports/components/Reports/Reports";

export const usePageFactory = (
  context: WebPartContext,
  currentUser: ICurrentUser,
) => {
  const assignProjectCodePage = React.useMemo(
    () => <AssignProjectCode context={context} currentUser={currentUser} />,
    [context, currentUser],
  );

  const categoriesPage = React.useMemo(
    () => <Categories context={context} currentUser={currentUser} />,
    [context, currentUser],
  );

  const projectsPage = React.useMemo(
    () => <Projects context={context} currentUser={currentUser} />,
    [context, currentUser],
  );

  const reportsPage = React.useMemo(
    () => <Reports context={context} currentUser={currentUser} />,
    [context, currentUser],
  );

  return {
    assignProjectCodePage,
    categoriesPage,
    projectsPage,
    reportsPage,
  };
};

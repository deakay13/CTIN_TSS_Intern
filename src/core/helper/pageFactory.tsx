import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { ICurrentUser } from "@core/models";
import { HomePage } from "@features/home";
import { Categories } from "@features/categories";
import Projects from "@features/projects/components/Projects/Projects";
import Reports from "@features/reports/components/Reports/Reports";
import Plans from "@features/plans/components/Plans/Plans";
import { ImportHubPage } from "@features/systemSync";
import { ROUTES } from "@webparts/tss/routing/routes";

export const usePageFactory = (
  context: WebPartContext,
  currentUser: ICurrentUser,
) => {
  const homePage = React.useMemo(
    () => <HomePage context={context} currentUser={currentUser} routes={ROUTES} />,
    [context, currentUser],
  );

  const categoriesPage = React.useMemo(
    () => <Categories context={context} currentUser={currentUser} />,
    [context, currentUser],
  );

  const plansPage = React.useMemo(
    () => <Plans context={context} currentUser={currentUser} />,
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

  const systemSyncPage = React.useMemo(
    () => <ImportHubPage context={context} currentUser={currentUser} />,
    [context, currentUser],
  );

  return {
    homePage,
    categoriesPage,
    plansPage,
    projectsPage,
    reportsPage,
    systemSyncPage,
  };
};

import * as React from "react";
import { ROUTES } from "@webparts/srm/routing/routes";

export const routes = (
  currentUser: any,
  homePageElement?: React.ReactNode,
  categoriesElement?: React.ReactNode,
  plansElement?: React.ReactNode,
  projectsElement?: React.ReactNode,
  reportsElement?: React.ReactNode,
  systemSyncElement?: React.ReactNode,
) => {
  return React.useMemo(() => {
    return ROUTES.map((route) => {
      let element: React.ReactNode;

      if (route.key === "home") {
        element = homePageElement;
      } else if (route.key === "categories") {
        element = categoriesElement;
      } else if (route.key === "plans") {
        element = plansElement;
      } else if (route.key === "projects") {
        element = projectsElement;
      } else if (route.key === "reports") {
        element = reportsElement;
      } else if (route.key === "systemSync") {
        element = systemSyncElement;
      }

      return { route, element };
    });
  }, [
    homePageElement,
    categoriesElement,
    plansElement,
    projectsElement,
    reportsElement,
    systemSyncElement,
    currentUser,
  ]);
};

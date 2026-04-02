import * as React from "react";
import { ROUTES } from "@webparts/srm/routing/routes";

export const routes = (
  currentUser: any,
  homePageElement?: React.ReactNode,
  assignProjectCodeElement?: React.ReactNode,
  categoriesElement?: React.ReactNode,
  projectsElement?: React.ReactNode,
  reportsElement?: React.ReactNode,
) => {
  return React.useMemo(() => {
    return ROUTES.map((route) => {
      let element: React.ReactNode;

      if (route.key === "home") {
        element = homePageElement;
      } else if (route.key === "assign-project-code") {
        element = assignProjectCodeElement;
      } else if (route.key === "categories") {
        element = categoriesElement;
      } else if (route.key === "projects") {
        element = projectsElement;
      } else if (route.key === "reports") {
        element = reportsElement;
      }

      return { route, element };
    });
  }, [
    homePageElement,
    assignProjectCodeElement,
    categoriesElement,
    projectsElement,
    reportsElement,
    currentUser,
  ]);
};

import * as React from "react";
import { HomePage } from "@features/home";
import { ROUTES } from "@webparts/srm/routing/routes";

export const routes = (
  currentUser: any,
  assignProjectCodeElement?: React.ReactNode,
) => {
  return React.useMemo(() => {
    return ROUTES.map((route) => {
      let element: React.ReactNode;

      if (route.key === "home") {
        element = <HomePage currentUser={currentUser} routes={ROUTES} />;
      } else if (route.key === "assign-project-code") {
        element = assignProjectCodeElement;
      }

      return { route, element };
    });
  }, [
    assignProjectCodeElement,
    currentUser,
  ]);
};

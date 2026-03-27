import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";
import type { ICurrentUser } from "@core/models";
import { AssignProjectCode } from "@features/assignProjectCode";


export const usePageFactory = (
  context: WebPartContext,
  currentUser: ICurrentUser,
) => {
  const assignProjectCodePage = React.useMemo(
    () => <AssignProjectCode context={context} currentUser={currentUser} />,
    [context, currentUser],
  );

  return {
    assignProjectCodePage,
  };
};

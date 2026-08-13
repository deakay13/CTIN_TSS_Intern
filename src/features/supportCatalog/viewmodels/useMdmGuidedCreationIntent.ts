import * as React from "react";
import { useLocation, useNavigate } from "react-router-dom";

import {
  type MdmGuidedCreationIntent,
  hasMdmGuidedCreationState,
  parseMdmGuidedCreationIntent,
  removeMdmGuidedCreationState,
} from "../navigation/mdmGuidedCreation";

export interface IMdmGuidedCreationIntentVM {
  readonly pendingIntent?: MdmGuidedCreationIntent;
  clearPendingIntent(): void;
}

export const useMdmGuidedCreationIntent = (): IMdmGuidedCreationIntentVM => {
  const location = useLocation();
  const navigate = useNavigate();
  const [pendingIntent, setPendingIntent] =
    React.useState<MdmGuidedCreationIntent>();

  React.useEffect(() => {
    if (!hasMdmGuidedCreationState(location.state)) return;

    const parsed = parseMdmGuidedCreationIntent(location.state);
    if (parsed) setPendingIntent((current) => current || parsed);

    navigate(
      {
        pathname: location.pathname,
        search: location.search,
        hash: location.hash,
      },
      {
        replace: true,
        state: removeMdmGuidedCreationState(location.state),
      },
    );
  }, [
    location.hash,
    location.pathname,
    location.search,
    location.state,
    navigate,
  ]);

  const clearPendingIntent = React.useCallback(
    () => setPendingIntent(undefined),
    [],
  );

  return { pendingIntent, clearPendingIntent };
};

import * as React from "react";

import type { ISlaPolicy, ISlaPolicyCatalog } from "@features/supportSla";

interface ISubscribableSlaPolicyCatalog extends ISlaPolicyCatalog {
  subscribe?(listener: () => void): () => void;
}

/** Keeps ticket triage choices synchronized with published mock SLA versions. */
export const useMockSlaPolicySnapshot = (
  catalog: ISubscribableSlaPolicyCatalog,
): readonly ISlaPolicy[] => {
  const [policies, setPolicies] = React.useState<readonly ISlaPolicy[]>([]);
  const reload = React.useCallback(() => {
    void catalog.getAll().then(setPolicies);
  }, [catalog]);

  React.useEffect(() => {
    reload();
    return catalog.subscribe ? catalog.subscribe(reload) : undefined;
  }, [catalog, reload]);

  return policies;
};

import * as React from "react";

import type { ISlaPolicy } from "@features/supportCatalog";
import type MockSlaPolicyCatalog from "@features/supportMock/MockSlaPolicyCatalog";

/** Keeps ticket triage choices synchronized with published mock SLA versions. */
export const useMockSlaPolicySnapshot = (
  catalog: MockSlaPolicyCatalog,
): readonly ISlaPolicy[] => {
  const [policies, setPolicies] = React.useState<readonly ISlaPolicy[]>([]);
  const reload = React.useCallback(() => {
    void catalog.getAll().then(setPolicies);
  }, [catalog]);

  React.useEffect(() => {
    reload();
    return catalog.subscribe(reload);
  }, [catalog, reload]);

  return policies;
};

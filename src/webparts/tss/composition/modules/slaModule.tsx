import * as React from "react";

import { useAdmAccess } from "@features/supportAccess/ui";
import type { SlaRouteKey } from "@core/config/tssRoutes/modules/slaRoutes";
import {
  SlaManagementPage,
  toSlaSupportAccess,
  type ISlaAdministrationDataSource,
} from "@features/supportSla";
import type { TssRuntime } from "@features/supportRuntime/useTssRuntime";
import type { ITssPageModule } from "../combineTssPageModules";

interface ISlaPoliciesRouteProps {
  dataSource: ISlaAdministrationDataSource;
}

/** Rendered below AdmAccessProvider, so it receives live ADM access. */
const SlaPoliciesRoute: React.FC<ISlaPoliciesRouteProps> = ({ dataSource }) => {
  const { access } = useAdmAccess();
  const slaAccess = React.useMemo(() => toSlaSupportAccess(access), [access]);

  return <SlaManagementPage actor={slaAccess} dataSource={dataSource} />;
};

/**
 * Owner: feature/sla-management.
 * AI scope: compose SLA pages here; do not edit the root registry.
 */
export const useSlaPageModule = (
  runtime: TssRuntime,
): ITssPageModule<SlaRouteKey> => {
  return React.useMemo(
    () => ({
      key: "sla",
      pages: {
        slaPolicies: (
          <SlaPoliciesRoute
            dataSource={runtime.sla.slaAdministrationDataSource}
          />
        ),
      },
    }),
    [
      runtime.sla.slaAdministrationDataSource,
    ],
  );
};

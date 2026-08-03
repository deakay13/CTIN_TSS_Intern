import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { ICurrentUser } from "@core/models";
import { useMockAdmRuntime } from "./modules/useMockAdmRuntime";
import { useFrmRuntime } from "./modules/useFrmRuntime";
import { useHybridSlaRuntime } from "./modules/useHybridSlaRuntime";
import { useMockMdmRuntime } from "./modules/useMockMdmRuntime";
import { useMockPlatformRuntime } from "./modules/useMockPlatformRuntime";
import type { IHybridTssRuntimeOptions } from "./useHybridTssRuntime";

/**
 * Keeps non-SLA modules on their current runtime while activating SLA-owned
 * SharePoint adapters.
 */
export const useSlaHybridTssRuntime = (
  context: WebPartContext,
  currentUser: ICurrentUser,
  options: IHybridTssRuntimeOptions,
) => {
  const adm = useMockAdmRuntime(currentUser);
  const mdm = useMockMdmRuntime();
  const sla = useHybridSlaRuntime(context);
  const frm = useFrmRuntime(context, currentUser);
  const platform = useMockPlatformRuntime(currentUser, options, adm, mdm, sla);

  return {
    adm,
    frm,
    mdm,
    platform,
    sla,
  };
};

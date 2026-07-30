import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { ICurrentUser } from "@core/models";
import { useMockAdmRuntime } from "./modules/useMockAdmRuntime";
import { useSharePointFrmRuntime } from "./modules/useSharePointFrmRuntime";
import { useMockMdmRuntime } from "./modules/useMockMdmRuntime";
import { useMockPlatformRuntime } from "./modules/useMockPlatformRuntime";
import { useMockSlaRuntime } from "./modules/useMockSlaRuntime";

export interface IHybridTssRuntimeOptions {
  ticketNumberPrefix: string;
}

export const useHybridTssRuntime = (
  context: WebPartContext,
  currentUser: ICurrentUser,
  options: IHybridTssRuntimeOptions,
) => {
  const adm = useMockAdmRuntime(currentUser);
  const mdm = useMockMdmRuntime();
  const sla = useMockSlaRuntime();
  const frm = useSharePointFrmRuntime(context, currentUser);
  const platform = useMockPlatformRuntime(
    currentUser,
    options,
    adm,
    mdm,
    sla,
  );

  return {
    adm,
    frm,
    mdm,
    platform,
    sla,
  };
};

export type HybridTssRuntime = ReturnType<typeof useHybridTssRuntime>;


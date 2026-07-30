import type { ICurrentUser } from "@core/models";
import { useMockAdmRuntime } from "./modules/useMockAdmRuntime";
import { useMockFrmRuntime } from "./modules/useMockFrmRuntime";
import { useMockMdmRuntime } from "./modules/useMockMdmRuntime";
import { useMockPlatformRuntime } from "./modules/useMockPlatformRuntime";
import { useMockSlaRuntime } from "./modules/useMockSlaRuntime";

export interface IMockTssRuntimeOptions {
  ticketNumberPrefix: string;
}

/**
 * Composes every mock-only dependency in one place. Page composition stays
 * independent from the backing data source and can be reused by future runtimes.
 */
export const useMockTssRuntime = (
  currentUser: ICurrentUser,
  options: IMockTssRuntimeOptions,
) => {
  const adm = useMockAdmRuntime(currentUser);
  const mdm = useMockMdmRuntime();
  const sla = useMockSlaRuntime();
  const frm = useMockFrmRuntime(adm.access);
  const platform = useMockPlatformRuntime(currentUser, options, adm, mdm, sla);

  return {
    adm,
    frm,
    mdm,
    platform,
    sla,
  };
};

export type MockTssRuntime = ReturnType<typeof useMockTssRuntime>;

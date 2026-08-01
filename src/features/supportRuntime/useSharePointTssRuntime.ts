import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { ICurrentUser } from "@core/models";
import {
  SharePointTicketStore,
  TicketCommandService,
  createTicketDependencyAdapters,
} from "@features/tickets";

import { useMockAdmRuntime } from "./modules/useMockAdmRuntime";
import { useMockFrmRuntime } from "./modules/useMockFrmRuntime";
import { useMockMdmRuntime } from "./modules/useMockMdmRuntime";
import { useMockPlatformRuntime } from "./modules/useMockPlatformRuntime";
import { useMockSlaRuntime } from "./modules/useMockSlaRuntime";
import type { IMockTssRuntimeOptions } from "./useMockTssRuntime";

/**
 * SharePoint composition for the canonical TKT command path. Cross-feature
 * modules intentionally remain gateway-driven until their own adapters merge.
 */
export const useSharePointTssRuntime = (
  context: WebPartContext,
  currentUser: ICurrentUser,
  options: IMockTssRuntimeOptions,
) => {
  const adm = useMockAdmRuntime(currentUser);
  const mdm = useMockMdmRuntime();
  const sla = useMockSlaRuntime();
  const frm = useMockFrmRuntime();
  const mockPlatform = useMockPlatformRuntime(currentUser, options, adm, mdm, sla);
  const canonicalTicketCommands = React.useMemo(() => {
    const dependencies = createTicketDependencyAdapters();
    return new TicketCommandService(
      new SharePointTicketStore(context),
      dependencies.access,
      dependencies.masterData,
      dependencies.sla,
      dependencies.notification,
    );
  }, [context]);

  return {
    adm,
    frm,
    mdm,
    platform: { ...mockPlatform, canonicalTicketCommands },
    sla,
  };
};


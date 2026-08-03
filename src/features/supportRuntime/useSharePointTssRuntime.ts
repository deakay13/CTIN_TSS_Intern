import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { ICurrentUser } from "@core/models";
import {
  SharePointTicketStore,
  TicketCommandService,
  createTicketDependencyAdapters,
} from "@features/tickets";

import { useMockAdmRuntime } from "./modules/useMockAdmRuntime";
import { useFrmRuntime } from "./modules/useFrmRuntime";
import { useHybridSlaRuntime } from "./modules/useHybridSlaRuntime";
import { useMockMdmRuntime } from "./modules/useMockMdmRuntime";
import { useMockPlatformRuntime } from "./modules/useMockPlatformRuntime";
import type { IHybridTssRuntimeOptions } from "./useHybridTssRuntime";

/**
 * SharePoint composition for the canonical TKT command path. Cross-feature
 * modules intentionally remain gateway-driven until their own adapters merge.
 */
export const useSharePointTssRuntime = (
  context: WebPartContext,
  currentUser: ICurrentUser,
  options: IHybridTssRuntimeOptions,
) => {
  const adm = useMockAdmRuntime(currentUser);
  const mdm = useMockMdmRuntime();
  const sla = useHybridSlaRuntime(context);
  const frm = useFrmRuntime(context, currentUser);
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


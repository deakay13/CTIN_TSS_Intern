import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_DATA_SOURCE,
  ENV_TSS_FRM_DATA_SOURCE,
  ENV_TSS_TICKET_NUMBER_PREFIX,
} from "@config/EnvConfig";
import type { ICurrentUser } from "@core/models";

import { normalizeFrmRuntimeMode } from "./modules/frmRuntimeEnvironment";
import { createTssRuntimeFactory } from "./TssRuntimeFactory";

/** Resolves the configured TSS runtime before composing a route page. */
export const useTssRuntime = (
  context: WebPartContext,
  currentUser: ICurrentUser,
) => {
  normalizeFrmRuntimeMode(ENV_TSS_FRM_DATA_SOURCE);
  const runtimeFactory = React.useMemo(
    () => createTssRuntimeFactory(ENV_TSS_DATA_SOURCE),
    [],
  );

  return runtimeFactory.useRuntime(context, currentUser, {
    ticketNumberPrefix: ENV_TSS_TICKET_NUMBER_PREFIX,
  });
};

export type TssRuntime = ReturnType<typeof useTssRuntime>;

import * as React from "react";

import { ENV_TSS_DATA_SOURCE, ENV_TSS_TICKET_NUMBER_PREFIX } from "@config/EnvConfig";
import type { ICurrentUser } from "@core/models";

import { createTssRuntimeFactory } from "./TssRuntimeFactory";

/** Resolves the configured TSS runtime before composing a route page. */
export const useTssRuntime = (currentUser: ICurrentUser) => {
  const runtimeFactory = React.useMemo(
    () => createTssRuntimeFactory(ENV_TSS_DATA_SOURCE),
    [],
  );

  return runtimeFactory.useRuntime(currentUser, {
    ticketNumberPrefix: ENV_TSS_TICKET_NUMBER_PREFIX,
  });
};

export type TssRuntime = ReturnType<typeof useTssRuntime>;

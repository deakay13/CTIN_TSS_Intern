import * as React from "react";
import type { WebPartContext } from "@microsoft/sp-webpart-base";

import {
  ENV_TSS_DATA_SOURCE,
  ENV_TSS_FRM_DATA_SOURCE,
  ENV_TSS_TICKET_NUMBER_PREFIX,
} from "@config/EnvConfig";
import type { ICurrentUser } from "@core/models";

import { createTssRuntimeFactory } from "./TssRuntimeFactory";

/** Resolves the configured TSS runtime before composing a route page. */
export const useTssRuntime = (
  context: WebPartContext,
  currentUser: ICurrentUser,
) => {
  if (ENV_TSS_FRM_DATA_SOURCE.trim().toLowerCase() !== "sharepoint") {
    throw new Error(
      "TSS_FRM_DATA_SOURCE chỉ hỗ trợ giá trị 'sharepoint'.",
    );
  }
  const runtimeFactory = React.useMemo(
    () => createTssRuntimeFactory(ENV_TSS_DATA_SOURCE),
    [],
  );

  return runtimeFactory.useRuntime(context, currentUser, {
    ticketNumberPrefix: ENV_TSS_TICKET_NUMBER_PREFIX,
  });
};

export type TssRuntime = ReturnType<typeof useTssRuntime>;

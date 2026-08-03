import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_FRM_DATA_SOURCE } from "@config/EnvConfig";
import type { ICurrentUser } from "@core/models";
import type { ILocationLike } from "./frmRuntimeEnvironment";
import { normalizeFrmRuntimeMode } from "./frmRuntimeEnvironment";
import type { IFrmRuntime } from "./frmRuntimeTypes";
import { useMockFrmRuntime } from "./useMockFrmRuntime";
import { useSharePointFrmRuntime } from "./useSharePointFrmRuntime";

const configuredMode = normalizeFrmRuntimeMode(ENV_TSS_FRM_DATA_SOURCE);
const useConfiguredFrmRuntime =
  configuredMode === "mock"
    ? useMockFrmRuntime
    : useSharePointFrmRuntime;

export const useFrmRuntime = (
  context: WebPartContext,
  currentUser: ICurrentUser,
  location?: ILocationLike,
): IFrmRuntime => useConfiguredFrmRuntime(context, currentUser, location);

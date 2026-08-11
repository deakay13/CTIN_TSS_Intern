import type { WebPartContext } from "@microsoft/sp-webpart-base";

import { ENV_TSS_FRM_DATA_SOURCE } from "@config/EnvConfig";
import type { ICurrentUser } from "@core/models";
import type { ILocationLike } from "./frmRuntimeEnvironment";
import { FrmConfigurationError, normalizeFrmRuntimeMode } from "./frmRuntimeEnvironment";
import type { IFrmRuntime } from "./frmRuntimeTypes";
import { useSharePointFrmRuntime } from "./useSharePointFrmRuntime";

let configurationError: string | undefined;
try {
  normalizeFrmRuntimeMode(ENV_TSS_FRM_DATA_SOURCE);
} catch (error) {
  configurationError = error instanceof FrmConfigurationError
    ? error.message
    : "Cấu hình nguồn dữ liệu FRM không hợp lệ.";
}

const useFailClosedFrmRuntime = (): IFrmRuntime => ({
  mode: "sharepoint",
  status: "error",
  error: configurationError || "Cấu hình nguồn dữ liệu FRM không hợp lệ.",
  retry: () => undefined,
});

const useConfiguredFrmRuntime = configurationError
  ? useFailClosedFrmRuntime
  : useSharePointFrmRuntime;

export const useFrmRuntime = (
  context: WebPartContext,
  currentUser: ICurrentUser,
  location?: ILocationLike,
): IFrmRuntime => {
  void location;
  return useConfiguredFrmRuntime(context, currentUser);
};

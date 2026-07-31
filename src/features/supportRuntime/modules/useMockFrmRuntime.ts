import type { WebPartContext } from "@microsoft/sp-webpart-base";

import type { ICurrentUser } from "@core/models";
import type { IFrmRuntime } from "./frmRuntimeTypes";
import type { ILocationLike } from "./frmRuntimeEnvironment";
import { isLocalhostOrWorkbench } from "./frmRuntimeEnvironment";

const getLocation = (): ILocationLike | undefined => {
  if (typeof window !== "undefined" && window.location) return window.location;
  return undefined;
};

export const useMockFrmRuntime = (
  _context: WebPartContext,
  _currentUser: ICurrentUser,
  location?: ILocationLike,
): IFrmRuntime => {
  const isLocal = isLocalhostOrWorkbench(location || getLocation());

  if (!isLocal) {
    return {
      mode: "mock",
      status: "error",
      error: "FRM mock chỉ được phép chạy từ local Workbench.",
      retry: () => undefined,
    };
  }

  return {
    mode: "mock",
    status: "loading",
    retry: () => undefined,
  };
};

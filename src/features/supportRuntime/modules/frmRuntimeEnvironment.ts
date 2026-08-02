import type { FrmRuntimeMode } from "./frmRuntimeTypes";

export class FrmConfigurationError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "FrmConfigurationError";
    Object.setPrototypeOf(this, FrmConfigurationError.prototype);
  }
}

export interface ILocationLike {
  hostname?: string;
  pathname?: string;
}

export const normalizeFrmRuntimeMode = (
  dataSource: string,
): FrmRuntimeMode => {
  const normalized = (dataSource || "").trim().toLowerCase();
  if (normalized === "mock") return "mock";
  if (normalized === "sharepoint") return "sharepoint";
  throw new FrmConfigurationError(
    `Unsupported TSS_FRM_DATA_SOURCE '${dataSource}'. Supported values are: 'mock', 'sharepoint'.`,
  );
};

export const isLocalhostOrWorkbench = (
  location?: ILocationLike,
): boolean => {
  if (!location) return false;
  const hostname = (location.hostname || "").toLowerCase();
  const pathname = (location.pathname || "").toLowerCase();

  return (
    hostname === "localhost" ||
    hostname === "127.0.0.1" ||
    pathname.endsWith("/workbench.aspx")
  );
};

export const validateMockEnvironment = (
  location?: ILocationLike,
): boolean => {
  return isLocalhostOrWorkbench(location);
};

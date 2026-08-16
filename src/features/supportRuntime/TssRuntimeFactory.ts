import { useHybridTssRuntime } from "./useHybridTssRuntime";
import { useSharePointTssRuntime } from "./useSharePointTssRuntime";

export type TssDataSource = "mock" | "sharepoint";

export interface ITssRuntimeFactory {
  readonly dataSource: TssDataSource;
  readonly useRuntime: typeof useHybridTssRuntime | typeof useSharePointTssRuntime;
}

export interface IRuntimeLocationLike {
  readonly hostname?: string;
  readonly pathname?: string;
}

export class TssDataSourceConfigurationError extends Error {
  public constructor(message: string) {
    super(message);
    this.name = "TssDataSourceConfigurationError";
    Object.setPrototypeOf(this, TssDataSourceConfigurationError.prototype);
  }
}

const mockRuntimeFactory: ITssRuntimeFactory = {
  dataSource: "mock",
  useRuntime: useHybridTssRuntime,
};

const sharePointRuntimeFactory: ITssRuntimeFactory = {
  dataSource: "sharepoint",
  useRuntime: useSharePointTssRuntime,
};

const normalizeDataSource = (dataSource: string): string => dataSource.trim().toLowerCase();

const isLocalWorkbench = (location?: IRuntimeLocationLike): boolean => {
  if (!location) return false;
  const hostname = (location.hostname || "").toLowerCase();
  const pathname = (location.pathname || "").toLowerCase();
  return hostname === "localhost" || hostname === "127.0.0.1" || pathname.endsWith("/workbench.aspx");
};

const browserLocation = (): IRuntimeLocationLike | undefined =>
  typeof window === "undefined" ? undefined : window.location;

/** Selects the runtime explicitly while preserving the shared composition surface. */
export const createTssRuntimeFactory = (
  dataSource: string,
  location: IRuntimeLocationLike | undefined = browserLocation(),
): ITssRuntimeFactory => {
  switch (normalizeDataSource(dataSource)) {
    case "mock":
      if (!isLocalWorkbench(location)) {
        throw new TssDataSourceConfigurationError(
          "TSS mock runtime chỉ được phép trên localhost hoặc SharePoint Workbench.",
        );
      }
      return mockRuntimeFactory;
    case "sharepoint":
      return sharePointRuntimeFactory;
    default:
      throw new TssDataSourceConfigurationError(
        `Unsupported TSS data source '${dataSource}'. Supported values are: mock, sharepoint.`,
      );
  }
};

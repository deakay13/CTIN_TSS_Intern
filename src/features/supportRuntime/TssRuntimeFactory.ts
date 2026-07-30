import { useHybridTssRuntime } from "./useHybridTssRuntime";

export type TssDataSource = "mock" | "sharepoint";

export interface ITssRuntimeFactory {
  readonly dataSource: TssDataSource;
  readonly useRuntime: typeof useHybridTssRuntime;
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

const normalizeDataSource = (dataSource: string): string => dataSource.trim().toLowerCase();

/**
 * Selects the runtime explicitly. SharePoint is intentionally rejected until
 * every adapter required by the TSS UI is available.
 */
export const createTssRuntimeFactory = (dataSource: string): ITssRuntimeFactory => {
  switch (normalizeDataSource(dataSource)) {
    case "mock":
      return mockRuntimeFactory;
    case "sharepoint":
      throw new TssDataSourceConfigurationError(
        "TSS_DATA_SOURCE is set to 'sharepoint', but SharePoint runtime adapters are not available yet. Set TSS_DATA_SOURCE=mock until the adapters are implemented.",
      );
    default:
      throw new TssDataSourceConfigurationError(
        `Unsupported TSS data source '${dataSource}'. Supported values are: mock, sharepoint.`,
      );
  }
};

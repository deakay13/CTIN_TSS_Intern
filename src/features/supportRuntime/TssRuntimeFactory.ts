import { useHybridTssRuntime } from "./useHybridTssRuntime";
import { useSharePointTssRuntime } from "./useSharePointTssRuntime";

export type TssDataSource = "mock" | "sharepoint";

export interface ITssRuntimeFactory {
  readonly dataSource: TssDataSource;
  readonly useRuntime: typeof useHybridTssRuntime | typeof useSharePointTssRuntime;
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

/** Selects the runtime explicitly while preserving the shared composition surface. */
export const createTssRuntimeFactory = (dataSource: string): ITssRuntimeFactory => {
  switch (normalizeDataSource(dataSource)) {
    case "mock":
      return mockRuntimeFactory;
    case "sharepoint":
      return sharePointRuntimeFactory;
    default:
      throw new TssDataSourceConfigurationError(
        `Unsupported TSS data source '${dataSource}'. Supported values are: mock, sharepoint.`,
      );
  }
};

import { useMockTssRuntime } from "./useMockTssRuntime";
import { useSharePointTssRuntime } from "./useSharePointTssRuntime";

export type TssDataSource = "mock" | "sharepoint";

export interface ITssRuntimeFactory {
  readonly dataSource: TssDataSource;
  readonly useRuntime: typeof useMockTssRuntime;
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
  useRuntime: useMockTssRuntime,
};

const normalizeDataSource = (dataSource: string): string => dataSource.trim().toLowerCase();

/**
 * Selects the runtime explicitly. Both runtimes expose the same composition
 * surface; TKT canonical commands use their configured persistence boundary.
 */
export const createTssRuntimeFactory = (dataSource: string): ITssRuntimeFactory => {
  switch (normalizeDataSource(dataSource)) {
    case "mock":
      return mockRuntimeFactory;
    case "sharepoint":
      return { dataSource: "sharepoint", useRuntime: useSharePointTssRuntime };
    default:
      throw new TssDataSourceConfigurationError(
        `Unsupported TSS data source '${dataSource}'. Supported values are: mock, sharepoint.`,
      );
  }
};

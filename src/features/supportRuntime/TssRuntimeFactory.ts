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

const sharepointRuntimeFactory: ITssRuntimeFactory = {
  dataSource: "sharepoint",
  useRuntime: useHybridTssRuntime,
};

const normalizeDataSource = (dataSource: string): string => dataSource.trim().toLowerCase();

/**
 * Selects the runtime explicitly.
 */
export const createTssRuntimeFactory = (dataSource: string): ITssRuntimeFactory => {
  switch (normalizeDataSource(dataSource)) {
    case "mock":
      return mockRuntimeFactory;
    case "sharepoint":
      return sharepointRuntimeFactory;
    default:
      return mockRuntimeFactory;
  }
};

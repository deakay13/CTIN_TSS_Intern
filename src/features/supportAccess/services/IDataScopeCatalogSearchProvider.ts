export type KeyedDataScopeType = 'Region' | 'Team' | 'Project' | 'Customer';

export interface IDataScopeCatalogOption {
  key: string;
  label: string;
  description?: string;
}

export interface IDataScopeCatalogPage {
  items: IDataScopeCatalogOption[];
  continuationToken?: string;
}

export interface IDataScopeResolveResult {
  items: IDataScopeCatalogOption[];
  unavailableKeys: string[];
}

export interface IDataScopeCatalogSearchProvider {
  search(
    scopeType: KeyedDataScopeType,
    keyword: string,
    continuationToken?: string,
    signal?: AbortSignal,
  ): Promise<IDataScopeCatalogPage>;

  resolveKeys(
    scopeType: KeyedDataScopeType,
    keys: readonly string[],
    signal?: AbortSignal,
  ): Promise<IDataScopeResolveResult>;
}

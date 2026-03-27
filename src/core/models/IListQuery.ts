export interface IListOrderBy {
  field: string;
  ascending?: boolean;
}

export interface IListQueryOptions {
  select?: string[];
  expand?: string[];
  filter?: string;
  keyword?: string;
  keywordFields?: string[];
  orderBy?: IListOrderBy[];
  top?: number;
  params?: Record<string, string | undefined>;
}

export interface IListGetItemOptions {
  select?: string[];
  expand?: string[];
}

export interface IListQueryResult<T = any> {
  items: T[];
  nextLink?: string;
}

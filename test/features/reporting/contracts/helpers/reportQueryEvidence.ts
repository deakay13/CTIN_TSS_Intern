import type { IListOrderBy, IListQueryOptions } from "../../../../../src/core/models/IListQuery";

type QueryMethod = (...args: any[]) => unknown;

interface IQueryRepositoryBoundary {
  getItems: QueryMethod;
  getItemsByUrl: QueryMethod;
  getAllItems: QueryMethod;
}

export interface IReportQueryPageEvidence {
  readonly listTitle: string;
  readonly select: readonly string[];
  readonly expand: readonly string[];
  readonly filter: string | undefined;
  readonly orderBy: readonly IListOrderBy[];
  readonly top: number | undefined;
}

export interface IReportQueryEvidence {
  readonly getItems: jest.SpyInstance;
  readonly getItemsByUrl: jest.SpyInstance;
  readonly getAllItems: jest.SpyInstance;
  readonly pages: readonly IReportQueryPageEvidence[];
  readonly continuationUrls: readonly string[];
}

export interface IReportQueryFilterRule {
  readonly listTitle: string;
  readonly allOf: readonly string[];
}

const queryOptions = (value: unknown): IListQueryOptions => (
  value !== null && typeof value === "object"
    ? value as IListQueryOptions
    : {}
);

const asStrings = (value: unknown): readonly string[] => (
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []
);

const escapeRegExp = (value: string): string => (
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
);

const isOutsideODataString = (filter: string, index: number): boolean => {
  let insideString = false;
  for (let cursor = 0; cursor < index; cursor += 1) {
    if (filter[cursor] !== "'") continue;
    if (insideString && filter[cursor + 1] === "'") {
      cursor += 1;
      continue;
    }
    insideString = !insideString;
  }
  return !insideString;
};

const containsODataClause = (filter: string, clause: string): boolean => {
  const matcher = new RegExp(
    `(^|[\\s(])(${escapeRegExp(clause)})(?=$|[\\s)])`,
    "g",
  );
  let match = matcher.exec(filter);
  while (match) {
    const clauseStart = match.index + match[1].length;
    if (isOutsideODataString(filter, clauseStart)) return true;
    match = matcher.exec(filter);
  }
  return false;
};

export const captureReportQueryEvidence = (
  repository: IQueryRepositoryBoundary,
): IReportQueryEvidence => {
  const getItems = jest.spyOn(repository, "getItems");
  const getItemsByUrl = jest.spyOn(repository, "getItemsByUrl");
  const getAllItems = jest.spyOn(repository, "getAllItems");

  return {
    getItems,
    getItemsByUrl,
    getAllItems,
    get pages(): readonly IReportQueryPageEvidence[] {
      return getItems.mock.calls.map(([listTitle, options]) => {
        const query = queryOptions(options);
        return {
          listTitle: typeof listTitle === "string" ? listTitle : "<unknown>",
          select: asStrings(query.select),
          expand: asStrings(query.expand),
          filter: typeof query.filter === "string" ? query.filter : undefined,
          orderBy: Array.isArray(query.orderBy) ? query.orderBy : [],
          top: typeof query.top === "number" ? query.top : undefined,
        };
      });
    },
    get continuationUrls(): readonly string[] {
      return getItemsByUrl.mock.calls.map(([url]) => String(url));
    },
  };
};

export const assertReportQueryEvidence = (
  evidence: IReportQueryEvidence,
  requiresOrder: boolean,
  filterRules: readonly IReportQueryFilterRule[] = [],
): void => {
  if (evidence.getAllItems.mock.calls.length > 0) {
    throw new Error("REPORT_QUERY_FULL_SCAN");
  }

  evidence.pages.forEach((page) => {
    if (page.select.length === 0) {
      throw new Error(`REPORT_QUERY_SELECT_REQUIRED:${page.listTitle}`);
    }
    if (page.expand.some((lookup) => lookup.indexOf("/") >= 0)) {
      throw new Error(`REPORT_QUERY_EXPAND_DEPTH_EXCEEDED:${page.listTitle}`);
    }
    if (!Number.isInteger(page.top) || page.top === undefined || page.top <= 0 || page.top >= 5000) {
      throw new Error(`REPORT_QUERY_TOP_INVALID:${page.listTitle}`);
    }
    if (page.filter && /\sne\s/i.test(page.filter)) {
      throw new Error(`REPORT_QUERY_FILTER_NOT_SCOPED:${page.listTitle}`);
    }
    if (requiresOrder && page.orderBy.length === 0) {
      throw new Error(`REPORT_QUERY_ORDER_REQUIRED:${page.listTitle}`);
    }
  });

  const rulesByList = new Map<string, IReportQueryFilterRule[]>();
  filterRules.forEach((rule) => {
    const current = rulesByList.get(rule.listTitle) ?? [];
    current.push(rule);
    rulesByList.set(rule.listTitle, current);
  });
  const matchedRules = new Set<IReportQueryFilterRule>();
  evidence.pages.forEach((page) => {
    const rules = rulesByList.get(page.listTitle);
    if (!rules) return;
    if (!page.filter?.trim()) {
      throw new Error(`REPORT_QUERY_FILTER_REQUIRED:${page.listTitle}`);
    }
    const matches = rules.filter((rule) => rule.allOf.every(
      (clause) => containsODataClause(page.filter as string, clause),
    ));
    if (matches.length === 0) {
      throw new Error(`REPORT_QUERY_FILTER_SCOPE_MISMATCH:${page.listTitle}`);
    }
    matches.forEach((rule) => matchedRules.add(rule));
  });
  filterRules.forEach((rule) => {
    if (!matchedRules.has(rule)) {
      throw new Error(`REPORT_QUERY_FILTER_SCOPE_MISSING:${rule.listTitle}`);
    }
  });

  const visited = new Set<string>();
  evidence.continuationUrls.forEach((url) => {
    if (visited.has(url)) throw new Error("REPORT_QUERY_CONTINUATION_REPEATED");
    visited.add(url);
  });
};

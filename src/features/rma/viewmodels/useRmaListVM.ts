import * as React from "react";

import type { IRmaActor } from "../domain/RmaCommands";
import type { IRmaCaseListItem, IRmaListQuery, RmaOutcome, RmaStatus } from "../domain/RmaTypes";
import type { RmaCaseService } from "../services/RmaCaseService";

export interface IRmaListFilters {
  readonly keyword: string;
  readonly statuses: readonly RmaStatus[];
  readonly outcomes: readonly RmaOutcome[];
  readonly projectId?: number;
  readonly ownerId?: number;
  readonly ownerKeyword?: string;
  readonly oldDeviceId?: number;
  readonly startDate?: string;
  readonly endDate?: string;
  readonly daysFilter?: "all" | "gt7" | "gt15" | "gt30";
}

export interface IRmaListVMOptions {
  readonly actor: IRmaActor;
  readonly service: Pick<RmaCaseService, "listPage">;
  readonly pageSize?: number;
  readonly searchDelayMs?: number;
  readonly initialDeviceId?: number;
}

const emptyFilters = (initialDeviceId?: number): IRmaListFilters => ({
  keyword: "",
  statuses: [],
  outcomes: [],
  ownerKeyword: "",
  startDate: "",
  endDate: "",
  daysFilter: "all",
  oldDeviceId: initialDeviceId,
});

const calculateOpenDays = (item: IRmaCaseListItem): number => {
  const start = new Date(`${item.rmaCreatedAt.slice(0, 10)}T00:00:00`);
  const end = item.closedAt ? new Date(item.closedAt) : new Date();
  return Math.max(0, Math.floor((end.getTime() - start.getTime()) / 86400000));
};

const parseDateToTimestamp = (ddmmyyyy?: string): number | undefined => {
  if (!ddmmyyyy) return undefined;
  const parts = ddmmyyyy.split("/").map(Number);
  if (parts.length !== 3) return undefined;
  const [day, month, year] = parts;
  const date = new Date(year, month - 1, day);
  return isNaN(date.getTime()) ? undefined : date.getTime();
};

export const useRmaListVM = ({ actor, service, pageSize: initialPageSize = 50, searchDelayMs = 300, initialDeviceId }: IRmaListVMOptions) => {
  const [rawItems, setRawItems] = React.useState<readonly IRmaCaseListItem[]>([]);
  const [state, setState] = React.useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = React.useState<string>();
  const [pageSize, setPageSizeState] = React.useState<number>(initialPageSize);
  const [filters, setFilters] = React.useState<IRmaListFilters>(() => emptyFilters(initialDeviceId));
  const [appliedFilters, setAppliedFilters] = React.useState<IRmaListFilters>(() => emptyFilters(initialDeviceId));
  const [cursorHistory, setCursorHistory] = React.useState<readonly (string | undefined)[]>([undefined]);
  const [cursorIndex, setCursorIndex] = React.useState(0);
  const [nextLink, setNextLink] = React.useState<string>();
  const requestRef = React.useRef(0);

  const load = React.useCallback(async (
    applied: IRmaListFilters,
    cursor?: string,
    currentPageSize = pageSize,
  ): Promise<void> => {
    const requestId = ++requestRef.current;
    setState("loading");
    setError(undefined);
    const query: IRmaListQuery = {
      keyword: applied.keyword.trim() || undefined,
      statuses: applied.statuses.length ? applied.statuses : undefined,
      outcomes: applied.outcomes.length ? applied.outcomes : undefined,
      projectId: applied.projectId,
      ownerId: applied.ownerId,
      oldDeviceId: applied.oldDeviceId,
      nextLink: cursor,
      pageSize: currentPageSize,
    };
    try {
      const page = await service.listPage(query, actor);
      if (requestId !== requestRef.current) return;
      setRawItems(page.items);
      setNextLink(page.nextLink);
      setState("ready");
    } catch (caught) {
      if (requestId !== requestRef.current) return;
      setError(caught instanceof Error ? caught.message : "Không thể tải danh sách RMA.");
      setState("error");
    }
  }, [actor, pageSize, service]);

  React.useEffect(() => {
    void load(appliedFilters, cursorHistory[cursorIndex], pageSize);
  }, [appliedFilters, cursorHistory, cursorIndex, load, pageSize]);

  React.useEffect(() => {
    if (filters.keyword === appliedFilters.keyword) return undefined;
    const timer = setTimeout(() => {
      setAppliedFilters((current) => ({ ...current, keyword: filters.keyword }));
      setCursorHistory([undefined]);
      setCursorIndex(0);
    }, searchDelayMs);
    return () => clearTimeout(timer);
  }, [appliedFilters.keyword, filters.keyword, searchDelayMs]);

  const setFilter = React.useCallback(<K extends keyof IRmaListFilters>(field: K, value: IRmaListFilters[K]): void => {
    setFilters((current) => ({ ...current, [field]: value }));
  }, []);

  const apply = React.useCallback((overrides?: Partial<IRmaListFilters>): void => {
    setAppliedFilters((current) => {
      const base = { ...filters, ...overrides };
      return base;
    });
    if (overrides) {
      setFilters((current) => ({ ...current, ...overrides }));
    }
    setCursorHistory([undefined]);
    setCursorIndex(0);
  }, [filters]);

  const reset = React.useCallback((): void => {
    const empty = emptyFilters(initialDeviceId);
    setFilters(empty);
    setAppliedFilters(empty);
    setCursorHistory([undefined]);
    setCursorIndex(0);
  }, [initialDeviceId]);

  const resetAdvanced = React.useCallback((): void => {
    const nextAdvanced = {
      ownerKeyword: "",
      startDate: "",
      endDate: "",
      daysFilter: "all" as const,
    };
    setFilters((current) => ({
      ...current,
      ...nextAdvanced,
    }));
    setAppliedFilters((current) => ({
      ...current,
      ...nextAdvanced,
    }));
    setCursorHistory([undefined]);
    setCursorIndex(0);
  }, []);

  const next = React.useCallback((): void => {
    if (!nextLink) return;
    setCursorHistory((current) => current.slice(0, cursorIndex + 1).concat(nextLink));
    setCursorIndex((current) => current + 1);
  }, [cursorIndex, nextLink]);

  const previous = React.useCallback((): void => {
    if (cursorIndex > 0) setCursorIndex((current) => current - 1);
  }, [cursorIndex]);

  const setPageSize = React.useCallback((newSize: number): void => {
    setPageSizeState(newSize);
    setCursorHistory([undefined]);
    setCursorIndex(0);
  }, []);

  const items = React.useMemo(() => {
    let result = rawItems;
    if (appliedFilters.ownerKeyword?.trim()) {
      const needle = appliedFilters.ownerKeyword.trim().toLowerCase();
      result = result.filter((item) =>
        (item.ownerName && item.ownerName.toLowerCase().indexOf(needle) !== -1) ||
        (item.ownerEmail && item.ownerEmail.toLowerCase().indexOf(needle) !== -1),
      );
    }
    if (appliedFilters.startDate) {
      const startTs = parseDateToTimestamp(appliedFilters.startDate);
      if (startTs !== undefined) {
        result = result.filter((item) => {
          const itemDate = new Date(`${item.rmaCreatedAt.slice(0, 10)}T00:00:00`).getTime();
          return !isNaN(itemDate) && itemDate >= startTs;
        });
      }
    }
    if (appliedFilters.endDate) {
      const endTs = parseDateToTimestamp(appliedFilters.endDate);
      if (endTs !== undefined) {
        const endDayTs = endTs + 86400000 - 1;
        result = result.filter((item) => {
          const itemDate = new Date(`${item.rmaCreatedAt.slice(0, 10)}T00:00:00`).getTime();
          return !isNaN(itemDate) && itemDate <= endDayTs;
        });
      }
    }
    if (appliedFilters.daysFilter && appliedFilters.daysFilter !== "all") {
      const threshold = appliedFilters.daysFilter === "gt7" ? 7 : appliedFilters.daysFilter === "gt15" ? 15 : 30;
      result = result.filter((item) => calculateOpenDays(item) >= threshold);
    }
    return result;
  }, [rawItems, appliedFilters.ownerKeyword, appliedFilters.startDate, appliedFilters.endDate, appliedFilters.daysFilter]);

  const advancedFilterCount = [
    Boolean(filters.ownerKeyword?.trim()),
    Boolean(filters.startDate),
    Boolean(filters.endDate),
    Boolean(filters.daysFilter && filters.daysFilter !== "all"),
  ].filter(Boolean).length;

  return {
    items,
    state,
    error,
    filters,
    appliedFilters,
    advancedFilterCount,
    currentPage: cursorIndex + 1,
    pageSize,
    setPageSize,
    isEmpty: state === "ready" && items.length === 0,
    hasNext: Boolean(nextLink),
    hasPrevious: cursorIndex > 0,
    setFilter,
    apply,
    reset,
    resetAdvanced,
    next,
    previous,
    retry: () => load(appliedFilters, cursorHistory[cursorIndex], pageSize),
  };
};

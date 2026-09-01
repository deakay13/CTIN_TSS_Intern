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
  readonly oldDeviceId?: number;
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
  oldDeviceId: initialDeviceId,
});

export const useRmaListVM = ({ actor, service, pageSize = 50, searchDelayMs = 300, initialDeviceId }: IRmaListVMOptions) => {
  const [items, setItems] = React.useState<readonly IRmaCaseListItem[]>([]);
  const [state, setState] = React.useState<"loading" | "ready" | "error">("loading");
  const [error, setError] = React.useState<string>();
  const [filters, setFilters] = React.useState<IRmaListFilters>(() => emptyFilters(initialDeviceId));
  const [appliedFilters, setAppliedFilters] = React.useState<IRmaListFilters>(() => emptyFilters(initialDeviceId));
  const [cursorHistory, setCursorHistory] = React.useState<readonly (string | undefined)[]>([undefined]);
  const [cursorIndex, setCursorIndex] = React.useState(0);
  const [nextLink, setNextLink] = React.useState<string>();
  const requestRef = React.useRef(0);

  const load = React.useCallback(async (
    applied: IRmaListFilters,
    cursor?: string,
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
      pageSize,
    };
    try {
      const page = await service.listPage(query, actor);
      if (requestId !== requestRef.current) return;
      setItems(page.items);
      setNextLink(page.nextLink);
      setState("ready");
    } catch (caught) {
      if (requestId !== requestRef.current) return;
      setError(caught instanceof Error ? caught.message : "Không thể tải danh sách RMA.");
      setState("error");
    }
  }, [actor, pageSize, service]);

  React.useEffect(() => { void load(appliedFilters, cursorHistory[cursorIndex]); }, [appliedFilters, cursorHistory, cursorIndex, load]);

  React.useEffect(() => {
    if (filters.keyword === appliedFilters.keyword) return undefined;
    const timer = setTimeout(() => {
      setAppliedFilters((current) => ({ ...current, keyword: filters.keyword }));
      setCursorHistory([undefined]); setCursorIndex(0);
    }, searchDelayMs);
    return () => clearTimeout(timer);
  }, [appliedFilters.keyword, filters.keyword, searchDelayMs]);

  const setFilter = React.useCallback(<K extends keyof IRmaListFilters>(field: K, value: IRmaListFilters[K]): void => {
    setFilters((current) => ({ ...current, [field]: value }));
  }, []);

  const apply = React.useCallback((): void => {
    setAppliedFilters({ ...filters });
    setCursorHistory([undefined]); setCursorIndex(0);
  }, [filters]);

  const reset = React.useCallback((): void => {
    const empty = emptyFilters(initialDeviceId);
    setFilters(empty); setAppliedFilters(empty);
    setCursorHistory([undefined]); setCursorIndex(0);
  }, [initialDeviceId]);

  const next = React.useCallback((): void => {
    if (!nextLink) return;
    setCursorHistory((current) => current.slice(0, cursorIndex + 1).concat(nextLink));
    setCursorIndex((current) => current + 1);
  }, [cursorIndex, nextLink]);

  const previous = React.useCallback((): void => {
    if (cursorIndex > 0) setCursorIndex((current) => current - 1);
  }, [cursorIndex]);

  return {
    items, state, error, filters,
    isEmpty: state === "ready" && items.length === 0,
    hasNext: Boolean(nextLink),
    hasPrevious: cursorIndex > 0,
    setFilter, apply, reset, next, previous,
    retry: () => load(appliedFilters, cursorHistory[cursorIndex]),
  };
};

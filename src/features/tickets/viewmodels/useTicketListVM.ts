import * as React from "react";
import { useIsMobile } from "@core/hooks";
import { toTicketUserMessage } from "./ticketUserMessage";

import type { SlaState } from "@features/supportCore";
import type { TktStatus } from "../contracts/ITicketContracts";
import type { TicketSlaRelationState } from "../contracts/ITicketDependencyGateways";
import { TICKET_PERMISSION_ACTION_CODES, type ITicketRuntimeAccess, type TicketPermissionActionCode } from "../contracts/TicketAuthorization";

import type { ITicket } from "../models/ITicket";

export type TicketQueueKind =
  | "my_tickets"
  | "all"
  | "in_progress"
  | "resolved"
  | "waiting"
  | "cancelled"
  | "closed"
  // Kept for compatibility with callers that still use the retired queue names.
  | "active"
  | "sla_risk"
  | "pending_approval";

export interface ITicketQueueItem extends ITicket {
  slaState?: SlaState;
  slaElapsedPercent?: number;
  /** SLA configuration could not be resolved for this Ticket; the queue remains available. */
  slaConfigurationError?: string;
  slaRelationState?: TicketSlaRelationState;
  slaRelationMessage?: string;
}

export interface ITicketQueueDataSource {
  loadQueue(
    access?: unknown,
    queueKind?: TicketQueueKind,
    options?: {
      teamId?: number;
      search?: string;
      status?: TktStatus | readonly TktStatus[];
      priority?: string;
      ticketType?: string;
      region?: string;
      assigneeId?: string;
      requesterEmail?: string;
      createdFrom?: Date;
      createdTo?: Date;
      pageSize?: number;
      pageNumber?: number;
      continuationToken?: string;
      slaState?: string;
    },
  ): Promise<ITicketQueuePage>;
  loadCounts(
    access?: unknown,
    filters?: ITicketListServerFilters,
    forceRefresh?: boolean,
  ): Promise<ITicketQueueCounts>;
  loadTicketForAction?(ticketId: number): Promise<ITicketQueueItem | undefined>;
}

export interface ITicketQueuePage {
  readonly items: readonly ITicketQueueItem[];
  readonly pageNumber: number;
  readonly pageSize: number;
  readonly hasNextPage: boolean;
  readonly continuationToken?: string;
  readonly dataQualityIssueCount?: number;
}

export interface IUseTicketListVMOptions {
  access: ITicketRuntimeAccess;
  dataSource: ITicketQueueDataSource;
}

export interface ITicketQueueCounts {
  myTickets: number;
  teamQueue: number;
  slaRisk: number;
  pendingApproval: number;
  all: number;
  total: number;
  newItems: number;
  inProgress: number;
  waiting: number;
  resolved: number;
  cancelled: number;
  closed: number;
  atRisk: number;
  breached: number;
}

interface ITicketListState {
  isLoading: boolean;
  error?: string;
  items: readonly ITicketQueueItem[];
  hasNextPage: boolean;
  continuationToken?: string;
  dataQualityIssueCount?: number;
}

export interface ITicketListServerFilters {
  readonly search?: string;
  readonly status?: TktStatus | readonly TktStatus[];
  readonly priority?: string;
  readonly ticketType?: string;
  readonly region?: string;
  readonly assigneeId?: string;
  readonly requesterEmail?: string;
  readonly createdFrom?: Date;
  readonly createdTo?: Date;
  readonly slaState?: string;
}

const INITIAL_STATE: ITicketListState = {
  isLoading: true,
  items: [],
  hasNextPage: false,
};

const getAccessScopeKey = (access: ITicketRuntimeAccess): string =>
  [access.snapshot.principalEmail, access.snapshot.resolvedAt].concat(
    Object.entries(access.snapshot.decisions).map(([action, decision]) => `${action}:${decision.allowed}`),
  ).join("|");

/** Full Ticket scope starts in the global queue; scoped users start with active work. */
export const getDefaultTicketQueue = (access: ITicketRuntimeAccess): TicketQueueKind => {
  const readDecision = access.snapshot.decisions[TICKET_PERMISSION_ACTION_CODES.read];
  const hasFullScope = readDecision?.allowed === true
    && (readDecision.effectiveScope.all || readDecision.effectiveScope.isSystemAdmin);
  return hasFullScope ? "all" : "in_progress";
};

export const useTicketListVM = ({
  access,
  dataSource,
}: IUseTicketListVMOptions) => {
  const isMobile = useIsMobile(768);
  const accessScopeKey = getAccessScopeKey(access);
  const [queue, setQueue] = React.useState<TicketQueueKind>(() => getDefaultTicketQueue(access));
  const [serverFilters, setServerFilters] = React.useState<ITicketListServerFilters>({});
  const [pageSize, setPageSizeState] = React.useState(isMobile ? 5 : 10);
  const [currentPage, setCurrentPage] = React.useState(1);
  const [lastRefreshedAt, setLastRefreshedAt] = React.useState<Date>(() => new Date());
  const [state, setState] = React.useState<ITicketListState>(INITIAL_STATE);
  const [counts, setCounts] = React.useState<ITicketQueueCounts>({
    myTickets: 0, teamQueue: 0, slaRisk: 0, pendingApproval: 0, all: 0,
    total: 0, newItems: 0, inProgress: 0, waiting: 0, resolved: 0, cancelled: 0, closed: 0,
    atRisk: 0, breached: 0,
  });
  const [isCountLoading, setIsCountLoading] = React.useState(true);
  const [countError, setCountError] = React.useState<string>();
  const accessRef = React.useRef(access);
  const pageCacheRef = React.useRef(new Map<number, ITicketQueuePage>());
  const cursorByPageRef = React.useRef(new Map<number, string | undefined>([[1, undefined]]));
  const requestIdRef = React.useRef(0);
  const countRequestIdRef = React.useRef(0);

  React.useEffect(() => {
    accessRef.current = access;
  }, [accessScopeKey]);

  const loadPage = React.useCallback(async (
    pageNumber: number,
    continuationToken: string | undefined,
    forceRefresh = false,
  ): Promise<void> => {
    if (!forceRefresh) {
      const cached = pageCacheRef.current.get(pageNumber);
      if (cached) {
        setCurrentPage(pageNumber);
        setState({
          isLoading: false,
          items: cached.items,
          hasNextPage: cached.hasNextPage,
          continuationToken: cached.continuationToken,
          dataQualityIssueCount: cached.dataQualityIssueCount,
        });
        return;
      }
    }
    const requestId = requestIdRef.current + 1;
    requestIdRef.current = requestId;
    setState((current) => ({ ...current, isLoading: true, error: undefined }));
    try {
      const scopedAccess = accessRef.current;
      const page = await dataSource.loadQueue(scopedAccess, queue, {
        ...serverFilters,
        pageSize,
        pageNumber,
        continuationToken,
      });
      if (requestIdRef.current !== requestId) return;
      pageCacheRef.current.set(pageNumber, page);
      if (page.continuationToken) cursorByPageRef.current.set(pageNumber + 1, page.continuationToken);
      setLastRefreshedAt(new Date());
      setCurrentPage(pageNumber);
      setState({
        isLoading: false,
        items: page.items,
        hasNextPage: page.hasNextPage,
        continuationToken: page.continuationToken,
        dataQualityIssueCount: page.dataQualityIssueCount,
      });
    } catch (error) {
      if (requestIdRef.current !== requestId) return;
      // eslint-disable-next-line no-console
      console.error("[TKT_LIST_LOAD_FAILED]", JSON.stringify({
        queue,
        pageNumber,
        forceRefresh,
        serverFilters,
        rawMessage: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      }, null, 2));
      setState({
        isLoading: false,
        items: [],
        hasNextPage: false,
        error: toTicketUserMessage(error, "Không thể tải danh sách yêu cầu hỗ trợ."),
      });
    }
  }, [dataSource, pageSize, queue, serverFilters]);

  const loadCounts = React.useCallback(async (forceRefresh = false): Promise<void> => {
    const requestId = countRequestIdRef.current + 1;
    countRequestIdRef.current = requestId;
    setIsCountLoading(true);
    setCountError(undefined);
    try {
      const result = await dataSource.loadCounts(accessRef.current, serverFilters, forceRefresh);
      if (countRequestIdRef.current !== requestId) return;
      setCounts(result);
    } catch (error) {
      if (countRequestIdRef.current !== requestId) return;
      // eslint-disable-next-line no-console
      console.error("[TKT_COUNT_LOAD_FAILED]", JSON.stringify({
        queue,
        forceRefresh,
        serverFilters,
        rawMessage: error instanceof Error ? error.message : String(error),
        stack: error instanceof Error ? error.stack : undefined,
      }, null, 2));
      setCountError(toTicketUserMessage(error, "Không thể tải số lượng phiếu yêu cầu."));
    } finally {
      if (countRequestIdRef.current === requestId) setIsCountLoading(false);
    }
  }, [dataSource, serverFilters]);

  const resetAndLoad = React.useCallback(async (forceRefresh = false): Promise<void> => {
    requestIdRef.current += 1;
    pageCacheRef.current.clear();
    cursorByPageRef.current = new Map([[1, undefined]]);
    setCurrentPage(1);
    await Promise.all([loadPage(1, undefined, forceRefresh), loadCounts(forceRefresh)]);
  }, [loadCounts, loadPage]);

  const reload = React.useCallback((): Promise<void> => resetAndLoad(true), [resetAndLoad]);

  React.useEffect(() => {
    void resetAndLoad();
  }, [accessScopeKey, resetAndLoad]);

  const goToNextPage = React.useCallback(async (): Promise<void> => {
    if (!state.hasNextPage || !state.continuationToken || state.isLoading) return;
    await loadPage(currentPage + 1, state.continuationToken);
  }, [currentPage, loadPage, state.continuationToken, state.hasNextPage, state.isLoading]);

  const goToPreviousPage = React.useCallback(async (): Promise<void> => {
    if (currentPage <= 1 || state.isLoading) return;
    const target = currentPage - 1;
    await loadPage(target, cursorByPageRef.current.get(target));
  }, [currentPage, loadPage, state.isLoading]);

  const setPageSize = React.useCallback((value: number): void => {
    if (![5, 10, 20, 50].includes(value) || value === pageSize) return;
    setPageSizeState(value);
  }, [pageSize]);

  const loadTicketForAction = React.useCallback(async (ticketId: number): Promise<ITicketQueueItem | undefined> => {
    return dataSource.loadTicketForAction?.(ticketId);
  }, [dataSource]);

  const canPerformAction = React.useCallback(
    (_ticket: ITicket, action: TicketPermissionActionCode): boolean => access.canAction(action),
    [access],
  );

  const canCreateTicket = React.useMemo(
    () => access.canAction(TICKET_PERMISSION_ACTION_CODES.create),
    [access],
  );

  return {
    ...state,
    queue,
    setQueue,
    serverFilters,
    setServerFilters,
    counts,
    isCountLoading,
    countError,
    currentPage,
    pageSize,
    hasNextPage: state.hasNextPage,
    goToNextPage,
    goToPreviousPage,
    setPageSize,
    lastRefreshedAt,
    reload,
    loadTicketForAction,
    canPerformAction,
    canCreateTicket,
  };
};

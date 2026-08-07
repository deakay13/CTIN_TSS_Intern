import * as React from "react";
import { toTicketUserMessage } from "./ticketUserMessage";

import {
  canAccessSupportRegion,
  canPerformSupportAction,
  type ISupportAccess,
  type SupportAction,
} from "@features/supportAccess";
import type { SlaState } from "@features/supportCore";
import type { TktStatus } from "../contracts/ITicketContracts";

import type { ITicket } from "../models/ITicket";

export type TicketQueueKind =
  | "my_tickets"
  | "active"
  | "sla_risk"
  | "pending_approval"
  | "all";

export interface ITicketQueueItem extends ITicket {
  slaState?: SlaState;
  slaElapsedPercent?: number;
  /** SLA configuration could not be resolved for this Ticket; the queue remains available. */
  slaConfigurationError?: string;
}

export interface ITicketQueueDataSource {
  loadQueue(
    access?: ISupportAccess,
    queueKind?: TicketQueueKind,
    options?: {
      teamId?: number;
      search?: string;
      status?: TktStatus | readonly TktStatus[];
      priority?: string;
      ticketType?: string;
      assigneeId?: string;
      requesterEmail?: string;
      createdFrom?: Date;
      createdTo?: Date;
      page?: number;
      pageSize?: number;
    },
  ): Promise<readonly ITicketQueueItem[]>;
}

export interface IUseTicketListVMOptions {
  access: ISupportAccess;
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
  atRisk: number;
  breached: number;
}

interface ITicketListState {
  isLoading: boolean;
  error?: string;
  items: readonly ITicketQueueItem[];
  allItems: readonly ITicketQueueItem[];
}

export interface ITicketListServerFilters {
  readonly search?: string;
  readonly status?: TktStatus | readonly TktStatus[];
  readonly priority?: string;
  readonly ticketType?: string;
  readonly assigneeId?: string;
  readonly requesterEmail?: string;
  readonly createdFrom?: Date;
  readonly createdTo?: Date;
}

const INITIAL_STATE: ITicketListState = {
  isLoading: true,
  items: [],
  allItems: [],
};

const isActiveTicket = (ticket: ITicket): boolean =>
  ticket.status !== "Closed" && ticket.status !== "Cancelled";

const isSlaRiskTicket = (ticket: ITicketQueueItem): boolean =>
  ticket.slaState === "AtRisk" || ticket.slaState === "Breached" || ticket.slaState === "Warning";

const getSlaPriority = (state?: SlaState): number => {
  if (!state) return 0;
  switch (state) {
    case "Breached":
      return 4;
    case "AtRisk":
      return 3;
    case "Warning":
      return 2;
    case "OnTrack":
    case "Paused":
      return 1;
    default:
      return 0;
  }
};

const compareBySlaRisk = (left: ITicketQueueItem, right: ITicketQueueItem): number => {
  const priorityDifference = getSlaPriority(right.slaState) - getSlaPriority(left.slaState);
  if (priorityDifference !== 0) return priorityDifference;
  return (right.slaElapsedPercent ?? 0) - (left.slaElapsedPercent ?? 0);
};

const filterAndSortQueue = (
  access: ISupportAccess,
  items: readonly ITicketQueueItem[],
  queue: TicketQueueKind,
): readonly ITicketQueueItem[] =>
  items
    .filter((ticket) => !ticket.region || canAccessSupportRegion(access, ticket.region))
    .filter((ticket) => {
      switch (queue) {
        case "active":
          return isActiveTicket(ticket);
        case "sla_risk":
          return isSlaRiskTicket(ticket);
        case "pending_approval":
          return (ticket.status as string) === "PendingApproval";
        case "my_tickets":
          return (
            ticket.requesterEmail?.toLowerCase() === access.email.toLowerCase() ||
            ticket.assigneeEmail?.toLowerCase() === access.email.toLowerCase()
          );
        case "all":
        default:
          return true;
      }
    })
    .slice()
    .sort(compareBySlaRisk);

const getAccessScopeKey = (access: ISupportAccess): string =>
  [
    access.email,
    String(access.isActive),
    access.roles.join(","),
    access.permittedRegions.join(","),
    access.permittedSupportProjectIds.join(","),
  ].join("|");

export const useTicketListVM = ({
  access,
  dataSource,
}: IUseTicketListVMOptions) => {
  const [queue, setQueue] = React.useState<TicketQueueKind>("active");
  const [serverFilters, setServerFilters] = React.useState<ITicketListServerFilters>({});
  const [lastRefreshedAt, setLastRefreshedAt] = React.useState<Date>(() => new Date());
  const [state, setState] = React.useState<ITicketListState>(INITIAL_STATE);
  const accessScopeKey = getAccessScopeKey(access);
  const accessRef = React.useRef(access);

  React.useEffect(() => {
    accessRef.current = access;
  }, [accessScopeKey]);

  const reload = React.useCallback(async (): Promise<void> => {
    setState((current) => ({ ...current, isLoading: true, error: undefined }));
    try {
      const scopedAccess = accessRef.current;
      const hasServerFilters = Boolean(
        serverFilters.search?.trim() ||
        serverFilters.status ||
        serverFilters.priority ||
        serverFilters.ticketType ||
        serverFilters.assigneeId?.trim() ||
        serverFilters.requesterEmail?.trim() ||
        serverFilters.createdFrom ||
        serverFilters.createdTo,
      );
      // The queue ViewModel owns the complete client-side tab counts. The
      // query service defaults to a small page for detail screens, which used
      // to truncate the TSS_Tickets list before active/all filters ran.
      // Request the maximum supported page here; SharePoint pagination is
      // still handled by the repository's nextLink loop.
      const completeListInput: ITicketListServerFilters & { page: number; pageSize: number } = {
        ...serverFilters,
        page: 1,
        pageSize: 100,
      };
      const [tickets, allTickets] = hasServerFilters
        ? await Promise.all([
            dataSource.loadQueue(scopedAccess, queue, completeListInput),
            dataSource.loadQueue(scopedAccess, "all", completeListInput),
          ])
        : await dataSource.loadQueue(scopedAccess, "all", completeListInput).then((loaded) => [loaded, loaded] as const);
      setLastRefreshedAt(new Date());
      setState({
        isLoading: false,
        items: filterAndSortQueue(scopedAccess, tickets, queue),
        allItems: allTickets.filter((t) => !t.region || canAccessSupportRegion(scopedAccess, t.region)),
      });
    } catch (error) {
      setState({
        isLoading: false,
        items: [],
        allItems: [],
        error: toTicketUserMessage(error, "Không thể tải danh sách yêu cầu hỗ trợ."),
      });
    }
  }, [accessScopeKey, dataSource, queue, serverFilters]);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  const counts = React.useMemo<ITicketQueueCounts>(() => {
    const list = state.allItems.length > 0 ? state.allItems : state.items;
    const userEmail = access.email.toLowerCase();
    return {
      myTickets: list.filter(
        (t) =>
          t.requesterEmail?.toLowerCase() === userEmail ||
          t.assigneeEmail?.toLowerCase() === userEmail,
      ).length,
      teamQueue: list.filter(isActiveTicket).length,
      slaRisk: list.filter(isSlaRiskTicket).length,
      pendingApproval: list.filter((t) => (t.status as string) === "PendingApproval").length,
      all: list.length,
      total: list.length,
      newItems: list.filter((t) => t.status === "New" || (t.status as string) === "Triage").length,
      inProgress: list.filter((t) => t.status === "InProgress" || t.status === "Assigned").length,
      atRisk: list.filter((t) => t.slaState === "AtRisk" || t.slaState === "Warning").length,
      breached: list.filter((t) => t.slaState === "Breached").length,
    };
  }, [state.allItems, state.items, access.email]);

  const canPerformAction = React.useCallback(
    (ticket: ITicket, action: SupportAction): boolean =>
      canAccessSupportRegion(access, ticket.region) && canPerformSupportAction(access, action),
    [access],
  );

  const canCreateTicket = React.useMemo(
    () => canPerformSupportAction(access, "CreateTicket"),
    [access],
  );

  return {
    ...state,
    queue,
    setQueue,
    serverFilters,
    setServerFilters,
    counts,
    lastRefreshedAt,
    reload,
    canPerformAction,
    canCreateTicket,
  };
};

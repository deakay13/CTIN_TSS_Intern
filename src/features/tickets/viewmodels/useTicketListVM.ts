import * as React from "react";

import {
  canAccessSupportRegion,
  canPerformSupportAction,
  type ISupportAccess,
  type SupportAction,
} from "@features/supportAccess";
import type { SlaState } from "@features/supportCore";

import type { ITicket } from "../models/ITicket";

export type TicketQueueKind = "active" | "all";

export interface ITicketQueueItem extends ITicket {
  slaState?: SlaState;
  slaElapsedPercent?: number;
}

export interface ITicketQueueDataSource {
  loadQueue(
    access?: ISupportAccess,
    queueKind?: TicketQueueKind,
    options?: {
      teamId?: number;
      search?: string;
      status?: string;
      page?: number;
      pageSize?: number;
    },
  ): Promise<readonly ITicketQueueItem[]>;
}

export interface IUseTicketListVMOptions {
  access: ISupportAccess;
  dataSource: ITicketQueueDataSource;
}

interface ITicketListState {
  isLoading: boolean;
  error?: string;
  items: readonly ITicketQueueItem[];
}

const INITIAL_STATE: ITicketListState = {
  isLoading: true,
  items: [],
};

const isActiveTicket = (ticket: ITicket): boolean =>
  ticket.status !== "Closed" && ticket.status !== "Cancelled";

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
    .filter((ticket) => queue !== "active" || isActiveTicket(ticket))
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
      const tickets = await dataSource.loadQueue(scopedAccess);
      setState({
        isLoading: false,
        items: filterAndSortQueue(scopedAccess, tickets, queue),
      });
    } catch (error) {
      setState({
        isLoading: false,
        items: [],
        error: error instanceof Error ? error.message : "Không thể tải danh sách yêu cầu hỗ trợ.",
      });
    }
  }, [accessScopeKey, dataSource, queue]);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  const canPerformAction = React.useCallback(
    (ticket: ITicket, action: SupportAction): boolean =>
      canAccessSupportRegion(access, ticket.region) && canPerformSupportAction(access, action),
    [access],
  );

  return {
    ...state,
    queue,
    setQueue,
    reload,
    canPerformAction,
  };
};

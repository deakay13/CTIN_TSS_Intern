import * as React from "react";

import type { ITicket } from "../models/ITicket";
import type { ITicketEvent } from "../models/ITicketEvent";

export interface ITicketDetailDataSource {
  loadTicket(ticketId: number): Promise<ITicket | undefined>;
  loadEvents(ticketId: number): Promise<readonly ITicketEvent[]>;
}

export interface IUseTicketDetailVMOptions {
  ticketId: number;
  dataSource: ITicketDetailDataSource;
}

interface ITicketDetailState {
  isLoading: boolean;
  isRunningCommand: boolean;
  error?: string;
  ticket?: ITicket;
  events: readonly ITicketEvent[];
}

const INITIAL_STATE: ITicketDetailState = {
  isLoading: true,
  isRunningCommand: false,
  events: [],
};

export const useTicketDetailVM = ({
  ticketId,
  dataSource,
}: IUseTicketDetailVMOptions) => {
  const [state, setState] = React.useState<ITicketDetailState>(INITIAL_STATE);

  const reload = React.useCallback(async (): Promise<void> => {
    setState((current) => ({ ...current, isLoading: true, error: undefined }));
    try {
      const [ticket, events] = await Promise.all([
        dataSource.loadTicket(ticketId),
        dataSource.loadEvents(ticketId),
      ]);
      setState((current) => ({
        ...current,
        isLoading: false,
        ticket,
        events,
      }));
    } catch (error) {
      setState((current) => ({
        ...current,
        isLoading: false,
        error: error instanceof Error ? error.message : "Không thể tải yêu cầu hỗ trợ.",
      }));
    }
  }, [dataSource, ticketId]);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  const runCommand = React.useCallback(
    async (command: () => Promise<void>): Promise<void> => {
      setState((current) => ({ ...current, isRunningCommand: true, error: undefined }));
      try {
        await command();
        await reload();
      } catch (error) {
        setState((current) => ({
          ...current,
          error: error instanceof Error ? error.message : "Không thể thực hiện thao tác.",
        }));
      } finally {
        setState((current) => ({ ...current, isRunningCommand: false }));
      }
    },
    [reload],
  );

  return {
    ...state,
    reload,
    runCommand,
  };
};

import * as React from "react";
import { toTicketUserMessage } from "./ticketUserMessage";

import type { ITicket } from "../models/ITicket";
import type { ITicketEvent } from "../models/ITicketEvent";

export interface ITicketDetailDataSource {
  loadTicket(ticketId: number): Promise<ITicket | undefined>;
  loadEvents(ticketId: number): Promise<readonly ITicketEvent[]>;
  loadWorkflowCapabilities?(ticketId: number): Promise<Readonly<Record<string, boolean>> | undefined>;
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
  capabilities?: Readonly<Record<string, boolean>>;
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
      const [ticket, events, capabilities] = await Promise.all([
        dataSource.loadTicket(ticketId),
        dataSource.loadEvents(ticketId),
        dataSource.loadWorkflowCapabilities ? dataSource.loadWorkflowCapabilities(ticketId) : Promise.resolve(undefined),
      ]);
      setState((current) => ({
        ...current,
        isLoading: false,
        ticket,
        events,
        capabilities,
      }));
    } catch (error) {
      setState((current) => ({
        ...current,
        isLoading: false,
        error: toTicketUserMessage(error, "Không thể tải yêu cầu hỗ trợ."),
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
        const commandError = toTicketUserMessage(error, "Không thể thực hiện thao tác.");
        await reload();
        setState((current) => ({
          ...current,
          error: commandError,
        }));
        // Action forms must not report success when the domain command failed.
        throw new Error(commandError);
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

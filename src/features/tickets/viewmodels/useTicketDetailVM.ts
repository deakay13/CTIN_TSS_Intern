import * as React from "react";
import { toTicketUserMessage } from "./ticketUserMessage";

import type { ITicket } from "../models/ITicket";
import type { ITicketEvent } from "../models/ITicketEvent";
import type { ITicketStoredFormResponse } from "../contracts/ITicketDependencyGateways";
import type { ITicketCommandResult, ITicketReadModel, ITicketScopeCorrectionInput, TicketSlaReconcileMode } from "../contracts/ITicketContracts";

export interface ITicketDetailDataSource {
  loadTicket(ticketId: number): Promise<ITicket | undefined>;
  loadEvents(ticketId: number): Promise<readonly ITicketEvent[]>;
  loadWorkflowCapabilities?(ticketId: number): Promise<Readonly<Record<string, boolean>> | undefined>;
  loadFormResponse?(ticketId: number, responseId: number): Promise<ITicketStoredFormResponse | undefined>;
  reconcilePendingSla?(ticketId: number, mode: TicketSlaReconcileMode): Promise<ITicketCommandResult<ITicketReadModel>>;
  correctScope?(ticketId: number, input: ITicketScopeCorrectionInput, expectedVersion?: string): Promise<ITicketCommandResult<ITicketReadModel>>;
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
  formResponse?: ITicketStoredFormResponse;
  formResponseError?: string;
  slaSyncError?: string;
  slaSyncRetryable?: boolean;
}

interface ITicketDetailReloadOptions {
  /** Skip automatic SafeOnly reconciliation after an explicit retry result. */
  readonly reconcileSla?: boolean;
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

  const reload = React.useCallback(async (reloadOptions: ITicketDetailReloadOptions = {}): Promise<void> => {
    setState((current) => ({ ...current, isLoading: true, error: undefined }));
    try {
      let slaSyncError: string | undefined;
      let slaSyncRetryable = false;
      if (reloadOptions.reconcileSla !== false && dataSource.reconcilePendingSla) {
        const result = await dataSource.reconcilePendingSla(ticketId, "SafeOnly");
        if (!result.ok) {
          slaSyncError = result.message || "SLA đang chờ đồng bộ thủ công.";
          slaSyncRetryable = result.code === "RetryRequired";
        }
      }
      const [ticket, events, capabilities] = await Promise.all([
        dataSource.loadTicket(ticketId),
        dataSource.loadEvents(ticketId),
        dataSource.loadWorkflowCapabilities ? dataSource.loadWorkflowCapabilities(ticketId) : Promise.resolve(undefined),
      ]);
      let formResponse: ITicketStoredFormResponse | undefined;
      let formResponseError: string | undefined;
      if (ticket?.closureFormResponseId && dataSource.loadFormResponse) {
        try {
          formResponse = await dataSource.loadFormResponse(ticket.id, ticket.closureFormResponseId);
        } catch (error) {
          formResponseError = toTicketUserMessage(error, "Không thể tải lịch sử biểu mẫu đã lưu.");
        }
      }
      setState((current) => ({
        ...current,
        isLoading: false,
        ticket,
        events,
        capabilities,
        formResponse,
        formResponseError,
        slaSyncError,
        slaSyncRetryable,
      }));
    } catch (error) {
      setState((current) => ({
        ...current,
        isLoading: false,
        error: toTicketUserMessage(error, "Không thể tải yêu cầu hỗ trợ."),
      }));
    }
  }, [dataSource, ticketId]);

  const reconcilePendingSla = React.useCallback(async (): Promise<void> => {
    if (!dataSource.reconcilePendingSla) return;
    setState((current) => ({ ...current, isRunningCommand: true, slaSyncError: undefined }));
    try {
      const result = await dataSource.reconcilePendingSla(ticketId, "UserConfirmed");
      if (!result.ok) {
        const slaSyncError = result.message || "Không thể đồng bộ SLA.";
        await reload({ reconcileSla: false });
        setState((current) => ({
          ...current,
          slaSyncError,
          slaSyncRetryable: result.code === "RetryRequired",
        }));
        return;
      }
      await reload({ reconcileSla: false });
    } catch (error) {
      const slaSyncError = toTicketUserMessage(error, "Không thể đồng bộ SLA.");
      await reload({ reconcileSla: false });
      setState((current) => ({ ...current, slaSyncError, slaSyncRetryable: true }));
    } finally {
      setState((current) => ({ ...current, isRunningCommand: false }));
    }
  }, [dataSource, reload, ticketId]);

  React.useEffect(() => {
    void reload();
  }, [reload]);

  const runCommand = React.useCallback(
    async <T,>(command: () => Promise<T>): Promise<T> => {
      setState((current) => ({ ...current, isRunningCommand: true, error: undefined }));
      try {
        const result = await command();
        await reload();
        return result;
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
    reconcilePendingSla,
    runCommand,
  };
};

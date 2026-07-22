import * as React from "react";

import type { ISupportAccess } from "@features/supportAccess";

import type { IOperationsMetrics } from "../models/IOperationsDashboard";
import type { IOperationsDashboardDataSource } from "../models/IOperationsDashboardDataSource";
import OperationsMetricsService from "../services/OperationsMetricsService";

export interface IUseOperationsDashboardVMOptions {
  access: ISupportAccess;
  dataSource: IOperationsDashboardDataSource;
  metricsService?: OperationsMetricsService;
}

interface IOperationsDashboardState {
  isLoading: boolean;
  metrics?: IOperationsMetrics;
  error?: string;
}

const INITIAL_STATE: IOperationsDashboardState = { isLoading: true };

export const useOperationsDashboardVM = ({
  access,
  dataSource,
  metricsService,
}: IUseOperationsDashboardVMOptions) => {
  const [state, setState] = React.useState<IOperationsDashboardState>(INITIAL_STATE);
  const serviceRef = React.useRef(metricsService || new OperationsMetricsService());

  const reload = React.useCallback(async (): Promise<void> => {
    setState((current) => ({ ...current, isLoading: true, error: undefined }));
    try {
      const tickets = await dataSource.loadTicketSummaries(access);
      setState({ isLoading: false, metrics: serviceRef.current.build(tickets, access) });
    } catch (error) {
      setState({
        isLoading: false,
        error: error instanceof Error ? error.message : "Không thể tải số liệu vận hành.",
      });
    }
  }, [access, dataSource]);

  React.useEffect(() => { void reload(); }, [reload]);

  return { ...state, reload };
};

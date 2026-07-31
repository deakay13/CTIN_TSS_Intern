import * as React from "react";

import type { IReportMetrics } from "../domain/models/ReportMetrics";
import type { IReportQuery } from "../domain/models/ReportQuery";
import type { ReportDashboardLoadResult } from "../services/ReportDashboardService";
import type ReportDashboardService from "../services/ReportDashboardService";
import type {
  IReportRebuildRequest,
  ReportRebuildProgressStage,
} from "../services/ReportRebuildService";
import type ReportRebuildService from "../services/ReportRebuildService";
import type ReportQueryService from "../services/ReportQueryService";

export interface IReportDashboardServices {
  readonly dashboard: Pick<ReportDashboardService, "load">;
  readonly rebuild: Pick<ReportRebuildService, "rebuild">;
  readonly query: Pick<ReportQueryService, "createDefaultQuery">;
}

export interface IUseReportDashboardVMOptions {
  readonly services: IReportDashboardServices;
  readonly buildOwnerEmail: string;
  readonly now?: () => Date;
}

export interface IReportDashboardVM {
  readonly query: IReportQuery;
  readonly metrics?: IReportMetrics;
  readonly state: "loading" | "empty" | "ready" | "calculating" | "stale" | "error";
  readonly generatedAt?: string;
  readonly progressLabel?: string;
  readonly error?: string;
  readonly canRebuild: boolean;
  readonly canCancel: boolean;
  reload(): Promise<void>;
  rebuild(): Promise<void>;
  cancel(): void;
}

interface IReportDashboardState {
  readonly metrics?: IReportMetrics;
  readonly state: IReportDashboardVM["state"];
  readonly generatedAt?: string;
  readonly progressLabel?: string;
  readonly error?: string;
  readonly canCancel: boolean;
}

const PROGRESS_LABELS: Record<ReportRebuildProgressStage, string> = {
  "validate-query": "Đang kiểm tra kỳ báo cáo...",
  "acquire-lease": "Đang chuẩn bị lượt tính...",
  "load-tickets": "Đang tải phiếu hỗ trợ...",
  "load-sla": "Đang tải dữ liệu SLA...",
  "load-activities": "Đang tải lịch sử xử lý...",
  "reconstruct-state": "Đang khôi phục trạng thái tại thời điểm chốt...",
  "calculate-metrics": "Đang tính các chỉ số...",
  "validate-result": "Đang kiểm tra kết quả...",
  "save-summary": "Đang lưu báo cáo...",
};

const INITIAL_STATE: IReportDashboardState = { state: "loading", canCancel: false };

export const useReportDashboardVM = ({
  services,
  buildOwnerEmail,
  now = () => new Date(),
}: IUseReportDashboardVMOptions): IReportDashboardVM => {
  const servicesRef = React.useRef(services);
  const ownerRef = React.useRef(buildOwnerEmail);
  const queryRef = React.useRef<IReportQuery>();
  if (!queryRef.current) queryRef.current = servicesRef.current.query.createDefaultQuery(now());
  const query = queryRef.current;

  const [state, setReactState] = React.useState<IReportDashboardState>(INITIAL_STATE);
  const stateRef = React.useRef<IReportDashboardState>(INITIAL_STATE);
  const controllerRef = React.useRef<AbortController>();
  const mountedRef = React.useRef(true);

  const setState = React.useCallback((next: IReportDashboardState): void => {
    stateRef.current = next;
    if (mountedRef.current) setReactState(next);
  }, []);

  const applyResult = React.useCallback((result: ReportDashboardLoadResult): void => {
    const generatedAt = result.record?.envelope.result?.generatedAt;
    switch (result.state) {
      case "ready":
        setState({ state: "ready", metrics: result.metrics, generatedAt, canCancel: false });
        return;
      case "calculating":
        setState({
          state: "calculating",
          metrics: result.metrics,
          generatedAt,
          progressLabel: "Báo cáo đang được tính bởi một người dùng khác.",
          canCancel: false,
        });
        return;
      case "failed-stale":
        setState({
          state: "stale",
          metrics: result.metrics,
          generatedAt,
          error: result.error || "Lần tính gần nhất không thành công.",
          canCancel: false,
        });
        return;
      case "empty":
        setState({
          state: result.error ? "error" : "empty",
          error: result.error,
          canCancel: false,
        });
        return;
      case "invalid":
        setState({ state: "error", error: result.error, canCancel: false });
        return;
    }
  }, [setState]);

  const createController = React.useCallback((): AbortController => {
    const controller = new AbortController();
    controllerRef.current = controller;
    return controller;
  }, []);

  const clearController = React.useCallback((controller: AbortController): void => {
    if (controllerRef.current === controller) controllerRef.current = undefined;
  }, []);

  const restoreAfterCancel = React.useCallback((previous: IReportDashboardState): void => {
    if (previous.metrics) {
      setState({
        state: previous.state === "stale" ? "stale" : "ready",
        metrics: previous.metrics,
        generatedAt: previous.generatedAt,
        error: previous.state === "stale" ? previous.error : undefined,
        canCancel: false,
      });
      return;
    }
    setState({ state: "empty", canCancel: false });
  }, [setState]);

  const reload = React.useCallback(async (): Promise<void> => {
    const previous = stateRef.current;
    const controller = createController();
    setState({
      state: "loading",
      metrics: previous.metrics,
      generatedAt: previous.generatedAt,
      canCancel: false,
    });
    try {
      applyResult(await servicesRef.current.dashboard.load(query, controller.signal));
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        restoreAfterCancel(previous);
      } else if (previous.metrics) {
        setState({
          state: "stale",
          metrics: previous.metrics,
          generatedAt: previous.generatedAt,
          error: error instanceof Error ? error.message : "Không thể tải báo cáo.",
          canCancel: false,
        });
      } else {
        setState({
          state: "error",
          error: error instanceof Error ? error.message : "Không thể tải báo cáo.",
          canCancel: false,
        });
      }
    } finally {
      clearController(controller);
    }
  }, [applyResult, clearController, createController, query, restoreAfterCancel, setState]);

  const rebuild = React.useCallback(async (): Promise<void> => {
    if (stateRef.current.state === "calculating" || stateRef.current.state === "loading") return;
    const previous = stateRef.current;
    const controller = createController();
    setState({
      state: "calculating",
      metrics: previous.metrics,
      generatedAt: previous.generatedAt,
      progressLabel: "Đang chuẩn bị tính báo cáo...",
      canCancel: true,
    });
    const request: IReportRebuildRequest = {
      query,
      buildOwnerEmail: ownerRef.current,
      signal: controller.signal,
      onProgress: (stage) => {
        if (!controller.signal.aborted) {
          setState({
            state: "calculating",
            metrics: previous.metrics,
            generatedAt: previous.generatedAt,
            progressLabel: PROGRESS_LABELS[stage],
            canCancel: true,
          });
        }
      },
    };
    try {
      const result = await servicesRef.current.rebuild.rebuild(request);
      if ("error" in result && result.error === "AbortError") {
        restoreAfterCancel(previous);
      } else {
        applyResult(result);
      }
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        restoreAfterCancel(previous);
      } else if (previous.metrics) {
        setState({
          state: "stale",
          metrics: previous.metrics,
          generatedAt: previous.generatedAt,
          error: error instanceof Error ? error.message : "Không thể tính lại báo cáo.",
          canCancel: false,
        });
      } else {
        setState({
          state: "error",
          error: error instanceof Error ? error.message : "Không thể tính lại báo cáo.",
          canCancel: false,
        });
      }
    } finally {
      clearController(controller);
    }
  }, [applyResult, clearController, createController, query, restoreAfterCancel, setState]);

  const cancel = React.useCallback((): void => {
    controllerRef.current?.abort();
  }, []);

  React.useEffect(() => {
    mountedRef.current = true;
    void reload();
    return () => {
      mountedRef.current = false;
      controllerRef.current?.abort();
    };
  }, [reload]);

  return {
    query,
    ...state,
    canRebuild: state.state !== "loading" && state.state !== "calculating",
    canCancel: state.canCancel,
    reload,
    rebuild,
    cancel,
  };
};

export default useReportDashboardVM;

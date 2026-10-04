import * as React from "react";

import type { IReportWorkloadRow, ReportDrilldownPopulation } from "../domain/models/ReportDetailModels";
import type { IReportFilterOptionSnapshot } from "../domain/models/ReportFilterOptions";
import type { IReportQuery } from "../domain/models/ReportQuery";
import type ReportWorkloadService from "../services/ReportWorkloadService";
import ReportQueryService from "../services/ReportQueryService";
import type { IReportDataQuality } from "../domain/models/ReportDataQuality";

export type IReportWorkloadState =
  | { readonly kind: "idle" | "loading" }
  | { readonly kind: "empty" }
  | { readonly kind: "ready"; readonly rows: readonly IReportWorkloadRow[]; readonly dataQuality: IReportDataQuality }
  | { readonly kind: "error"; readonly message: string };

export interface IUseReportWorkloadVMOptions {
  readonly service: Pick<ReportWorkloadService, "load">;
  readonly enabled?: boolean;
  readonly query: IReportQuery;
  readonly options: IReportFilterOptionSnapshot;
  onOpenEngineer(query: IReportQuery, population: ReportDrilldownPopulation): void;
}

export interface IReportWorkloadVM {
  readonly state: IReportWorkloadState;
  load(): Promise<void>;
  retry(): Promise<void>;
  openEngineer(row: IReportWorkloadRow): void;
}

const isAbort = (error: unknown): boolean => error instanceof Error && error.name === "AbortError";

export const useReportWorkloadVM = ({
  service,
  query,
  options,
  onOpenEngineer,
  enabled = true,
}: IUseReportWorkloadVMOptions): IReportWorkloadVM => {
  const [state, setState] = React.useState<IReportWorkloadState>({ kind: "idle" });
  const controllerRef = React.useRef<AbortController>();
  const generationRef = React.useRef(0);
  const mountedRef = React.useRef(true);
  const contextRef = React.useRef({ service, query, options, onOpenEngineer });
  const queryKey = JSON.stringify(new ReportQueryService().normalize(query));

  const load = React.useCallback(async (): Promise<void> => {
    const context = contextRef.current;
    const generation = ++generationRef.current;
    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    if (mountedRef.current) setState({ kind: "loading" });
    try {
      const result = await context.service.load(context.query, context.options, controller.signal);
      if (generation !== generationRef.current || controller.signal.aborted || !mountedRef.current) return;
      setState(result.rows.length === 0
        ? { kind: "empty" }
        : { kind: "ready", rows: result.rows, dataQuality: result.dataQuality });
    } catch (error) {
      if (generation === generationRef.current && !controller.signal.aborted && !isAbort(error) && mountedRef.current) {
        setState({ kind: "error", message: "REPORT_WORKLOAD_QUERY_FAILED" });
      }
    } finally {
      if (controllerRef.current === controller) controllerRef.current = undefined;
    }
  }, []);

  React.useLayoutEffect(() => {
    contextRef.current = { service, query, options, onOpenEngineer };
    if (enabled) void load();
    else setState({ kind: "idle" });
    return () => {
      generationRef.current += 1;
      controllerRef.current?.abort();
      controllerRef.current = undefined;
    };
  }, [load, service, queryKey, options, onOpenEngineer, enabled]);

  React.useEffect(() => () => {
    mountedRef.current = false;
    generationRef.current += 1;
  }, []);

  const openEngineer = React.useCallback((row: IReportWorkloadRow): void => {
    if (row.groupKind !== "Engineer") return;
    contextRef.current.onOpenEngineer(contextRef.current.query, {
      kind: "WorkloadEngineer",
      assigneeEmail: row.groupKey,
      assigneeName: row.groupLabel,
    });
  }, []);

  return { state, load, retry: load, openEngineer };
};

export default useReportWorkloadVM;

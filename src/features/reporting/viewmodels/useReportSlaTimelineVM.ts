import * as React from "react";

import type { IReportSlaTimelineMetrics } from "../domain/models/ReportDetailModels";
import type { IReportFilterOptionSnapshot } from "../domain/models/ReportFilterOptions";
import type { IReportQuery } from "../domain/models/ReportQuery";
import type ReportSlaTimelineService from "../services/ReportSlaTimelineService";
import ReportQueryService from "../services/ReportQueryService";
import type { IReportDataQuality } from "../domain/models/ReportDataQuality";

export type IReportSlaTimelineState =
  | { readonly kind: "idle" | "loading" | "empty" }
  | { readonly kind: "ready"; readonly rows: readonly IReportSlaTimelineMetrics[]; readonly dataQuality: IReportDataQuality }
  | { readonly kind: "error"; readonly message: string };

const isAbort = (error: unknown): boolean => error instanceof Error && error.name === "AbortError";

export const useReportSlaTimelineVM = ({
  service,
  query,
  options,
}: {
  readonly service: Pick<ReportSlaTimelineService, "load">;
  readonly query: IReportQuery;
  readonly options: IReportFilterOptionSnapshot;
}) => {
  const [state, setState] = React.useState<IReportSlaTimelineState>({ kind: "idle" });
  const generation = React.useRef(0);
  const controller = React.useRef<AbortController>();
  const queryKey = JSON.stringify(new ReportQueryService().normalize(query));

  const load = React.useCallback(async (): Promise<void> => {
    const current = ++generation.current;
    controller.current?.abort();
    const next = new AbortController();
    controller.current = next;
    setState({ kind: "loading" });
    try {
      const result = await service.load(query, options, next.signal);
      if (current === generation.current && !next.signal.aborted) {
        setState(result.rows.length
          ? { kind: "ready", rows: result.rows, dataQuality: result.dataQuality }
          : { kind: "empty" });
      }
    } catch (error) {
      if (current === generation.current && !next.signal.aborted && !isAbort(error)) {
        console.error("[TSS_REPORT_SLA_TIMELINE_VM_ERROR]", JSON.stringify({
          message: error instanceof Error ? error.message : String(error), query, options,
        }, null, 2), error);
        setState({ kind: "error", message: "REPORT_SLA_TIMELINE_QUERY_FAILED" });
      }
    }
  }, [service, query, options]);

  React.useLayoutEffect(() => {
    generation.current += 1;
    controller.current?.abort();
    controller.current = undefined;
    setState({ kind: "idle" });
    return () => {
      generation.current += 1;
      controller.current?.abort();
      controller.current = undefined;
    };
  }, [queryKey]);

  return { state, load, retry: load };
};

export default useReportSlaTimelineVM;

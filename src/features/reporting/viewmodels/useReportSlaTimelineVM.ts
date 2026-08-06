import * as React from "react";
import type { IReportSlaTimelineMetrics } from "../domain/models/ReportDetailModels";
import type { IReportFilterOptionSnapshot } from "../domain/models/ReportFilterOptions";
import type { IReportQuery } from "../domain/models/ReportQuery";
import type ReportSlaTimelineService from "../services/ReportSlaTimelineService";

export type IReportSlaTimelineState = { readonly kind: "idle" | "loading" | "empty" } | { readonly kind: "ready"; readonly rows: readonly IReportSlaTimelineMetrics[] } | { readonly kind: "error"; readonly message: string };
export const useReportSlaTimelineVM = ({ service, query, options }: { readonly service: Pick<ReportSlaTimelineService, "load">; readonly query: IReportQuery; readonly options: IReportFilterOptionSnapshot }) => {
  const [state, setState] = React.useState<IReportSlaTimelineState>({ kind: "idle" }); const generation = React.useRef(0); const controller = React.useRef<AbortController>();
  const load = React.useCallback(async () => { const current = ++generation.current; controller.current?.abort(); const next = new AbortController(); controller.current = next; setState({ kind: "loading" }); try { const rows = await service.load(query, options, next.signal); if (current === generation.current && !next.signal.aborted) setState(rows.length ? { kind: "ready", rows } : { kind: "empty" }); } catch (error) { if (current === generation.current && !next.signal.aborted && !(error instanceof Error && error.name === "AbortError")) { console.error("[TSS_REPORT_SLA_TIMELINE_VM_ERROR]", JSON.stringify({ message: error instanceof Error ? error.message : String(error), query, options }, null, 2), error); setState({ kind: "error", message: "REPORT_SLA_TIMELINE_QUERY_FAILED" }); } } }, [service, query, options]);
  React.useLayoutEffect(() => { void load(); return () => { generation.current += 1; controller.current?.abort(); }; }, [load]); return { state, load, retry: load };
};
export default useReportSlaTimelineVM;

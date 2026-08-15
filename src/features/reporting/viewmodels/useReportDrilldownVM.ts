import * as React from "react";

import type {
  IReportDrilldownRow,
  IReportCountedPage,
  IReportSlaRiskRow,
  ReportDrilldownPopulation,
} from "../domain/models/ReportDetailModels";
import type { IReportFilterOptionSnapshot } from "../domain/models/ReportFilterOptions";
import type { IReportQuery } from "../domain/models/ReportQuery";
import type { IReportExportDataset } from "../domain/models/ReportExport";
import type ReportDrilldownService from "../services/ReportDrilldownService";
import ReportQueryService from "../services/ReportQueryService";
import ReportExcelStyleBuilder from "../services/ReportExcelStyleBuilder";
import type * as ExcelJSModule from "exceljs";
import type { IReportDataQuality } from "../domain/models/ReportDataQuality";

const ExcelJS = require("exceljs/dist/exceljs.min.js") as typeof ExcelJSModule;

export type IReportDrilldownState =
  | { readonly kind: "closed" }
  | { readonly kind: "loading"; readonly population: ReportDrilldownPopulation }
  | { readonly kind: "ready"; readonly population: ReportDrilldownPopulation; readonly page: IReportCountedPage<IReportDrilldownRow> }
  | { readonly kind: "empty" | "error"; readonly population: ReportDrilldownPopulation; readonly message?: string };

export type IReportSlaRiskState =
  | { readonly kind: "loading" }
  | { readonly kind: "ready"; readonly rows: readonly IReportSlaRiskRow[]; readonly dataQuality: IReportDataQuality }
  | { readonly kind: "empty" | "error"; readonly message?: string };

export interface IReportDrilldownServices {
  readonly drilldown: Pick<ReportDrilldownService, "loadPage" | "loadSlaRisk">;
}

export interface IUseReportDrilldownVMOptions {
  readonly services: IReportDrilldownServices;
  readonly query: IReportQuery;
  readonly options: IReportFilterOptionSnapshot;
  readonly asOfUtc?: string;
  readonly pageSize?: number;
  readonly loadSlaRisk?: boolean;
}

export interface IReportDrilldownVM {
  readonly state: IReportDrilldownState;
  readonly slaRiskState: IReportSlaRiskState;
  readonly canPrevious: boolean;
  readonly currentPage: number;
  readonly pageSize: number;
  open(population: ReportDrilldownPopulation): Promise<void>;
  next(): Promise<void>;
  previous(): Promise<void>;
  setPageSize(pageSize: number): Promise<void>;
  retry(): Promise<void>;
  retrySlaRisk(): Promise<void>;
  exportSlaRisk(): Promise<void>;
  close(): void;
}

interface IActiveDrilldown {
  readonly population: ReportDrilldownPopulation;
  readonly token?: string;
}

interface IReportDrilldownContext {
  readonly services: IReportDrilldownServices;
  readonly query: IReportQuery;
  readonly options: IReportFilterOptionSnapshot;
  readonly asOfUtc: string;
  readonly pageSize: number;
}

const isAbort = (error: unknown): boolean => error instanceof Error && error.name === "AbortError";
const safeMessage = (error: unknown): string => error instanceof Error &&
  error.message === "REPORT_DETAIL_QUERY_FAILED"
  ? error.message
  : "REPORT_DETAIL_QUERY_FAILED";

export const useReportDrilldownVM = ({
  services,
  query,
  options,
  asOfUtc = query.dateRange.toExclusive,
  pageSize = 10,
  loadSlaRisk: shouldLoadSlaRisk = true,
}: IUseReportDrilldownVMOptions): IReportDrilldownVM => {
  const contextRef = React.useRef<IReportDrilldownContext>({
    services, query, options, asOfUtc, pageSize,
  });
  const contextRevisionRef = React.useRef(0);

  const [state, setState] = React.useState<IReportDrilldownState>({ kind: "closed" });
  const [slaRiskState, setSlaRiskState] = React.useState<IReportSlaRiskState>({ kind: "loading" });
  const stateRef = React.useRef(state);
  const activeRef = React.useRef<IActiveDrilldown>();
  const tokenStackRef = React.useRef<(string | undefined)[]>([]);
  const controllerRef = React.useRef<AbortController>();
  const generationRef = React.useRef(0);
  const slaControllerRef = React.useRef<AbortController>();
  const slaGenerationRef = React.useRef(0);
  const mountedRef = React.useRef(true);

  const publishState = React.useCallback((next: IReportDrilldownState): void => {
    stateRef.current = next;
    if (mountedRef.current) setState(next);
  }, []);

  const load = React.useCallback(async (
    population: ReportDrilldownPopulation,
    token: string | undefined,
  ): Promise<void> => {
    const context = contextRef.current;
    const contextRevision = contextRevisionRef.current;
    const generation = ++generationRef.current;
    const startTime = typeof performance !== "undefined" ? performance.now() : Date.now();

    // eslint-disable-next-line no-console
    console.info("[TSS_USE_REPORT_DRILLDOWN_VM_LOAD_START]", JSON.stringify({
      timestamp: new Date().toISOString(),
      population,
      token,
      pageSize: context.pageSize,
      queryDateRange: context.query.dateRange,
    }, null, 2));

    controllerRef.current?.abort();
    const controller = new AbortController();
    controllerRef.current = controller;
    activeRef.current = { population, token };
    publishState({ kind: "loading", population });
    try {
      const page = await context.services.drilldown.loadPage({
        query: context.query,
        options: context.options,
        population,
        page: token === undefined ? { pageSize: context.pageSize } : {
          pageSize: context.pageSize,
          nextLink: token,
        },
        signal: controller.signal,
      });
      if (generation !== generationRef.current || contextRevision !== contextRevisionRef.current || controller.signal.aborted) return;
      const durationMs = Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - startTime);

      // eslint-disable-next-line no-console
      console.info("[TSS_USE_REPORT_DRILLDOWN_VM_LOAD_SUCCESS]", JSON.stringify({
        timestamp: new Date().toISOString(),
        durationMs,
        population,
        returnedRowsCount: page.rows.length,
        totalItems: page.totalItems,
        hasNextLink: Boolean(page.nextLink),
        dataQualityStatus: page.dataQuality?.status,
        firstTicketSample: page.rows[0] ? {
          ticketId: page.rows[0].ticketId,
          ticketCode: page.rows[0].ticketCode,
          customerCode: page.rows[0].customerCode,
          projectCode: page.rows[0].projectCode,
          status: page.rows[0].status,
          slaStatus: page.rows[0].slaStatus,
        } : null,
      }, null, 2));

      publishState(page.rows.length === 0
        ? { kind: "empty", population }
        : { kind: "ready", population, page });
    } catch (error) {
      if (generation !== generationRef.current || controller.signal.aborted || isAbort(error)) return;
      const durationMs = Math.round((typeof performance !== "undefined" ? performance.now() : Date.now()) - startTime);

      // eslint-disable-next-line no-console
      console.error("[TSS_USE_REPORT_DRILLDOWN_VM_LOAD_ERROR]", JSON.stringify({
        timestamp: new Date().toISOString(),
        durationMs,
        population,
        error: error instanceof Error ? {
          name: error.name,
          message: error.message,
          stack: error.stack,
        } : String(error),
      }, null, 2));

      publishState({ kind: "error", population, message: safeMessage(error) });
    } finally {
      if (controllerRef.current === controller) controllerRef.current = undefined;
    }
  }, [publishState]);

  const loadSlaRisk = React.useCallback(async (): Promise<void> => {
    const context = contextRef.current;
    const contextRevision = contextRevisionRef.current;
    const generation = ++slaGenerationRef.current;
    slaControllerRef.current?.abort();
    const controller = new AbortController();
    slaControllerRef.current = controller;
    if (mountedRef.current) setSlaRiskState({ kind: "loading" });
    try {
      const result = await context.services.drilldown.loadSlaRisk(
        context.query,
        context.options,
        context.asOfUtc,
        controller.signal,
      );
      if (generation !== slaGenerationRef.current || contextRevision !== contextRevisionRef.current || controller.signal.aborted || !mountedRef.current) return;
      setSlaRiskState(result.rows.length === 0
        ? { kind: "empty" }
        : { kind: "ready", rows: result.rows, dataQuality: result.dataQuality });
    } catch (error) {
      if (generation === slaGenerationRef.current && !controller.signal.aborted && !isAbort(error) && mountedRef.current) {
        console.error("[useReportDrilldownVM:SlaRiskError]", JSON.stringify({
          tag: "useReportDrilldownVM:SlaRiskError",
          timestamp: new Date().toISOString(),
          error: error instanceof Error ? {
            name: error.name,
            message: error.message,
            stack: error.stack,
          } : String(error),
          asOfUtc: context.asOfUtc,
          query: context.query,
        }, null, 2));
        setSlaRiskState({ kind: "error", message: safeMessage(error) });
      }
    } finally {
      if (slaControllerRef.current === controller) slaControllerRef.current = undefined;
    }
  }, []);

  const open = React.useCallback(async (population: ReportDrilldownPopulation): Promise<void> => {
    tokenStackRef.current = [];
    await load(population, undefined);
  }, [load]);

  const next = React.useCallback(async (): Promise<void> => {
    const current = stateRef.current;
    const active = activeRef.current;
    if (current.kind !== "ready" || !current.page.nextLink || !active) return;
    tokenStackRef.current.push(active.token);
    await load(active.population, current.page.nextLink);
  }, [load]);

  const previous = React.useCallback(async (): Promise<void> => {
    const active = activeRef.current;
    if (!active || tokenStackRef.current.length === 0) return;
    const token = tokenStackRef.current.pop();
    await load(active.population, token);
  }, [load]);

  const setPageSize = React.useCallback(async (nextPageSize: number): Promise<void> => {
    if (!Number.isInteger(nextPageSize) || nextPageSize < 1 || nextPageSize > 200 || nextPageSize === contextRef.current.pageSize) return;
    const active = activeRef.current;
    contextRef.current = { ...contextRef.current, pageSize: nextPageSize };
    tokenStackRef.current = [];
    if (active) await load(active.population, undefined);
  }, [load]);

  const retry = React.useCallback(async (): Promise<void> => {
    const active = activeRef.current;
    if (!active) return;
    if (active.token !== undefined) {
      tokenStackRef.current = [];
      await load(active.population, undefined);
      return;
    }
    await load(active.population, active.token);
  }, [load]);

  const exportSlaRisk = React.useCallback(async (): Promise<void> => {
    const currentSlaState = slaRiskState;
    if (currentSlaState.kind !== "ready" || currentSlaState.rows.length === 0) return;
    try {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet("Nguy cơ vi phạm SLA");

      const dataset: IReportExportDataset = {
        columns: [
          { key: "ticketCode", label: "Mã phiếu" },
          { key: "slaStatus", label: "Trạng thái SLA" },
          { key: "severityCode", label: "Mức độ" },
          { key: "projectCode", label: "Dự án" },
          { key: "assigneeEmail", label: "Người xử lý" },
          { key: "remainingMinutes", label: "Thời gian còn lại (phút)" },
          { key: "resolutionDueAt", label: "Hạn xử lý" },
          { key: "ticketType", label: "Loại phiếu" },
        ],
        rows: currentSlaState.rows.map((row) => ({
          ticketCode: row.ticketCode,
          slaStatus: row.slaStatus === "Breached" ? "Vi phạm SLA" : "Có nguy cơ",
          severityCode: row.severityCode === "Critical" ? "Nghiêm trọng" : row.severityCode,
          projectCode: row.projectCode,
          assigneeEmail: row.assigneeEmail || "Chưa phân công",
          remainingMinutes: row.remainingMinutes ?? 0,
          resolutionDueAt: row.resolutionDueAt
            ? new Intl.DateTimeFormat("vi-VN", {
                day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit",
                timeZone: "Asia/Ho_Chi_Minh",
              }).format(new Date(row.resolutionDueAt))
            : "",
          ticketType: row.ticketType || "Chưa phân loại",
        })),
        dataQuality: currentSlaState.dataQuality,
      };

      const styleBuilder = new ReportExcelStyleBuilder();
      styleBuilder.applyStyles(worksheet, dataset, "BÁO CÁO DANH SÁCH PHIẾU CÓ NGUY CƠ VI PHẠM SLA", {
        showMetadata: true,
        enableZebraStriping: true,
        enableAutoSum: false,
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `rep-sla-risk-${new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Lỗi xuất Excel SLA Risk", error);
    }
  }, [slaRiskState]);

  const close = React.useCallback((): void => {
    generationRef.current += 1;
    controllerRef.current?.abort();
    controllerRef.current = undefined;
    activeRef.current = undefined;
    tokenStackRef.current = [];
    publishState({ kind: "closed" });
  }, [publishState]);

  const queryKey = JSON.stringify(new ReportQueryService().normalize(query));

  React.useLayoutEffect(() => {
    contextRef.current = { services, query, options, asOfUtc, pageSize };
    contextRevisionRef.current += 1;
    close();
    if (shouldLoadSlaRisk) void loadSlaRisk();
  }, [close, loadSlaRisk, shouldLoadSlaRisk, services, queryKey, options, asOfUtc, pageSize]);

  React.useEffect(() => () => {
    mountedRef.current = false;
    generationRef.current += 1;
    slaGenerationRef.current += 1;
    controllerRef.current?.abort();
    slaControllerRef.current?.abort();
  }, []);

  return {
    state,
    slaRiskState,
    canPrevious: tokenStackRef.current.length > 0,
    currentPage: tokenStackRef.current.length + 1,
    pageSize: contextRef.current.pageSize,
    open,
    next,
    previous,
    setPageSize,
    retry,
    retrySlaRisk: loadSlaRisk,
    exportSlaRisk,
    close,
  };
};

export default useReportDrilldownVM;

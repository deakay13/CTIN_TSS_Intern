import * as React from "react";

import type { IReportExportArtifact, IReportExportRequest, IReportPrintPayload } from "../domain/models/ReportExport";
import type {
  ReportExportPreparation,
  ReportExportResult,
} from "../services/ReportExportService";
import type ReportExportService from "../services/ReportExportService";
import { formatSupportDataAccessMessage, isSupportDataAccessError } from "@features/supportCore";

export type ReportExportVMState = "idle" | "counting" | "confirm" | "exporting" | "ready" | "print-ready" | "limit" | "error";

export interface IUseReportExportVMOptions {
  readonly service: Pick<ReportExportService, "prepare" | "export">;
  readonly request: IReportExportRequest;
  onArtifact(artifact: IReportExportArtifact): void;
}

export interface IReportExportVM {
  readonly state: ReportExportVMState;
  readonly rowCount?: number;
  readonly maximumSynchronousRows?: number;
  readonly artifact?: IReportExportArtifact;
  readonly printPayload?: IReportPrintPayload;
  readonly error?: string;
  prepare(): Promise<void>;
  confirm(): Promise<void>;
  cancel(): void;
  dismissPrint(): void;
}

interface IReportExportSnapshot {
  readonly state: ReportExportVMState;
  readonly rowCount?: number;
  readonly maximumSynchronousRows?: number;
  readonly artifact?: IReportExportArtifact;
  readonly printPayload?: IReportPrintPayload;
  readonly error?: string;
}

const isAbortError = (error: unknown): boolean => error instanceof Error && error.name === "AbortError";

const toSafeError = (error: unknown): string => {
  if (isSupportDataAccessError(error)) return formatSupportDataAccessMessage("Tổng quan & Báo cáo");
  if (error instanceof Error && (error.message === "FORBIDDEN" || error.message === "REPORT_PERMISSION_DENIED")) return "Bạn không có quyền xuất báo cáo.";
  if (error instanceof Error && error.message === "REPORT_EXPORT_LIMIT_UNAVAILABLE") return "Xuất báo cáo tạm thời chưa được cấu hình.";
  if (error instanceof Error && /REPORT_EXPORT_(COUNT|LOAD|DATA)_/.test(error.message)) return "Dữ liệu báo cáo hiện không khả dụng. Vui lòng thử lại.";
  if (error instanceof Error && /REPORT_EXPORT_(WRITE|PRINT)_FAILED/.test(error.message)) return "Không thể tạo nội dung xuất báo cáo. Vui lòng thử lại.";
  return "Không thể xuất báo cáo. Vui lòng thử lại.";
};

export const useReportExportVM = ({ service, request, onArtifact }: IUseReportExportVMOptions): IReportExportVM => {
  const serviceRef = React.useRef(service);
  const requestRef = React.useRef(request);
  const onArtifactRef = React.useRef(onArtifact);
  serviceRef.current = service;
  requestRef.current = request;
  onArtifactRef.current = onArtifact;

  const [snapshot, setSnapshot] = React.useState<IReportExportSnapshot>({ state: "idle" });
  const snapshotRef = React.useRef<IReportExportSnapshot>(snapshot);
  const preparedRef = React.useRef<Extract<ReportExportPreparation, { kind: "confirm" }>>();
  const controllerRef = React.useRef<AbortController>();
  const generationRef = React.useRef(0);
  const mountedRef = React.useRef(true);

  const publish = React.useCallback((next: ReportExportVMState, detail?: {
    readonly rowCount?: number;
    readonly maximumSynchronousRows?: number;
    readonly artifact?: IReportExportArtifact;
    readonly printPayload?: IReportPrintPayload;
    readonly error?: string;
  }): void => {
    const nextSnapshot: IReportExportSnapshot = { state: next, ...detail };
    snapshotRef.current = nextSnapshot;
    if (!mountedRef.current) return;
    setSnapshot(nextSnapshot);
  }, []);

  const invalidate = React.useCallback((): void => {
    generationRef.current += 1;
    controllerRef.current?.abort();
    controllerRef.current = undefined;
    preparedRef.current = undefined;
  }, []);

  React.useLayoutEffect(() => {
    invalidate();
    publish("idle");
  }, [request, service, invalidate, publish]);

  React.useLayoutEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      invalidate();
    };
  }, [invalidate]);

  const prepare = React.useCallback(async (): Promise<void> => {
    if (snapshotRef.current.state === "counting" || snapshotRef.current.state === "exporting") return;
    invalidate();
    const generation = ++generationRef.current;
    const controller = new AbortController();
    controllerRef.current = controller;
    publish("counting");
    try {
      const preparation = await serviceRef.current.prepare(requestRef.current, controller.signal);
      if (generation !== generationRef.current || controller.signal.aborted) return;
      if (preparation.kind === "confirm") {
        preparedRef.current = preparation;
        publish("confirm", { rowCount: preparation.rowCount });
      } else {
        preparedRef.current = undefined;
        publish("limit", {
          rowCount: preparation.rowCount,
          maximumSynchronousRows: preparation.maximumSynchronousRows,
        });
      }
    } catch (prepareError) {
      if (generation === generationRef.current && !isAbortError(prepareError)) {
        publish("error", { error: toSafeError(prepareError) });
      }
    } finally {
      if (controllerRef.current === controller) controllerRef.current = undefined;
    }
  }, [invalidate, publish]);

  const confirm = React.useCallback(async (): Promise<void> => {
    const preparation = preparedRef.current;
    if (!preparation || snapshotRef.current.state !== "confirm") return;
    const generation = ++generationRef.current;
    const controller = new AbortController();
    controllerRef.current = controller;
    publish("exporting", { rowCount: preparation.rowCount });
    try {
      const result: ReportExportResult = await serviceRef.current.export(preparation.request, controller.signal);
      if (generation !== generationRef.current || controller.signal.aborted) return;
      if (result.kind === "narrow-filter-required") {
        preparedRef.current = undefined;
        publish("limit", {
          rowCount: result.rowCount,
          maximumSynchronousRows: result.maximumSynchronousRows,
        });
        return;
      }
      if (result.kind === "print-ready") {
        publish("print-ready", { rowCount: result.rowCount, printPayload: result.payload });
        return;
      }
      onArtifactRef.current(result.artifact);
      if (generation !== generationRef.current || controller.signal.aborted) return;
      publish("ready", { rowCount: result.rowCount, artifact: result.artifact });
    } catch (exportError) {
      if (generation === generationRef.current && !isAbortError(exportError)) {
        publish("error", { error: toSafeError(exportError) });
      }
    } finally {
      if (controllerRef.current === controller) controllerRef.current = undefined;
    }
  }, [publish]);

  const cancel = React.useCallback((): void => {
    if (snapshotRef.current.state !== "confirm") return;
    invalidate();
    publish("idle");
  }, [invalidate, publish]);

  const dismissPrint = React.useCallback((): void => {
    if (snapshotRef.current.state !== "print-ready") return;
    invalidate();
    publish("idle");
  }, [invalidate, publish]);

  return { ...snapshot, prepare, confirm, cancel, dismissPrint };
};

export default useReportExportVM;

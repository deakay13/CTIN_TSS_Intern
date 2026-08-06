import type {
  IReportExportArtifact,
  IReportExportDatasetPort,
  IReportExportRequest,
  IReportExportWriter,
  IReportPrintPayload,
} from "../domain/models/ReportExport";
import ReportQueryService from "./ReportQueryService";
import type { ReportType } from "../domain/models/ReportSavedView";
import ReportExportPolicy from "../domain/policies/ReportExportPolicy";

export type ReportExportPreparation =
  | { readonly kind: "confirm"; readonly rowCount: number; readonly request: IReportExportRequest }
  | { readonly kind: "narrow-filter-required"; readonly rowCount: number; readonly maximumSynchronousRows: number };

export type ReportExportResult =
  | { readonly kind: "ready"; readonly rowCount: number; readonly artifact: IReportExportArtifact }
  | { readonly kind: "print-ready"; readonly rowCount: number; readonly payload: IReportPrintPayload }
  | { readonly kind: "narrow-filter-required"; readonly rowCount: number; readonly maximumSynchronousRows: number };

export type ReportExportPermissionAssertion = (permission: "report.export") => void | Promise<void>;

interface IPreparedExport {
  readonly rowCount: number;
  readonly maximumSynchronousRows: number;
  readonly snapshot: IReportExportRequest;
  readonly integrity: string;
  state: "prepared" | "in-flight" | "consumed";
  operation?: Promise<ReportExportResult>;
}

const createAbortError = (): Error => {
  const error = new Error("Aborted");
  error.name = "AbortError";
  return error;
};

const throwIfAborted = (signal?: AbortSignal): void => {
  if (signal?.aborted) throw createAbortError();
};

const cloneRequest = (request: IReportExportRequest): IReportExportRequest => ({
  reportType: request.reportType,
  format: request.format,
  query: {
    dateRange: { ...request.query.dateRange },
    filter: {
      regionKeys: [...request.query.filter.regionKeys],
      customerCodes: [...request.query.filter.customerCodes],
      projectCodes: [...request.query.filter.projectCodes],
      teamKeys: [...request.query.filter.teamKeys],
      assigneeEmails: [...request.query.filter.assigneeEmails],
      ticketTypeKeys: [...request.query.filter.ticketTypeKeys],
      severityKeys: [...request.query.filter.severityKeys],
      statusKeys: [...request.query.filter.statusKeys],
      slaStatusKeys: [...request.query.filter.slaStatusKeys],
    },
  },
});

const freezeRequest = (request: IReportExportRequest): IReportExportRequest => {
  Object.values(request.query.filter).forEach((values) => Object.freeze(values));
  Object.freeze(request.query.filter);
  Object.freeze(request.query.dateRange);
  Object.freeze(request.query);
  return Object.freeze(request);
};

const requestIntegrity = (request: IReportExportRequest): string => JSON.stringify(request);

const freezePrintPayload = (payload: IReportPrintPayload): IReportPrintPayload => {
  payload.dataset.columns.forEach((column) => Object.freeze(column));
  payload.dataset.rows.forEach((row) => Object.freeze(row));
  Object.freeze(payload.dataset.columns);
  Object.freeze(payload.dataset.rows);
  Object.freeze(payload.dataset);
  return Object.freeze(payload);
};

export class ReportExportService {
  private readonly prepared = new WeakMap<IReportExportRequest, IPreparedExport>();

  public constructor(
    private readonly dataset: IReportExportDatasetPort,
    private readonly csvWriter: IReportExportWriter,
    private readonly excelWriter: IReportExportWriter,
    private readonly assertExportAllowed: ReportExportPermissionAssertion,
    private readonly maximumSynchronousRows: number | undefined,
    private readonly queryService: Pick<ReportQueryService, "normalize"> = new ReportQueryService(),
    private readonly assertReportTypeAllowed?: (reportType: ReportType) => void | Promise<void>,
    private readonly clock: () => Date = () => new Date(),
    private readonly exportPolicy: Pick<ReportExportPolicy, "project"> = new ReportExportPolicy(),
  ) {
    if (maximumSynchronousRows !== undefined &&
      (!Number.isInteger(maximumSynchronousRows) || maximumSynchronousRows <= 0)) {
      throw new Error("REPORT_EXPORT_LIMIT_INVALID");
    }
  }

  public async prepare(request: IReportExportRequest, signal?: AbortSignal): Promise<ReportExportPreparation> {
    await this.assertExportAllowed("report.export");
    await this.assertReportTypeAllowed?.(request.reportType);
    throwIfAborted(signal);
    if (this.maximumSynchronousRows === undefined) throw new Error("REPORT_EXPORT_LIMIT_UNAVAILABLE");

    const normalizedRequest: IReportExportRequest = {
      reportType: request.reportType,
      format: request.format,
      query: this.queryService.normalize(request.query),
    };
    const snapshot = freezeRequest(cloneRequest(normalizedRequest));
    const rowCount = await this.dataset.count({
      reportType: snapshot.reportType,
      query: snapshot.query,
    }, signal);
    throwIfAborted(signal);
    if (!Number.isInteger(rowCount) || rowCount < 0) throw new Error("REPORT_EXPORT_COUNT_INVALID");

    if (rowCount > this.maximumSynchronousRows) {
      return {
        kind: "narrow-filter-required",
        rowCount,
        maximumSynchronousRows: this.maximumSynchronousRows,
      };
    }

    const preparedRequest = freezeRequest(cloneRequest(snapshot));
    this.prepared.set(preparedRequest, {
      rowCount,
      maximumSynchronousRows: this.maximumSynchronousRows,
      snapshot,
      integrity: requestIntegrity(preparedRequest),
      state: "prepared",
    });
    return { kind: "confirm", rowCount, request: preparedRequest };
  }

  public export(request: IReportExportRequest, signal?: AbortSignal): Promise<ReportExportResult> {
    const prepared = this.prepared.get(request);
    if (!prepared || prepared.state === "consumed") {
      return Promise.reject(new Error("REPORT_EXPORT_NOT_PREPARED"));
    }
    if (prepared.state === "in-flight") return prepared.operation!;
    try {
      if (requestIntegrity(request) !== prepared.integrity) {
        prepared.state = "consumed";
        return Promise.reject(new Error("REPORT_EXPORT_NOT_PREPARED"));
      }
    } catch (_error) {
      prepared.state = "consumed";
      return Promise.reject(new Error("REPORT_EXPORT_NOT_PREPARED"));
    }

    prepared.state = "in-flight";
    prepared.operation = this.createExportOperation(prepared.snapshot, prepared.rowCount, signal)
      .finally(() => {
        prepared.state = "consumed";
        prepared.operation = undefined;
      });
    return prepared.operation;
  }

  private async createExportOperation(
    request: IReportExportRequest,
    rowCount: number,
    signal?: AbortSignal,
  ): Promise<ReportExportResult> {
    throwIfAborted(signal);
    const dataset = await this.dataset.load({ reportType: request.reportType, query: request.query }, signal);
    throwIfAborted(signal);
    if (request.format === "print") {
      try {
        const generatedAtIso = this.clock().toISOString();
        const payload = freezePrintPayload({
          reportType: request.reportType,
          query: request.query,
          dataset: this.exportPolicy.project(dataset),
          rowCount,
          generatedAtIso,
        });
        return { kind: "print-ready", rowCount, payload };
      } catch (_error) {
        throw new Error("REPORT_EXPORT_PRINT_FAILED");
      }
    }
    const writer = request.format === "csv" ? this.csvWriter : this.excelWriter;
    let artifact: IReportExportArtifact;
    try {
      artifact = await writer.write(request.reportType, dataset);
    } catch (_error) {
      throw new Error("REPORT_EXPORT_WRITE_FAILED");
    }
    throwIfAborted(signal);
    return { kind: "ready", rowCount, artifact };
  }
}

export default ReportExportService;

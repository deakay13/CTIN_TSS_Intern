import type {
  IReportPageRequest,
  ReportDrilldownPopulation,
  ReportMetricKey,
} from "../models/ReportDetailModels";
import type { IReportQuery } from "../models/ReportQuery";
import ReportQueryService from "../../services/ReportQueryService";

const REPORT_METRIC_KEYS: readonly ReportMetricKey[] = [
  "new", "open", "inProgress", "waiting", "resolved", "closed", "critical", "unassigned", "atRisk", "breached",
];

export interface IReportDetailRequest {
  readonly query: IReportQuery;
  readonly population: unknown;
  readonly page: unknown;
}

export interface INormalizedReportDetailRequest {
  readonly query: IReportQuery;
  readonly population: ReportDrilldownPopulation;
  readonly page: IReportPageRequest;
}

export class ReportDetailRequestPolicy {
  public normalize(request: IReportDetailRequest): INormalizedReportDetailRequest {
    if (!this.isRecord(request)) this.throwInvalid();

    return {
      query: new ReportQueryService().normalize(request.query),
      population: this.normalizePopulation(request.population),
      page: this.normalizePage(request.page),
    };
  }

  private normalizePopulation(value: unknown): ReportDrilldownPopulation {
    if (!this.isRecord(value) || typeof value.kind !== "string") this.throwInvalid();

    switch (value.kind) {
      case "Metric":
        if (typeof value.metric !== "string" || !REPORT_METRIC_KEYS.includes(value.metric as ReportMetricKey)) {
          this.throwInvalid();
        }
        return { kind: "Metric", metric: value.metric as ReportMetricKey };
      case "WorkloadEngineer": {
        const assigneeEmail = this.trimRequired(value.assigneeEmail);
        return { kind: "WorkloadEngineer", assigneeEmail };
      }
      case "CustomerProject": {
        const customerCode = this.trimOptional(value.customerCode);
        const projectCode = this.trimOptional(value.projectCode);
        if (value.isOutOfScope !== undefined && typeof value.isOutOfScope !== "boolean") this.throwInvalid();
        if (!customerCode && !projectCode && value.isOutOfScope !== true) this.throwInvalid();
        return { kind: "CustomerProject", customerCode, projectCode, ...(value.isOutOfScope === true ? { isOutOfScope: true } : {}) };
      }
      default:
        this.throwInvalid();
    }
  }

  private normalizePage(value: unknown): IReportPageRequest {
    if (!this.isRecord(value) || typeof value.pageSize !== "number" ||
      !Number.isInteger(value.pageSize) || value.pageSize < 1 || value.pageSize > 200) {
      this.throwInvalid();
    }

    if (!("nextLink" in value)) return { pageSize: value.pageSize };
    if (typeof value.nextLink !== "string" || value.nextLink.length === 0) this.throwInvalid();
    return { pageSize: value.pageSize, nextLink: value.nextLink };
  }

  private trimRequired(value: unknown): string {
    const trimmed = this.trimOptional(value);
    if (!trimmed) this.throwInvalid();
    return trimmed;
  }

  private trimOptional(value: unknown): string | undefined {
    if (value === undefined) return undefined;
    if (typeof value !== "string") this.throwInvalid();
    const trimmed = value.trim();
    return trimmed || undefined;
  }

  private isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
  }

  private throwInvalid(): never {
    throw new Error("REPORT_DETAIL_REQUEST_INVALID");
  }
}

export default ReportDetailRequestPolicy;

import type { ReportDrilldownPopulation } from "../models/ReportDetailModels";
import type { IResolvedReportFilter } from "../models/ReportFilterOptions";
import type { IReportQuery } from "../models/ReportQuery";

interface IContinuation {
  readonly version: 1;
  readonly key: string;
  readonly population: string;
  readonly offset: number;
}

export class ReportDetailContinuationPolicy {
  public requestKey(query: IReportQuery, filter: IResolvedReportFilter): string {
    return JSON.stringify({ query, filter: {
      customerIds: [...filter.customerIds].sort((a, b) => a - b),
      projectIds: [...filter.projectIds].sort((a, b) => a - b),
      teamIds: [...filter.teamIds].sort((a, b) => a - b),
      assigneeIds: [...filter.assigneeIds].sort((a, b) => a - b),
      ticketTypes: [...filter.ticketTypes].sort(),
      severityIds: [...filter.severityIds].sort((a, b) => a - b),
      statuses: [...filter.statuses].sort(),
      slaStatuses: [...filter.slaStatuses].sort(),
    } });
  }

  public resolve(nextLink: string | undefined, key: string, population: ReportDrilldownPopulation | "SlaRisk"): number {
    if (!nextLink) return 0;
    let continuation: IContinuation;
    try {
      continuation = JSON.parse(decodeURIComponent(nextLink)) as IContinuation;
    } catch {
      throw new Error("REPORT_DETAIL_CONTINUATION_INVALID");
    }
    if (!continuation || continuation.version !== 1 || continuation.key !== key ||
      continuation.population !== JSON.stringify(population) || !Number.isInteger(continuation.offset) || continuation.offset < 0) {
      throw new Error("REPORT_DETAIL_CONTINUATION_INVALID");
    }
    return continuation.offset;
  }

  public create(key: string, population: ReportDrilldownPopulation | "SlaRisk", offset: number): string {
    return encodeURIComponent(JSON.stringify({ version: 1, key, population: JSON.stringify(population), offset } as IContinuation));
  }
}

export default ReportDetailContinuationPolicy;

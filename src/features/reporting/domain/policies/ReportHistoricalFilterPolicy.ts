import type { IResolvedReportFilter } from "../models/ReportFilterOptions";
import type { IReportSourceData } from "../../repositories/interfaces/IReportRepository";
import type { IReportCutoffState } from "./ReportStateReconstructor";

export class ReportHistoricalFilterPolicy {
  public apply(
    source: IReportSourceData,
    cutoff: IReportCutoffState,
    filter: Pick<IResolvedReportFilter, "statuses" | "slaStatuses">,
  ): IReportSourceData {
    if (filter.statuses.length === 0 && filter.slaStatuses.length === 0) return source;

    const includedIds = new Set(source.tickets
      .filter((ticket) => {
        const status = cutoff.ticketStatusByTicketId.get(ticket.id);
        if (!status) throw new Error("REPORT_CUTOFF_STATE_MISSING");
        if (filter.statuses.length > 0 && filter.statuses.indexOf(status) === -1) return false;
        if (filter.slaStatuses.length > 0) {
          const slaStatus = cutoff.slaStatusByTicketId.get(ticket.id);
          if (!slaStatus || filter.slaStatuses.indexOf(slaStatus) === -1) return false;
        }
        return true;
      })
      .map((ticket) => ticket.id));

    return {
      ...source,
      tickets: source.tickets.filter((ticket) => includedIds.has(ticket.id)),
      ticketSla: source.ticketSla.filter((row) => includedIds.has(row.ticketId)),
      slaEvents: source.slaEvents.filter((row) => includedIds.has(row.ticketId)),
      statusActivities: source.statusActivities.filter((row) => includedIds.has(row.ticketId)),
    };
  }
}

export default ReportHistoricalFilterPolicy;

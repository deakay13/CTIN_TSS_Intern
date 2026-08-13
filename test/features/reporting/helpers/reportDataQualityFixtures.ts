import type {
  IReportDataQuality,
  IReportQuarantineEvidence,
} from "../../../../src/features/reporting/domain/models/ReportDataQuality";

export const completeDataQuality = (
  candidateTicketCount = 0,
): IReportDataQuality => ({
  status: "complete",
  candidateTicketCount,
  excludedTicketCount: 0,
  reasonCounts: {},
});

export const partialDataQuality = (
  candidateTicketCount = 100,
  excludedTicketCount = 1,
): IReportDataQuality => ({
  status: "partial",
  candidateTicketCount,
  excludedTicketCount,
  reasonCounts: { INVALID_DATE: excludedTicketCount },
});

export const emptyQuarantineEvidence = (): IReportQuarantineEvidence => ({
  ticketIds: [],
  reasonCounts: {},
  listCounts: {},
});

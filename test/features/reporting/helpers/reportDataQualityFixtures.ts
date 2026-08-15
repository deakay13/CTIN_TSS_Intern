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
  validTicketCount: candidateTicketCount,
  excludedRatioPercent: 0,
  severity: "none",
  reasonCounts: {},
});

export const partialDataQuality = (
  candidateTicketCount = 100,
  excludedTicketCount = 1,
): IReportDataQuality => {
  const validTicketCount = Math.max(0, candidateTicketCount - excludedTicketCount);
  const excludedRatioPercent = candidateTicketCount > 0
    ? Math.round((excludedTicketCount / candidateTicketCount) * 1000) / 10
    : 0;
  const severity = (excludedRatioPercent >= 5 || excludedTicketCount > 50) ? "significant" : "moderate";
  return {
    status: "partial",
    candidateTicketCount,
    excludedTicketCount,
    validTicketCount,
    excludedRatioPercent,
    severity,
    reasonCounts: { INVALID_DATE: excludedTicketCount },
  };
};

export const emptyQuarantineEvidence = (): IReportQuarantineEvidence => ({
  ticketIds: [],
  reasonCounts: {},
  listCounts: {},
});

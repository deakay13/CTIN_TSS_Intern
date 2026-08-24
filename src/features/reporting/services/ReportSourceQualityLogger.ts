import type {
  IReportDataQuality,
  IReportQuarantineEvidence,
} from "../domain/models/ReportDataQuality";

export type ReportSourceQualityOutcome = "partial" | "thresholdExceeded";

export const logReportSourceQuality = (
  dataQuality: IReportDataQuality,
  evidence: IReportQuarantineEvidence,
  outcome: ReportSourceQualityOutcome,
): void => {
  // eslint-disable-next-line no-console
  console.warn("[TSS_REPORT_SOURCE_QUARANTINE]", JSON.stringify({
    tag: "TSS_REPORT_SOURCE_QUARANTINE",
    timestamp: new Date().toISOString(),
    outcome,
    candidateTicketCount: dataQuality.candidateTicketCount,
    excludedTicketCount: dataQuality.excludedTicketCount,
    reasonCounts: dataQuality.reasonCounts,
    listCounts: evidence.listCounts,
    sampleTicketIds: evidence.ticketIds.slice(0, 20),
    violationSamples: evidence.violationSamples ?? [],
  }));
};

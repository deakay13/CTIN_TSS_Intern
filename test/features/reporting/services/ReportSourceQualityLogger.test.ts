import { logReportSourceQuality } from "../../../../src/features/reporting/services/ReportSourceQualityLogger";

describe("ReportSourceQualityLogger", () => {
  it("writes safe violation samples into the aggregate JSON log", () => {
    const warn = jest.spyOn(console, "warn").mockImplementation(() => undefined);

    logReportSourceQuality({
      status: "partial",
      candidateTicketCount: 8,
      excludedTicketCount: 2,
      validTicketCount: 6,
      excludedRatioPercent: 25,
      severity: "significant",
      reasonCounts: { UNSUPPORTED_CHOICE: 3 },
    }, {
      ticketIds: [5, 6],
      reasonCounts: { UNSUPPORTED_CHOICE: 3 },
      listCounts: { TSS_TicketActivities: 3 },
      violationSamples: [{
        ticketId: 5,
        listCode: "TSS_TicketActivities",
        itemId: 32,
        fieldCode: "NewValueJson",
        reason: "UNSUPPORTED_CHOICE",
        diagnostic: {
          valueShape: "transitionJournal",
          statusSource: "targetStatus",
          statusCandidate: "InProgress",
        },
      }],
    }, "thresholdExceeded");

    const payload = JSON.parse(warn.mock.calls[0][1] as string);
    expect(payload).toMatchObject({
      tag: "TSS_REPORT_SOURCE_QUARANTINE",
      outcome: "thresholdExceeded",
      violationSamples: [{
        ticketId: 5,
        itemId: 32,
        fieldCode: "NewValueJson",
        diagnostic: {
          valueShape: "transitionJournal",
          statusSource: "targetStatus",
          statusCandidate: "InProgress",
        },
      }],
    });
    expect(JSON.stringify(payload)).not.toContain("schemaVersion");

    warn.mockRestore();
  });
});

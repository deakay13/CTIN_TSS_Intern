import ReportSourceQualityPolicy from "../../../../src/features/reporting/domain/policies/ReportSourceQualityPolicy";

describe("ReportSourceQualityPolicy", () => {
  it.each([
    { candidates: 100, excluded: [1], expectedSeverity: "moderate", expectedRatio: 1 },
    { candidates: 100, excluded: [1, 2, 3, 4, 5], expectedSeverity: "significant", expectedRatio: 5 },
    { candidates: 5000, excluded: Array.from({ length: 50 }, (_value, index) => index + 1), expectedSeverity: "moderate", expectedRatio: 1 },
    { candidates: 5100, excluded: Array.from({ length: 51 }, (_value, index) => index + 1), expectedSeverity: "significant", expectedRatio: 1 },
    { candidates: 0, excluded: [], expectedSeverity: "none", expectedRatio: 0 },
  ])("correctly classifies severity and does not throw on assertWithinThreshold", ({ candidates, excluded, expectedSeverity, expectedRatio }) => {
    const collector = ReportSourceQualityPolicy.fromCandidateCount(candidates);
    excluded.forEach((ticketId) => {
      collector.quarantine(ticketId, "REQUIRED_FIELD_MISSING", "TSS_Tickets");
    });

    expect(() => collector.assertWithinThreshold()).not.toThrow();
    const snapshot = collector.snapshot();
    expect(snapshot.severity).toBe(expectedSeverity);
    expect(snapshot.excludedRatioPercent).toBe(expectedRatio);
    expect(snapshot.validTicketCount).toBe(Math.max(0, candidates - excluded.length));
  });

  it("counts one excluded ticket once while retaining every reason occurrence", () => {
    const collector = ReportSourceQualityPolicy.fromCandidateCount(100);
    collector.quarantine(953, "REQUIRED_FIELD_MISSING", "TSS_Tickets");
    collector.quarantine(953, "INVALID_DATE", "TSS_TicketActivities");

    expect(collector.snapshot()).toEqual({
      status: "partial",
      candidateTicketCount: 100,
      excludedTicketCount: 1,
      validTicketCount: 99,
      excludedRatioPercent: 1,
      severity: "moderate",
      reasonCounts: { REQUIRED_FIELD_MISSING: 1, INVALID_DATE: 1 },
    });
    expect(collector.evidence()).toEqual({
      ticketIds: [953],
      reasonCounts: { REQUIRED_FIELD_MISSING: 1, INVALID_DATE: 1 },
      listCounts: { TSS_Tickets: 1, TSS_TicketActivities: 1 },
    });
  });

  it("retains bounded safe diagnostics for quarantined source rows", () => {
    const collector = ReportSourceQualityPolicy.fromCandidateCount(100);
    collector.quarantine(
      5,
      "UNSUPPORTED_CHOICE",
      "TSS_TicketActivities",
      "TSS_TicketActivities:32:NewValueJson:UNSUPPORTED_CHOICE",
      {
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
      },
    );

    expect(collector.evidence().violationSamples).toEqual([
      {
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
      },
    ]);
  });

  it("merges evidence with unique Ticket IDs and caps sorted samples", () => {
    const collector = ReportSourceQualityPolicy.fromCandidateCount(100);
    collector.merge({
      ticketIds: [22, 5, 22],
      reasonCounts: { INVALID_DATE: 2 },
      listCounts: { TSS_TicketActivities: 2 },
    });

    expect(collector.snapshot()).toMatchObject({
      status: "partial",
      candidateTicketCount: 100,
      excludedTicketCount: 2,
      reasonCounts: { INVALID_DATE: 2 },
    });
    expect(collector.sampleTicketIds(1)).toEqual([5]);
  });

  it("observes unique candidate IDs during a repository read", () => {
    const collector = ReportSourceQualityPolicy.fromCandidateIds([]);
    collector.observeCandidate(2);
    collector.observeCandidate(1);
    collector.observeCandidate(2);

    expect(collector.candidateIds()).toEqual([1, 2]);
    expect(collector.snapshot()).toMatchObject({ candidateTicketCount: 2 });
  });

  it.each([-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "rejects malformed candidate count %p",
    (count) => {
      expect(() => ReportSourceQualityPolicy.fromCandidateCount(count))
        .toThrow("REPORT_SOURCE_QUALITY_INPUT_INVALID");
    },
  );

  it.each([0, -1, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "fails closed for unattributable Ticket ID %p",
    (ticketId) => {
      const collector = ReportSourceQualityPolicy.fromCandidateCount(100);
      expect(() => collector.quarantine(ticketId, "INVALID_LOOKUP", "TSS_TicketSLA"))
        .toThrow("REPORT_SOURCE_RELATION_UNATTRIBUTED");
    },
  );
});

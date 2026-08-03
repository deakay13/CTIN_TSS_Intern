import type { IReportQuery } from "../../../../src/features/reporting/domain/models/ReportQuery";
import ReportSummarySerializer from "../../../../src/features/reporting/services/ReportSummarySerializer";

const query: IReportQuery = {
  dateRange: {
    fromInclusive: "2026-06-30T17:00:00.000Z",
    toExclusive: "2026-07-30T17:00:00.000Z",
    timeZone: "Asia/Ho_Chi_Minh",
  },
  scope: { all: true },
  filter: {
    regionKeys: [], customerCodes: [], projectCodes: [], teamKeys: [], assigneeEmails: [],
    ticketTypeKeys: [], severityKeys: [], statusKeys: [], slaStatusKeys: [],
  },
};

const readyEnvelope = {
  schemaVersion: 1,
  query,
  result: {
    generatedAt: "2026-07-31T07:00:00.000Z",
    sourceCounts: { tickets: 42, relatedRows: 61 },
    metrics: {
      new: 1, open: 2, inProgress: 3, waiting: 4, resolved: 5,
      closed: 6, critical: 7, unassigned: 8, atRisk: 9, breached: 10,
    },
  },
};

describe("ReportSummarySerializer", () => {
  it("parses a valid Ready envelope", () => {
    const result = new ReportSummarySerializer().deserialize(JSON.stringify(readyEnvelope), {
      expectedQuery: query,
      buildStatus: "Ready",
    });

    expect(result).toEqual({ ok: true, value: readyEnvelope });
  });

  it("accepts a calculating seed envelope with no result", () => {
    const result = new ReportSummarySerializer().deserialize(JSON.stringify({
      ...readyEnvelope,
      result: null,
    }), { expectedQuery: query, buildStatus: "Calculating" });

    expect(result).toMatchObject({ ok: true, value: { result: null } });
  });

  it.each([
    ["malformed JSON", "{", "Calculating"],
    ["unsupported schema version", JSON.stringify({ ...readyEnvelope, schemaVersion: 2 }), "Ready"],
    ["negative metric", JSON.stringify({ ...readyEnvelope, result: { ...readyEnvelope.result, metrics: { ...readyEnvelope.result.metrics, open: -1 } } }), "Ready"],
    ["non-finite metric", JSON.stringify(readyEnvelope).replace("\"open\":2", "\"open\":1e999"), "Ready"],
    ["missing metric", JSON.stringify({ ...readyEnvelope, result: { ...readyEnvelope.result, metrics: { ...readyEnvelope.result.metrics, open: undefined } } }), "Ready"],
    ["query mismatch", JSON.stringify({ ...readyEnvelope, query: { ...query, filter: { ...query.filter, regionKeys: ["North"] } } }), "Ready"],
    ["Ready without result", JSON.stringify({ ...readyEnvelope, result: null }), "Ready"],
  ])("returns CACHE_INVALID for %s", (_caseName, serialized, buildStatus) => {
    const result = new ReportSummarySerializer().deserialize(serialized, {
      expectedQuery: query,
      buildStatus: buildStatus as "Ready" | "Calculating" | "Failed",
    });

    expect(result).toMatchObject({ ok: false, code: "CACHE_INVALID" });
  });

  it.each(["Calculating", "Failed"] as const)("preserves the last valid result for %s records", (buildStatus) => {
    const result = new ReportSummarySerializer().deserialize(JSON.stringify(readyEnvelope), {
      expectedQuery: query,
      buildStatus,
    });

    expect(result).toEqual({ ok: true, value: readyEnvelope });
  });

  it("returns CACHE_INVALID for an impossible generatedAt instant", () => {
    const serialized = JSON.stringify(readyEnvelope).replace(
      "2026-07-31T07:00:00.000Z",
      "2026-02-31T07:00:00.000Z",
    );

    const result = new ReportSummarySerializer().deserialize(serialized, {
      expectedQuery: query,
      buildStatus: "Ready",
    });

    expect(result).toMatchObject({ ok: false, code: "CACHE_INVALID" });
  });
});

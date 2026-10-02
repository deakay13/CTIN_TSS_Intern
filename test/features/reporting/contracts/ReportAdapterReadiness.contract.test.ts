import SharePointReportRepository from "../../../../src/features/reporting/repositories/SharePointReportRepository";
import ReportFilterOptionRepository from "../../../../src/features/reporting/repositories/ReportFilterOptionRepository";
import SharePointReportDetailRepository from "../../../../src/features/reporting/repositories/SharePointReportDetailRepository";
import SharePointReportSavedViewRepository from "../../../../src/features/reporting/repositories/SharePointReportSavedViewRepository";
import ReportExportDatasetAdapter from "../../../../src/features/reporting/repositories/ReportExportDatasetAdapter";
import ReportCacheRecordInterpreter from "../../../../src/features/reporting/services/ReportCacheRecordInterpreter";
import ReportSummarySerializer from "../../../../src/features/reporting/services/ReportSummarySerializer";
import ReportWorkloadReadService from "../../../../src/features/reporting/services/ReportWorkloadReadService";
import { createNotEvaluatedReportDataQuality } from "../../../../src/features/reporting/domain/models/ReportDataQuality";

import { evaluateRep4Readiness } from "./helpers/reportAdapterReadinessGate";
import { reportContractFixtures } from "./helpers/reportContractFixtures";
import { runReportRepositoryContract } from "./helpers/runReportRepositoryContract";

jest.mock("@core/helper/httpHelper", () => ({
  fetchWithRetryAndTimeout: jest.fn(),
}));

const createAbortError = (): Error => {
  const error = new Error("Aborted");
  error.name = "AbortError";
  return error;
};

runReportRepositoryContract(
  "SharePointReportRepository summary reader",
  (signal) => {
    const repository = new SharePointReportRepository({} as never);
    jest.spyOn(repository, "getItems").mockImplementation(async (
      _listTitle,
      _options,
      requestSignal,
    ) => {
      if (requestSignal?.aborted) throw createAbortError();
      return { items: [] };
    });
    return repository.findSummary(reportContractFixtures.summaryRows.valid.cacheKey, signal);
  },
);

runReportRepositoryContract(
  "ReportFilterOptionRepository snapshot reader",
  (signal) => {
    const repository = new ReportFilterOptionRepository({} as never);
    jest.spyOn(repository, "getItems").mockImplementation(async (
      _listTitle,
      _options,
      requestSignal,
    ) => {
      if (requestSignal?.aborted) throw createAbortError();
      return { items: [] };
    });
    return repository.loadGroup("customerHierarchy", signal);
  },
);

runReportRepositoryContract(
  "SharePointReportDetailRepository detail reader",
  (signal) => {
    const data = new SharePointReportDetailRepository({} as never);
    const repository = new ReportWorkloadReadService(data, {
      loadSourceData: async (request) => {
        if (request.signal?.aborted) throw createAbortError();
        return { tickets: [], ticketSla: [], statusActivities: [], slaEvents: [] };
      },
    });
    return repository.loadWorkload({
      query: reportContractFixtures.query,
      resolvedFilter: {
        customerIds: [], projectIds: [], teamIds: [], assigneeIds: [],
        ticketTypes: [], severityIds: [], statuses: [], slaStatuses: [],
      },
      signal,
    });
  },
);

runReportRepositoryContract(
  "SharePointReportSavedViewRepository visible reader",
  (signal) => new SharePointReportSavedViewRepository({} as never).listVisible({
    principalEmail: reportContractFixtures.access.email,
    canShare: false,
    visibleSharedScopes: [],
  }, signal),
);

runReportRepositoryContract(
  "ReportExportDatasetAdapter counted dataset reader",
  (signal) => new ReportExportDatasetAdapter({
    dashboard: { load: jest.fn() },
    filterOptions: { load: jest.fn() },
    workload: { load: jest.fn() },
    customerProject: { load: jest.fn() },
    slaTimeline: { load: jest.fn() },
  }).count({ reportType: "Dashboard", query: reportContractFixtures.query }, signal),
);

describe("REP-4 readiness gates", () => {
  it("reports REP-4A, REP-4B, REP-4C, and REP-4D independently", () => {
    expect(evaluateRep4Readiness({
      registeredAdapters: ["summary", "filterOptions", "detail", "savedView", "export"],
      queryPerformanceEvidenceReady: false,
      securityConsistencyEvidenceReady: false,
      uniqueProductionBindingVerified: false,
    })).toEqual([
      {
        phase: "REP-4A",
        status: "ready",
        missing: [],
      },
      {
        phase: "REP-4B",
        status: "blocked",
        missing: ["queryPerformanceEvidence"],
      },
      {
        phase: "REP-4C",
        status: "blocked",
        missing: ["securityConsistencyEvidence"],
      },
      {
        phase: "REP-4D",
        status: "blocked",
        missing: ["REP-4B", "REP-4C", "uniqueProductionBinding"],
      },
    ]);
  });
});

describe("REP-1 public error boundary", () => {
  it("rejects a malformed SharePoint row without exposing the raw response body", async () => {
    const rawSharePointBody = "{\"odata.error\":{\"message\":\"tenant diagnostic\"}}";
    const repository = new ReportFilterOptionRepository({} as never);
    jest.spyOn(repository, "getItems").mockImplementation(async (listTitle) => ({
      items: listTitle === "TSS_Customers"
        ? [{
          Id: 1,
          CustomerName: rawSharePointBody,
          Region: "North",
          IsActive: true,
        }]
        : [],
    }));

    const publicError = await repository.loadGroup("customerHierarchy")
      .catch((error: unknown) => error);

    expect(publicError).toMatchObject({
      message: "REPORT_FILTER_OPTION_SOURCE_INVALID",
    });
    expect(String(publicError)).not.toContain(rawSharePointBody);
  });
});

describe("REP-0 summary contracts", () => {
  const serializer = new ReportSummarySerializer();
  const interpreter = new ReportCacheRecordInterpreter(serializer);

  it("accepts a valid summary row", () => {
    expect(serializer.deserialize(
      JSON.stringify(reportContractFixtures.summaryRows.valid.envelope),
      {
        expectedQuery: reportContractFixtures.query,
        buildStatus: reportContractFixtures.summaryRows.valid.buildStatus,
      },
    )).toEqual({
      ok: true,
      value: {
        ...reportContractFixtures.summaryRows.valid.envelope,
        result: {
          ...reportContractFixtures.summaryRows.valid.envelope.result,
          dataQuality: createNotEvaluatedReportDataQuality(),
        },
      },
    });
  });

  it("rejects a partial invalid summary row", () => {
    expect(interpreter.interpret(
      reportContractFixtures.summaryRows.malformed,
      reportContractFixtures.query,
    )).toMatchObject({ state: "invalid", error: "CACHE_INVALID" });
  });
});

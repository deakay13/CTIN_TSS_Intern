import type {
  IReportDrilldownRow,
  IReportPage,
  IReportSlaRiskRow,
} from "../../../../src/features/reporting/domain/models/ReportDetailModels";
import type { IReportDetailReadService } from "../../../../src/features/reporting/services/interfaces/IReportDetailReadService";
import ReportDrilldownService from "../../../../src/features/reporting/services/ReportDrilldownService";
import ReportFilterOptionService from "../../../../src/features/reporting/services/ReportFilterOptionService";
import ReportQueryService from "../../../../src/features/reporting/services/ReportQueryService";
import { completeDataQuality, options, query, resolvedFilter, ticket } from "../helpers/reportPhase2Fixtures";

const page = (rows: readonly IReportDrilldownRow[] = [ticket()]): IReportPage<IReportDrilldownRow> => ({
  rows,
  dataQuality: completeDataQuality(rows.length),
});

const createRepository = (): jest.Mocked<IReportDetailReadService> => ({
  loadDrilldown: jest.fn().mockResolvedValue(page()),
  loadSlaRisk: jest.fn().mockResolvedValue({ rows: [], dataQuality: completeDataQuality() }),
  loadWorkload: jest.fn(),
  loadCustomerProject: jest.fn(),
  loadSlaTimeline: jest.fn(),
});

const createService = (
  repository = createRepository(),
  dataScopeProvider?: ConstructorParameters<typeof ReportDrilldownService>[3],
  principalEmail?: string,
): ReportDrilldownService => new ReportDrilldownService(
  repository,
  new ReportQueryService(),
  new ReportFilterOptionService({ load: jest.fn(), loadGroup: jest.fn() }),
  dataScopeProvider,
  principalEmail,
);

describe("ReportDrilldownService", () => {
  it("normalizes and resolves the exact query before repository access", async () => {
    const repository = createRepository();
    const service = createService(repository);
    const rawQuery = {
      ...query,
      filter: { ...query.filter, assigneeEmails: [" ENGINEER@CTIN.VN "] },
    };

    await service.loadPage({
      query: rawQuery,
      options,
      population: { kind: "Metric", metric: "breached" },
      page: { pageSize: 50 },
    });

    expect(repository.loadDrilldown).toHaveBeenCalledWith(expect.objectContaining({
      query: expect.objectContaining({
        filter: expect.objectContaining({ assigneeEmails: ["engineer@ctin.vn"] }),
      }),
      population: { kind: "Metric", metric: "breached" },
      resolvedFilter: expect.objectContaining({ assigneeIds: [41] }),
      page: { pageSize: 50 },
    }));
  });

  it("maps a repository failure to the safe drill-down error", async () => {
    const repository = createRepository();
    repository.loadDrilldown.mockRejectedValue(new Error("tenant response: confidential"));

    await expect(createService(repository).loadPage({
      query, options, population: { kind: "Metric", metric: "open" }, page: { pageSize: 50 },
    })).rejects.toThrow("REPORT_DETAIL_QUERY_FAILED");
  });

  it("preserves cancellation from the repository", async () => {
    const repository = createRepository();
    const abort = new Error("cancelled");
    abort.name = "AbortError";
    repository.loadDrilldown.mockRejectedValue(abort);

    await expect(createService(repository).loadPage({
      query, options, population: { kind: "Metric", metric: "open" }, page: { pageSize: 50 },
    })).rejects.toMatchObject({ name: "AbortError" });
  });

  it("returns SLA risk rows without exposing a partial page", async () => {
    const repository = createRepository();
    const risk: IReportSlaRiskRow = {
      ...ticket(), slaStatus: "At Risk", resolutionDueAt: "2026-07-31T10:00:00.000Z", remainingMinutes: 30,
    };
    repository.loadSlaRisk.mockResolvedValue({ rows: [risk], dataQuality: completeDataQuality(1) });

    await expect(createService(repository).loadSlaRisk(
      query,
      options,
      query.dateRange.toExclusive,
    )).resolves.toEqual({ rows: [risk], dataQuality: completeDataQuality(1) });
    expect(repository.loadSlaRisk).toHaveBeenCalledWith(expect.objectContaining({
      query, resolvedFilter, asOfUtc: query.dateRange.toExclusive, page: { pageSize: 200 },
    }));
  });

  it("logs JSON diagnostics for an empty SLA risk result without a debug flag", async () => {
    const repository = createRepository();
    const dataScope = {
      all: false,
      customerIds: [],
      projectIds: [],
      teamIds: [],
      assignedEmail: "hiennm@ctin.vn",
      participantTicketIds: [],
    };
    const log = jest.spyOn(console, "info").mockImplementation(() => undefined);

    await createService(
      repository,
      jest.fn().mockResolvedValue(dataScope),
      "hiennm@ctin.vn",
    ).loadSlaRisk(query, options, query.dateRange.toExclusive);

    expect(log).toHaveBeenCalledWith(
      "[TSS_REPORT_SLA_RISK]",
      expect.any(String),
    );
    const payload = JSON.parse(log.mock.calls[0][1] as string);
    expect(payload).toMatchObject({
      event: "report.slaRisk.loaded",
      principalEmail: "hiennm@ctin.vn",
      permission: { action: "report.sla_risk.view", allowed: true },
      asOfUtc: query.dateRange.toExclusive,
      query: { dateRange: query.dateRange, filter: query.filter },
      resolvedFilter,
      dataScope,
      result: {
        rowCount: 0,
        pageCount: 1,
        empty: true,
        dataQuality: completeDataQuality(),
      },
    });

    log.mockRestore();
  });

  it("follows bounded SLA risk continuations and returns only the complete result", async () => {
    const repository = createRepository();
    const first = { ...ticket({ ticketId: 1 }), slaStatus: "At Risk" as const };
    const second = { ...ticket({ ticketId: 2 }), slaStatus: "Breached" as const };
    repository.loadSlaRisk
      .mockResolvedValueOnce({ rows: [first], nextLink: "opaque", dataQuality: completeDataQuality(2) })
      .mockResolvedValueOnce({ rows: [second], dataQuality: completeDataQuality(2) });

    await expect(createService(repository).loadSlaRisk(
      query,
      options,
      query.dateRange.toExclusive,
    )).resolves.toEqual({ rows: [first, second], dataQuality: completeDataQuality(2) });
    expect(repository.loadSlaRisk).toHaveBeenNthCalledWith(2, expect.objectContaining({
      page: { pageSize: 200, nextLink: "opaque" },
    }));
  });

  it("does not expose partial SLA risk rows when a continuation page fails", async () => {
    const repository = createRepository();
    repository.loadSlaRisk
      .mockResolvedValueOnce({ rows: [{ ...ticket(), slaStatus: "At Risk" }], nextLink: "opaque", dataQuality: completeDataQuality(1) })
      .mockRejectedValueOnce(new Error("tenant detail"));

    await expect(createService(repository).loadSlaRisk(
      query,
      options,
      query.dateRange.toExclusive,
    )).rejects.toThrow("REPORT_DETAIL_QUERY_FAILED");
  });

  it("fails safely when the SLA risk repository returns a malformed page", async () => {
    const repository = createRepository();
    repository.loadSlaRisk.mockResolvedValue({ rows: "not a row collection" } as unknown as IReportPage<IReportSlaRiskRow>);

    await expect(createService(repository).loadSlaRisk(
      query,
      options,
      query.dateRange.toExclusive,
    )).rejects.toThrow("REPORT_DETAIL_QUERY_FAILED");
  });
});

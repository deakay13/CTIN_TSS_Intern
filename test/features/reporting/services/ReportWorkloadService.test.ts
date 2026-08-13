import type { IReportDetailReadService } from "../../../../src/features/reporting/services/interfaces/IReportDetailReadService";
import ReportFilterOptionService from "../../../../src/features/reporting/services/ReportFilterOptionService";
import ReportQueryService from "../../../../src/features/reporting/services/ReportQueryService";
import ReportWorkloadService from "../../../../src/features/reporting/services/ReportWorkloadService";
import { completeDataQuality, options, query, resolvedFilter } from "../helpers/reportPhase2Fixtures";

const rows = [{
  groupKind: "Engineer" as const, groupKey: "engineer@ctin.vn", groupLabel: "Nguyễn Văn A",
  assigned: 1, inProgress: 1, waiting: 0, overdue: { kind: "unavailable" as const },
  closed: 0, worklogDuration: { kind: "minutes" as const, value: 30 },
}];
const result = { rows, dataQuality: completeDataQuality(1) };

const createRepository = (): jest.Mocked<IReportDetailReadService> => ({
  loadDrilldown: jest.fn(), loadSlaRisk: jest.fn(), loadWorkload: jest.fn().mockResolvedValue(result),
  loadCustomerProject: jest.fn(), loadSlaTimeline: jest.fn(),
});

describe("ReportWorkloadService", () => {
  it("uses the normalized, resolved query and maps source errors to the workload-safe error", async () => {
    const repository = createRepository();
    const service = new ReportWorkloadService(
      repository,
      new ReportQueryService(),
      new ReportFilterOptionService({ load: jest.fn(), loadGroup: jest.fn() }),
    );

    await expect(service.load({
      ...query,
      filter: { ...query.filter, assigneeEmails: [" ENGINEER@CTIN.VN "] },
    }, options)).resolves.toEqual(result);
    expect(repository.loadWorkload).toHaveBeenCalledWith(expect.objectContaining({
      query: expect.objectContaining({ filter: expect.objectContaining({ assigneeEmails: ["engineer@ctin.vn"] }) }),
      resolvedFilter: { ...resolvedFilter, assigneeIds: [41] },
      groupOptions: {
        teams: options.teams,
        assignees: options.assignees,
      },
    }));

    repository.loadWorkload.mockRejectedValueOnce(new Error("tenant details"));
    await expect(service.load(query, options)).rejects.toThrow("REPORT_WORKLOAD_QUERY_FAILED");

    repository.loadWorkload.mockRejectedValueOnce(new Error("REPORT_SLA_HISTORY_MISSING"));
    await expect(service.load(query, options)).rejects.toThrow("REPORT_WORKLOAD_QUERY_FAILED");

    const threshold = new Error("REPORT_SOURCE_QUALITY_THRESHOLD_EXCEEDED");
    repository.loadWorkload.mockRejectedValueOnce(threshold);
    await expect(service.load(query, options)).rejects.toBe(threshold);
  });

  it("maps query normalization and option-resolution failures to the same safe error", async () => {
    const repository = createRepository();
    const service = new ReportWorkloadService(
      repository,
      new ReportQueryService(),
      new ReportFilterOptionService({ load: jest.fn(), loadGroup: jest.fn() }),
    );

    await expect(service.load({ ...query, dateRange: { ...query.dateRange, toExclusive: "invalid" } }, options))
      .rejects.toThrow("REPORT_WORKLOAD_QUERY_FAILED");
    await expect(service.load(query, { ...options, assignees: [{ ...options.assignees[0], id: 0 }] }))
      .rejects.toThrow("REPORT_WORKLOAD_QUERY_FAILED");
  });
});

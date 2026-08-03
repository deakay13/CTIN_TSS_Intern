import ReportDetailRequestPolicy from "../../../../src/features/reporting/domain/policies/ReportDetailRequestPolicy";
import ReportQueryService from "../../../../src/features/reporting/services/ReportQueryService";

const query = new ReportQueryService().createDefaultQuery(
  new Date("2026-08-01T10:00:00.000Z"),
);

describe("ReportDetailRequestPolicy", () => {
  it("accepts a closed metric population and bounded page", () => {
    const result = new ReportDetailRequestPolicy().normalize({
      query,
      population: { kind: "Metric", metric: "breached" },
      page: { pageSize: 50 },
    });

    expect(result.page).toEqual({ pageSize: 50 });
    expect(result.population).toEqual({ kind: "Metric", metric: "breached" });
  });

  it.each([0, -1, 201, 1.5])("rejects page size %s", (pageSize) => {
    expect(() => new ReportDetailRequestPolicy().normalize({
      query,
      population: { kind: "Metric", metric: "open" },
      page: { pageSize },
    })).toThrow("REPORT_DETAIL_REQUEST_INVALID");
  });

  it("normalizes its query and trims population narrowing keys", () => {
    const result = new ReportDetailRequestPolicy().normalize({
      query: {
        ...query,
        filter: { ...query.filter, regionKeys: [" North ", "North"] },
      },
      population: { kind: "WorkloadEngineer", assigneeEmail: " engineer@ctin.vn " },
      page: { pageSize: 1 },
    });

    expect(result.query.filter.regionKeys).toEqual(["North"]);
    expect(result.population).toEqual({
      kind: "WorkloadEngineer",
      assigneeEmail: "engineer@ctin.vn",
    });
  });

  it("preserves a non-empty continuation token without interpreting it", () => {
    const result = new ReportDetailRequestPolicy().normalize({
      query,
      population: { kind: "CustomerProject", customerCode: " CUS-A ", projectCode: " PRJ-A " },
      page: { pageSize: 200, nextLink: "next=/opaque token?value=1" },
    });

    expect(result.page).toEqual({ pageSize: 200, nextLink: "next=/opaque token?value=1" });
    expect(result.population).toEqual({
      kind: "CustomerProject",
      customerCode: "CUS-A",
      projectCode: "PRJ-A",
    });
  });

  it.each([
    { kind: "Unknown" },
    { kind: "WorkloadEngineer", assigneeEmail: " " },
    { kind: "CustomerProject", customerCode: " ", projectCode: " " },
  ])("rejects an invalid population %#", (population) => {
    expect(() => new ReportDetailRequestPolicy().normalize({
      query,
      population,
      page: { pageSize: 1 },
    })).toThrow("REPORT_DETAIL_REQUEST_INVALID");
  });

  it.each(["", 42])("rejects invalid continuation token %p", (nextLink) => {
    expect(() => new ReportDetailRequestPolicy().normalize({
      query,
      population: { kind: "Metric", metric: "open" },
      page: { pageSize: 1, nextLink },
    })).toThrow("REPORT_DETAIL_REQUEST_INVALID");
  });
});

import {
  buildReportChartDays,
  buildSlaTimelineGroups,
  buildSlaTimelineSeries,
  formatReportChartDay,
  buildWorkloadRanking,
  buildCustomerProjectVolumeRanking,
  buildCustomerProjectBreachRanking,
  buildCustomerProjectSlaComposition,
} from "../../../../src/features/reporting/components/phase2/charts/ReportChartData";
import { REPORT_UNAVAILABLE_DISPLAY } from "../../../../src/features/reporting/components/phase2/ReportUnavailableDisplay";
import type {
  IReportSlaTimelineMetrics,
  IReportWorkloadRow,
  IReportCustomerProjectMetrics,
} from "../../../../src/features/reporting/domain/models/ReportDetailModels";

describe("ReportChartData", () => {
  describe("formatReportChartDay", () => {
    it("should format YYYY-MM-DD to DD/MM/YYYY", () => {
      expect(formatReportChartDay("2026-07-27")).toBe("27/07/2026");
      expect(formatReportChartDay("2026-07-27T00:00:00Z")).toBe("27/07/2026");
    });
  });

  describe("SLA Timeline", () => {
    const baseSlaRow = (
      bucket: string,
      severityKey: string,
      slaDef: string,
      eligible: number,
      rate: number | null,
      avail: "available" | "unavailable" = "available"
    ): IReportSlaTimelineMetrics => ({
      day: bucket,
      bucketStartUtc: `${bucket}T00:00:00Z`,
      bucketEndUtc: `${bucket}T23:59:59Z`,
      severityKey,
      slaDefinitionKey: slaDef,
      eligibleTicketSlaCount: eligible,
      warning: { eventCount: 1, affectedTicketSlaCount: 1, rate, availability: avail },
      breach: { eventCount: 0, affectedTicketSlaCount: 0, rate: null, availability: "unavailable" },
      pause: { eventCount: 0, affectedTicketSlaCount: 0, rate: null, availability: "unavailable" },
      resume: { eventCount: 0, affectedTicketSlaCount: 0, rate: null, availability: "unavailable" },
      escalation: { eventCount: 0, affectedTicketSlaCount: 0, rate: null, availability: "unavailable" },
    });

    it("should group SLA by severity and definition, and sort by eligible count", () => {
      const rows = [
        baseSlaRow("2026-07-27", "High", "SLA-02", 5, 0.5),
        baseSlaRow("2026-07-28", "High", "SLA-02", 5, 0.5), // total eligible = 10
        baseSlaRow("2026-07-27", "Critical", "SLA-01", 20, 0.1), // total eligible = 20
      ];

      const groups = buildSlaTimelineGroups(rows);
      expect(groups).toHaveLength(2);
      expect(groups[0].severityKey).toBe("Critical");
      expect(groups[0].label).toBe("Critical · SLA-01");
      expect(groups[0].rows).toHaveLength(1);
      
      expect(groups[1].severityKey).toBe("High");
      expect(groups[1].label).toBe("High · SLA-02");
      expect(groups[1].rows).toHaveLength(2);
    });

    it("should sort series by bucketStartUtc and map rates correctly", () => {
      const rows = [
        baseSlaRow("2026-07-29", "Critical", "SLA-01", 10, 0.125), // 12.5%
        baseSlaRow("2026-07-27", "Critical", "SLA-01", 10, null, "unavailable"), // null
        baseSlaRow("2026-07-28", "Critical", "SLA-01", 10, 1), // 100%
      ];

      const series = buildSlaTimelineSeries(rows);
      expect(series).toHaveLength(5);
      
      const warningSeries = series.find(s => s.name === "Cảnh báo");
      expect(warningSeries).toBeDefined();
      
      // Sorted by date: 27th (null), 28th (100%), 29th (12.5%)
      expect(warningSeries?.data).toEqual([null, 100, 12.5]);
    });

    it("keeps the full selected period and leaves days without an eligible SLA empty", () => {
      const days = buildReportChartDays({
        fromInclusive: "2026-08-31T17:00:00.000Z",
        toExclusive: "2026-09-30T17:00:00.000Z",
        timeZone: "Asia/Ho_Chi_Minh",
      });
      const series = buildSlaTimelineSeries([
        baseSlaRow("2026-09-24", "Critical", "SLA-01", 10, 0.125),
      ], days);

      expect(days).toHaveLength(30);
      expect(days[0]).toBe("2026-09-01");
      expect(days[29]).toBe("2026-09-30");
      expect(series[0].data.slice(0, 23)).toEqual(Array(23).fill(null));
      expect(series[0].data[23]).toBe(12.5);
    });
  });

  describe("Workload Ranking", () => {
    const baseWorkloadRow = (
      groupKind: "SupportTeam" | "Engineer",
      label: string,
      assigned: number,
      worklogMins: number | null
    ): IReportWorkloadRow => ({
      groupKind,
      groupKey: label,
      groupLabel: label,
      assigned,
      inProgress: 0,
      waiting: 0,
      overdue: { kind: "unavailable" },
      closed: 0,
      worklogDuration: worklogMins === null 
        ? { kind: "unavailable" } 
        : { kind: "minutes", value: worklogMins },
    });

    it("should filter by groupKind, sort correctly, and limit", () => {
      const rows = [
        baseWorkloadRow("SupportTeam", "Team A", 10, 120),
        baseWorkloadRow("SupportTeam", "Team B", 20, 60), // tie-break testing
        baseWorkloadRow("SupportTeam", "Team C", 20, 30),
        baseWorkloadRow("SupportTeam", "Team D", 5, 0),
        baseWorkloadRow("Engineer", "User 1", 50, 0),
      ];

      const result = buildWorkloadRanking(rows, "SupportTeam", "assigned", 2);
      
      expect(result.points).toHaveLength(2);
      expect(result.points[0].fullLabel).toBe("Team B"); // 20
      expect(result.points[1].fullLabel).toBe("Team C"); // 20 (sorted by label after value)
      expect(result.unavailableCount).toBe(0);
      expect(result.hiddenCount).toBe(2); // 4 teams total - 2 limit = 2
    });

    it("should handle unavailable metrics", () => {
      const rows = [
        baseWorkloadRow("SupportTeam", "Team A", 10, null),
        baseWorkloadRow("SupportTeam", "Team B", 20, 60),
      ];

      const result = buildWorkloadRanking(rows, "SupportTeam", "worklogDuration", 5);
      expect(result.points).toHaveLength(1);
      expect(result.points[0].fullLabel).toBe("Team B");
      expect(result.unavailableCount).toBe(1);
    });
  });

  describe("Customer/Project Charts", () => {
    const baseCustProj = (
      grain: "Customer" | "Project" | "CustomerProject",
      customer: string | undefined,
      project: string | undefined,
      volume: number,
      met: number,
      breached: number,
      notConfigured: number
    ): IReportCustomerProjectMetrics => ({
      grain,
      customerCode: customer,
      projectCode: project,
      ticketVolume: volume,
      slaMetCount: met,
      slaBreachedCount: breached,
      slaNotConfiguredCount: notConfigured,
      topTicketTypes: [],
      topRootCauses: [],
    });

    it("should sort volume ranking and format labels", () => {
      const rows = [
        baseCustProj("Customer", "CUST1", undefined, 10, 5, 2, 1),
        baseCustProj("Project", undefined, "PROJ1", 15, 5, 2, 1),
        baseCustProj("CustomerProject", "CUST1", "PROJ1", 20, 5, 2, 1),
      ];

      const result = buildCustomerProjectVolumeRanking(rows, 2);
      expect(result.points).toHaveLength(2);
      expect(result.points[0].fullLabel).toBe("CUST1 / PROJ1");
      expect(result.points[1].fullLabel).toBe("Dự án: PROJ1");
      expect(result.hiddenCount).toBe(1);
    });

    it("should map SLA composition correctly and calculate 'other'", () => {
      const rows = [
        // volume = 10, sum(met+breached+notConfig) = 8 -> other = 2
        baseCustProj("Customer", "CUST1", undefined, 10, 5, 2, 1), 
      ];
      
      const result = buildCustomerProjectSlaComposition(rows, 5);
      expect(result.rows).toHaveLength(1);
      expect(result.rows[0].other).toBe(2);
      expect(result.invalidRowCount).toBe(0);
    });

    it("should aggregate CustomerProject rows by customer and project", () => {
      const rows = [
        baseCustProj("CustomerProject", "CUST1", "PROJ1", 10, 4, 2, 1),
        baseCustProj("CustomerProject", "CUST1", "PROJ2", 8, 3, 1, 2),
        baseCustProj("CustomerProject", "CUST2", "PROJ1", 6, 2, 4, 0),
      ];

      expect(buildCustomerProjectBreachRanking(rows, "customer", 10)).toEqual([
        { label: "Khách hàng: CUST2", breachedCount: 4 },
        { label: "Khách hàng: CUST1", breachedCount: 3 },
      ]);
      expect(buildCustomerProjectBreachRanking(rows, "project", 10)).toEqual([
        { label: "Dự án: PROJ1", breachedCount: 6 },
        { label: "Dự án: PROJ2", breachedCount: 1 },
      ]);
    });

    it("should discard invalid rows", () => {
      const rows = [
        // volume = 10, sum = 12 -> invalid (other < 0)
        baseCustProj("Customer", "CUST1", undefined, 10, 8, 3, 1), 
        // invalid counts
        baseCustProj("Project", undefined, "PROJ1", -5, 0, 0, 0),
      ];
      
      const result = buildCustomerProjectSlaComposition(rows, 5);
      expect(result.rows).toHaveLength(0);
      expect(result.invalidRowCount).toBe(2);
    });
  });
});

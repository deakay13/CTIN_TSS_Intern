import ReportQueryService, {
  type IReportHashProvider,
} from "../../../../src/features/reporting/services/ReportQueryService";
import type { IReportFilter, IReportQuery } from "../../../../src/features/reporting/domain/models/ReportQuery";

const emptyFilter: IReportFilter = {
  regionKeys: [],
  customerCodes: [],
  projectCodes: [],
  teamKeys: [],
  assigneeEmails: [],
  ticketTypeKeys: [],
  severityKeys: [],
  statusKeys: [],
  slaStatusKeys: [],
};

const baseQuery: IReportQuery = {
  dateRange: {
    fromInclusive: "2026-06-30T17:00:00.000Z",
    toExclusive: "2026-07-30T17:00:00.000Z",
    timeZone: "Asia/Ho_Chi_Minh",
  },
  filter: emptyFilter,
};

describe("ReportQueryService", () => {
  it("creates 30 UTC+7 calendar days including the current day up to the supplied instant", () => {
    const service = new ReportQueryService();
    const now = new Date("2026-07-31T07:00:00.000Z");

    expect(service.createDefaultQuery(now).dateRange).toEqual({
      fromInclusive: "2026-07-01T17:00:00.000Z",
      toExclusive: "2026-07-31T07:00:00.000Z",
      timeZone: "Asia/Ho_Chi_Minh",
    });
  });

  it("normalizes half-open UTC boundaries and filter values deterministically", () => {
    const service = new ReportQueryService();

    expect(service.normalize({
      ...baseQuery,
      filter: {
        ...emptyFilter,
        regionKeys: [" South ", "", "North", "South", "North"],
        assigneeEmails: ["B@CTIN.VN", " ", "a@ctin.vn", "b@ctin.vn"],
        statusKeys: ["Open", "Assigned", "Open"],
      },
    })).toEqual({
      dateRange: baseQuery.dateRange,
      filter: {
        ...emptyFilter,
        regionKeys: ["North", "South"],
        assigneeEmails: ["a@ctin.vn", "b@ctin.vn"],
        statusKeys: ["Assigned", "Open"],
      },
    });
  });

  it("creates the same REP1 cache key for equivalent normalized queries", async () => {
    const service = new ReportQueryService();
    const equivalentQuery: IReportQuery = {
      ...baseQuery,
      filter: { ...emptyFilter, regionKeys: ["South", "North", "South"] },
    };
    const normalizedQuery = service.normalize(equivalentQuery);
    const canonicalExpected = JSON.stringify({
      schemaVersion: 1,
      query: {
        dateRange: baseQuery.dateRange,
        scopeFingerprint: "all",
        filter: { ...emptyFilter, regionKeys: ["North", "South"] },
      },
    });
    const canonicalCalls: string[] = [];
    const hashProvider: IReportHashProvider = {
      sha256Hex: async (value: string): Promise<string> => {
        canonicalCalls.push(value);
        return value === canonicalExpected ? "a".repeat(64) : "b".repeat(64);
      },
    };

    await expect(service.createCacheKey(normalizedQuery, hashProvider)).resolves.toBe(
      `REP1:${"a".repeat(64)}`,
    );
    expect(canonicalCalls[0]).toBe(canonicalExpected);
    await expect(service.createCacheKey(equivalentQuery, hashProvider)).resolves.toBe(
      `REP1:${"a".repeat(64)}`,
    );
    expect(canonicalCalls[1]).toBe(canonicalExpected);
  });

  it("changes cache keys when the range, filter, or schema version changes", async () => {
    const service = new ReportQueryService();
    const hashes: Record<string, string> = {};
    const hashProvider: IReportHashProvider = {
      sha256Hex: async (value: string): Promise<string> => {
        if (!hashes[value]) hashes[value] = (Object.keys(hashes).length + 1).toString(16).padStart(64, "0");
        return hashes[value];
      },
    };

    const original = await service.createCacheKey(baseQuery, hashProvider);
    const differentRange = await service.createCacheKey({
      ...baseQuery,
      dateRange: { ...baseQuery.dateRange, fromInclusive: "2026-06-29T17:00:00.000Z" },
    }, hashProvider);
    const differentFilter = await service.createCacheKey({
      ...baseQuery,
      filter: { ...emptyFilter, regionKeys: ["North"] },
    }, hashProvider);
    const differentSchema = await service.createCacheKey(baseQuery, hashProvider, 2);

    expect(differentRange).not.toBe(original);
    expect(differentFilter).not.toBe(original);
    expect(differentSchema).not.toBe(original);
    expect(differentSchema.indexOf("REP2:")).toBe(0);
  });

  it("rejects an invalid range before a cache key can reach SharePoint", async () => {
    const service = new ReportQueryService();
    const hashProvider: IReportHashProvider = { sha256Hex: jest.fn() };

    await expect(service.createCacheKey({
      ...baseQuery,
      dateRange: { ...baseQuery.dateRange, fromInclusive: baseQuery.dateRange.toExclusive },
    }, hashProvider)).rejects.toThrow("REPORT_QUERY_INVALID");
    expect(hashProvider.sha256Hex).not.toHaveBeenCalled();
  });

  it("rejects an impossible UTC boundary before invoking the hasher", async () => {
    const service = new ReportQueryService();
    const hashProvider: IReportHashProvider = { sha256Hex: jest.fn() };

    await expect(service.createCacheKey({
      ...baseQuery,
      dateRange: { ...baseQuery.dateRange, fromInclusive: "2026-02-31T17:00:00.000Z" },
    }, hashProvider)).rejects.toThrow("REPORT_QUERY_INVALID");
    expect(hashProvider.sha256Hex).not.toHaveBeenCalled();
  });
});

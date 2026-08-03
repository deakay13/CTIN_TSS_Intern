import type { IReportAccess } from "../../../../../src/features/reporting/domain/models/ReportAccess";
import type { IReportFilterOptionSnapshot } from "../../../../../src/features/reporting/domain/models/ReportFilterOptions";
import type { IReportQuery } from "../../../../../src/features/reporting/domain/models/ReportQuery";
import type {
  IReportSummaryEnvelope,
  IReportSummaryRecord,
} from "../../../../../src/features/reporting/domain/models/ReportSummary";
import ReportQueryService from "../../../../../src/features/reporting/services/ReportQueryService";

const freezeFixture = <T>(fixture: T): T => {
  if (fixture && typeof fixture === "object") {
    Object.getOwnPropertyNames(fixture).forEach((key) => {
      freezeFixture((fixture as Record<string, unknown>)[key]);
    });
    Object.freeze(fixture);
  }
  return fixture;
};

const query: IReportQuery = freezeFixture(new ReportQueryService().normalize({
  dateRange: {
    fromInclusive: "2026-06-30T17:00:00.000Z",
    toExclusive: "2026-07-31T17:00:00.000Z",
    timeZone: "Asia/Ho_Chi_Minh",
  },
  scope: { all: true },
  filter: {
    regionKeys: [" North ", "North"],
    customerCodes: ["CUS-N"],
    projectCodes: ["PRJ-N"],
    teamKeys: ["TEAM-N"],
    assigneeEmails: [" Owner@Example.com "],
    ticketTypeKeys: ["Incident"],
    severityKeys: ["CRITICAL"],
    statusKeys: ["Assigned"],
    slaStatusKeys: ["On Track"],
  },
}));

const optionSnapshot: IReportFilterOptionSnapshot = freezeFixture({
  regions: [{ key: "North", label: "North", customerIds: [1] }],
  customers: [{ key: "CUS-N", label: "Northern", id: 1, regionKey: "North" }],
  projects: [{ key: "PRJ-N", label: "Northern Project", id: 10, customerId: 1 }],
  teams: [{ key: "TEAM-N", label: "North Team", id: 7 }],
  assignees: [{ key: "owner@example.com", label: "Nguyễn Văn An", id: 42, teamIds: [7] }],
  ticketTypes: [{ key: "Incident", label: "Incident" }],
  severities: [{ key: "CRITICAL", label: "Critical", id: 1 }],
  statuses: [{ key: "Assigned", label: "Assigned" }],
  slaStatuses: [{ key: "On Track", label: "On Track" }],
});

const access: IReportAccess = freezeFixture({
  email: "owner@example.com",
  displayName: "Nguyễn Văn An",
  scope: { all: true },
  canRebuild: true,
});

const validEnvelope: IReportSummaryEnvelope = freezeFixture({
  schemaVersion: 1,
  query,
  result: {
    generatedAt: "2026-07-31T18:01:00.000Z",
    sourceCounts: { tickets: 10, relatedRows: 20 },
    metrics: {
      new: 1,
      open: 2,
      inProgress: 3,
      waiting: 4,
      resolved: 5,
      closed: 6,
      critical: 1,
      unassigned: 0,
      atRisk: 2,
      breached: 1,
    },
  },
});

const validSummaryRow: IReportSummaryRecord = freezeFixture({
  id: 101,
  etag: "\"1\"",
  cacheKey: "REP1:contract-summary",
  periodKey: "2026-07",
  buildStatus: "Ready",
  modified: "2026-07-31T18:01:00.000Z",
  editorDisplayName: "Nguyễn Văn An",
  envelope: validEnvelope,
});

const malformedSummaryRow = freezeFixture({
  id: 102,
  etag: "\"2\"",
  cacheKey: "REP1:contract-malformed",
  periodKey: "2026-07",
  buildStatus: "Ready",
  envelope: {
    schemaVersion: 1,
    query,
    result: {
      generatedAt: "2026-07-31T18:01:00.000Z",
      sourceCounts: { tickets: 1, relatedRows: 0 },
      metrics: { new: 1 },
    },
  },
}) as unknown as IReportSummaryRecord;

const detailRows = freezeFixture([
  {
    ticketCode: "TKT-0001",
    customerCode: "CUS-N",
    projectCode: "PRJ-N",
    status: "Assigned",
    assignedTo: "owner@example.com",
    slaStatus: "On Track",
  },
]);

const savedViewRows = freezeFixture([
  {
    id: 201,
    viewName: "North incidents",
    ownerEmail: "owner@example.com",
    reportType: "Dashboard",
    filterJson: JSON.stringify({ schemaVersion: 1, dateRange: query.dateRange, filter: query.filter }),
    sharedScope: "OwnerOnly",
  },
]);

const exportDatasets = freezeFixture({
  csv: [{ ticketCode: "TKT-0001", status: "Assigned", slaStatus: "On Track" }],
  xlsx: [{ ticketCode: "TKT-0001", status: "Assigned", slaStatus: "On Track" }],
});

export const reportContractFixtures = freezeFixture({
  query,
  optionSnapshot,
  access,
  summaryRows: {
    valid: validSummaryRow,
    malformed: malformedSummaryRow,
  },
  detailRows,
  savedViewRows,
  exportDatasets,
});

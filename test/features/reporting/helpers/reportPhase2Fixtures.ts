import type {
  IReportDrilldownRow,
} from "../../../../src/features/reporting/domain/models/ReportDetailModels";
import type {
  IReportFilterOptionSnapshot,
  IResolvedReportFilter,
} from "../../../../src/features/reporting/domain/models/ReportFilterOptions";
import ReportQueryService from "../../../../src/features/reporting/services/ReportQueryService";
export {
  completeDataQuality,
  emptyQuarantineEvidence,
  partialDataQuality,
} from "./reportDataQualityFixtures";

export const query = {
  ...new ReportQueryService().createDefaultQuery(new Date("2026-08-01T10:00:00.000Z")),
  dateRange: {
    fromInclusive: "2026-07-01T00:00:00.000Z",
    toExclusive: "2026-08-01T00:00:00.000Z",
    timeZone: "Asia/Ho_Chi_Minh",
  },
};

export const options: IReportFilterOptionSnapshot = {
  regions: [{ key: "North", label: "Miền Bắc", customerIds: [11] }],
  customers: [{ id: 11, key: "CUS-A", label: "Khách A", regionKey: "North" }],
  projects: [{ id: 21, key: "PRJ-A", label: "Dự án A", customerId: 11 }],
  teams: [{ id: 31, key: "L1", label: "Đội L1" }],
  assignees: [{ id: 41, key: "engineer@ctin.vn", label: "Nguyễn Văn A", teamIds: [31] }],
  ticketTypes: [{ key: "Incident", label: "Incident" }],
  severities: [{ id: 51, key: "Critical", label: "Critical" }],
  statuses: [{ key: "In Progress", label: "In Progress" }],
  slaStatuses: [{ key: "Breached", label: "Breached" }],
};

export const resolvedFilter: IResolvedReportFilter = {
  customerIds: [], projectIds: [], teamIds: [], assigneeIds: [],
  ticketTypes: [], severityIds: [], statuses: [], slaStatuses: [],
};

export const ticket = (overrides: Partial<IReportDrilldownRow> = {}): IReportDrilldownRow => ({
  ticketId: 1,
  ticketCode: "TKT-0001",
  status: "In Progress",
  severityCode: "Critical",
  customerCode: "CUS-A",
  projectCode: "PRJ-A",
  assigneeEmail: "engineer@ctin.vn",
  slaStatus: "Breached",
  ...overrides,
});

import type { IReportEffectiveDataScope } from "../../../../src/features/reporting/domain/models/ReportAuthorization";
import type { IReportFilterOptionSnapshot } from "../../../../src/features/reporting/domain/models/ReportFilterOptions";
import ReportDataScopeOptionPolicy from "../../../../src/features/reporting/domain/policies/ReportDataScopeOptionPolicy";

const snapshot: IReportFilterOptionSnapshot = {
  regions: [
    { key: "North", label: "Miền Bắc", customerIds: [11] },
    { key: "South", label: "Miền Nam", customerIds: [12] },
  ],
  customers: [
    { id: 11, key: "CUS-N", label: "Khách hàng Bắc", regionKey: "North" },
    { id: 12, key: "CUS-S", label: "Khách hàng Nam", regionKey: "South" },
  ],
  projects: [
    { id: 21, key: "PRJ-N", label: "Dự án Bắc", customerId: 11 },
    { id: 22, key: "PRJ-S", label: "Dự án Nam", customerId: 12 },
  ],
  teams: [{ id: 31, key: "L1", label: "Đội L1" }],
  assignees: [{ id: 41, key: "user@ctin.vn", label: "Nguyễn Văn A", teamIds: [31] }],
  ticketTypes: [{ key: "Incident", label: "Incident" }],
  severities: [{ id: 51, key: "Critical", label: "Critical" }],
  statuses: [{ key: "Closed", label: "Closed" }],
  slaStatuses: [{ key: "Breached", label: "Breached" }],
};

const regionAllScope: IReportEffectiveDataScope = {
  actorEmail: "reporter@ctin.vn",
  all: false,
  regions: ["All"],
  customers: [],
  projects: [],
  teams: [],
  own: false,
  assigned: false,
  participating: false,
  grants: [{ permissionSetCode: "TKT_SUPPORT_ENGINEER", scopeType: "Region", keys: ["All"] }],
  fingerprint: "region-all",
};

describe("ReportDataScopeOptionPolicy", () => {
  it("keeps every customer hierarchy option for Region All without exposing team scope", () => {
    expect(new ReportDataScopeOptionPolicy().restrict(snapshot, regionAllScope)).toEqual({
      ...snapshot,
      teams: [],
      assignees: [],
    });
  });

  it("keeps a partially loaded customer hierarchy for Region All", () => {
    const customerHierarchy = {
      regions: snapshot.regions,
      customers: snapshot.customers,
      projects: snapshot.projects,
    };

    expect(new ReportDataScopeOptionPolicy().restrictPartial(
      customerHierarchy,
      regionAllScope,
    )).toEqual(customerHierarchy);
  });
});

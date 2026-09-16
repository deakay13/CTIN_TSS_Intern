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

  it("matches an English region grant against Vietnamese SharePoint region labels", () => {
    const vnSnapshot: IReportFilterOptionSnapshot = {
      ...snapshot,
      regions: [{ key: "Miền Trung", label: "Miền Trung", customerIds: [13] }],
      customers: [{ id: 13, key: "CUS-T", label: "Khách hàng Trung", regionKey: "Miền Trung" }],
      projects: [{ id: 23, key: "PRJ-T", label: "Dự án Trung", customerId: 13 }],
    };
    const centralScope: IReportEffectiveDataScope = {
      ...regionAllScope,
      regions: ["Central"],
      grants: [{ permissionSetCode: "ADM_SYS_ADMIN", scopeType: "Region", keys: ["Central"] }],
    };

    const restricted = new ReportDataScopeOptionPolicy().restrict(vnSnapshot, centralScope);

    expect(restricted.regions).toEqual(vnSnapshot.regions);
    expect(restricted.customers).toEqual(vnSnapshot.customers);
    expect(restricted.projects).toEqual(vnSnapshot.projects);
  });

  it("keeps nationwide-scoped customers visible to a single-region grant", () => {
    const nationwideSnapshot: IReportFilterOptionSnapshot = {
      ...snapshot,
      regions: [{ key: "Toàn quốc", label: "Toàn quốc", customerIds: [14] }],
      customers: [
        { id: 14, key: "CUS-NW", label: "Khách hàng toàn quốc", regionKey: "Toàn quốc" },
        { id: 11, key: "CUS-N", label: "Khách hàng Bắc", regionKey: "North" },
      ],
      projects: [{ id: 24, key: "PRJ-NW", label: "Dự án toàn quốc", customerId: 14 }],
    };
    const centralScope: IReportEffectiveDataScope = {
      ...regionAllScope,
      regions: ["Central"],
      grants: [{ permissionSetCode: "ADM_SYS_ADMIN", scopeType: "Region", keys: ["Central"] }],
    };

    const restricted = new ReportDataScopeOptionPolicy().restrict(nationwideSnapshot, centralScope);

    expect(restricted.regions).toEqual(nationwideSnapshot.regions);
    expect(restricted.customers).toEqual([nationwideSnapshot.customers[0]]);
    expect(restricted.projects).toEqual(nationwideSnapshot.projects);
  });
});

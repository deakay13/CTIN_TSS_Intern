import type { IReportEffectiveDataScope } from "../../../../src/features/reporting/domain/models/ReportAuthorization";
import type { IReportFilterOptionSnapshot } from "../../../../src/features/reporting/domain/models/ReportFilterOptions";
import ReportDataScopeQueryPolicy, {
  intersectReportDataScopes,
} from "../../../../src/features/reporting/domain/policies/ReportDataScopeQueryPolicy";

const options: IReportFilterOptionSnapshot = {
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
  teams: [{ id: 31, key: "L1", label: "L1" }],
  assignees: [],
  ticketTypes: [], severities: [], statuses: [], slaStatuses: [],
};

const scope = (overrides: Partial<IReportEffectiveDataScope> = {}): IReportEffectiveDataScope => ({
  actorEmail: "reporter@ctin.vn",
  all: false,
  regions: [], customers: [], projects: [], teams: [],
  own: false, assigned: false, participating: false,
  grants: [], fingerprint: "scope-test",
  ...overrides,
});

describe("ReportDataScopeQueryPolicy", () => {
  it("combines keyed and dynamic grants as one OR scope without expanding to All", async () => {
    const participantScope = { loadActiveTicketIds: jest.fn().mockResolvedValue([80, 70, 80]) };
    const policy = new ReportDataScopeQueryPolicy(participantScope);

    await expect(policy.forScope(scope({
      regions: ["North"],
      customers: ["CUS-S"],
      projects: ["PRJ-N"],
      teams: ["L1"],
      own: true,
      assigned: true,
      participating: true,
    }), options)).resolves.toEqual({
      all: false,
      customerIds: [11, 12],
      projectIds: [21],
      teamIds: [31],
      createdByEmail: "reporter@ctin.vn",
      assignedEmail: "reporter@ctin.vn",
      participantTicketIds: [70, 80],
    });
    expect(participantScope.loadActiveTicketIds).toHaveBeenCalledWith("reporter@ctin.vn", undefined);
  });

  it("preserves an All grant and never calls the participant list", async () => {
    const participantScope = { loadActiveTicketIds: jest.fn() };
    const policy = new ReportDataScopeQueryPolicy(participantScope);

    await expect(policy.forScope(scope({ all: true, participating: true }), options)).resolves.toEqual({
      all: true, customerIds: [], projectIds: [], teamIds: [], participantTicketIds: [],
    });
    expect(participantScope.loadActiveTicketIds).not.toHaveBeenCalled();
  });

  it("treats Region All as every configured region without promoting it to an All grant", async () => {
    const policy = new ReportDataScopeQueryPolicy();

    await expect(policy.forScope(scope({ regions: ["All"] }), options)).resolves.toEqual({
      all: false,
      customerIds: [11, 12],
      projectIds: [],
      teamIds: [],
      participantTicketIds: [],
    });
  });

  it("matches an English region grant against a Vietnamese SharePoint region label", async () => {
    const policy = new ReportDataScopeQueryPolicy();
    const vnOptions: IReportFilterOptionSnapshot = {
      ...options,
      customers: [
        { id: 13, key: "CUS-T", label: "Khách hàng Trung", regionKey: "Miền Trung" },
      ],
    };

    await expect(policy.forScope(scope({ regions: ["Central"] }), vnOptions)).resolves.toEqual({
      all: false,
      customerIds: [13],
      projectIds: [],
      teamIds: [],
      participantTicketIds: [],
    });
  });

  it("includes nationwide-scoped customers for any single-region grant", async () => {
    const policy = new ReportDataScopeQueryPolicy();
    const nationwideOptions: IReportFilterOptionSnapshot = {
      ...options,
      customers: [
        { id: 13, key: "CUS-T", label: "Khách hàng Trung", regionKey: "Miền Trung" },
        { id: 14, key: "CUS-NW", label: "Khách hàng toàn quốc", regionKey: "Toàn quốc" },
        { id: 15, key: "CUS-N", label: "Khách hàng Bắc", regionKey: "North" },
      ],
    };

    await expect(policy.forScope(scope({ regions: ["Central"] }), nationwideOptions)).resolves.toEqual({
      all: false,
      customerIds: [13, 14],
      projectIds: [],
      teamIds: [],
      participantTicketIds: [],
    });
  });

  it("fails closed for a participant grant without a verified provider or an empty effective scope", async () => {
    await expect(new ReportDataScopeQueryPolicy().forScope(
      scope({ participating: true }), options,
    )).rejects.toThrow("REPORT_DATA_SCOPE_SCHEMA_UNAVAILABLE");
    await expect(new ReportDataScopeQueryPolicy().forScope(scope(), options))
      .rejects.toThrow("REPORT_DATA_SCOPE_EMPTY");
  });

  it("represents an export/content scope intersection as AND constraints", () => {
    expect(intersectReportDataScopes(
      { all: false, customerIds: [11], projectIds: [], teamIds: [], participantTicketIds: [] },
      { all: false, customerIds: [], projectIds: [21], teamIds: [], participantTicketIds: [] },
    )).toEqual({
      all: false,
      customerIds: [], projectIds: [], teamIds: [], participantTicketIds: [],
      constraints: [
        { all: false, customerIds: [11], projectIds: [], teamIds: [], participantTicketIds: [] },
        { all: false, customerIds: [], projectIds: [21], teamIds: [], participantTicketIds: [] },
      ],
    });
  });
});

import type { IReportFilterOptionSnapshot } from "../../../../src/features/reporting/domain/models/ReportFilterOptions";
import type { IReportFilter } from "../../../../src/features/reporting/domain/models/ReportQuery";
import ReportDraftFilterPolicy from "../../../../src/features/reporting/domain/policies/ReportDraftFilterPolicy";

const emptyFilter = (): IReportFilter => ({
  regionKeys: [],
  customerCodes: [],
  projectCodes: [],
  teamKeys: [],
  assigneeEmails: [],
  ticketTypeKeys: [],
  severityKeys: [],
  statusKeys: [],
  slaStatusKeys: [],
});

const snapshot: IReportFilterOptionSnapshot = {
  regions: [
    { key: "North", label: "Miền Bắc", customerIds: [11] },
    { key: "South", label: "Miền Nam", customerIds: [12] },
  ],
  customers: [
    { id: 11, key: "CUS-A", label: "Khách A", regionKey: "North" },
    { id: 12, key: "CUS-B", label: "Khách B", regionKey: "South" },
  ],
  projects: [
    { id: 21, key: "PRJ-A", label: "Dự án A", customerId: 11 },
    { id: 22, key: "PRJ-B", label: "Dự án B", customerId: 12 },
  ],
  teams: [
    { id: 31, key: "L1", label: "Đội L1" },
    { id: 32, key: "L2", label: "Đội L2" },
  ],
  assignees: [
    { id: 41, key: "user-a@ctin.vn", label: "Nguyễn Văn A", teamIds: [31] },
    { id: 42, key: "user-b@ctin.vn", label: "Nguyễn Văn B", teamIds: [32] },
  ],
  ticketTypes: [],
  severities: [],
  statuses: [],
  slaStatuses: [],
};

describe("ReportDraftFilterPolicy", () => {
  it("removes projects outside a changed customer selection", () => {
    const policy = new ReportDraftFilterPolicy();
    const previous: IReportFilter = {
      ...emptyFilter(),
      customerCodes: ["CUS-A"],
      projectCodes: ["PRJ-A"],
    };

    const next = policy.prune(previous, {
      ...previous,
      customerCodes: ["CUS-B"],
    }, snapshot);

    expect(next.customerCodes).toEqual(["CUS-B"]);
    expect(next.projectCodes).toEqual([]);
  });

  it("removes assignees outside a changed team selection", () => {
    const policy = new ReportDraftFilterPolicy();
    const previous: IReportFilter = {
      ...emptyFilter(),
      teamKeys: ["L1"],
      assigneeEmails: ["user-a@ctin.vn"],
    };

    const next = policy.prune(previous, {
      ...previous,
      teamKeys: ["L2"],
    }, snapshot);

    expect(next.teamKeys).toEqual(["L2"]);
    expect(next.assigneeEmails).toEqual([]);
  });
});

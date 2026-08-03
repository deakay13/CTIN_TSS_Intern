import type { IReportFilter, IReportQuery } from "../../../../src/features/reporting/domain/models/ReportQuery";
import type { IReportFilterOptionRepository, IReportFilterOptionSnapshot } from "../../../../src/features/reporting/domain/models/ReportFilterOptions";
import ReportFilterOptionService from "../../../../src/features/reporting/services/ReportFilterOptionService";
import ReportQueryService from "../../../../src/features/reporting/services/ReportQueryService";
import ReportSavedViewSerializer from "../../../../src/features/reporting/services/ReportSavedViewSerializer";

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

const query: IReportQuery = {
  dateRange: {
    fromInclusive: "2026-06-30T17:00:00.000Z",
    toExclusive: "2026-07-30T17:00:00.000Z",
    timeZone: "Asia/Ho_Chi_Minh",
  },
  scope: { all: true },
  filter: emptyFilter(),
};

const snapshot: IReportFilterOptionSnapshot = {
  regions: [
    { key: "North", label: "North", customerIds: [11] },
    { key: "South", label: "South", customerIds: [12] },
  ],
  customers: [
    { id: 11, key: "CUS-A", label: "Customer A", regionKey: "North" },
    { id: 12, key: "CUS-B", label: "Customer B", regionKey: "South" },
  ],
  projects: [
    { id: 21, key: "PRJ-A", label: "Project A", customerId: 11 },
    { id: 22, key: "PRJ-B", label: "Project B", customerId: 12 },
  ],
  teams: [
    { id: 31, key: "L1", label: "Team L1" },
    { id: 32, key: "L2", label: "Team L2" },
  ],
  assignees: [
    { id: 41, key: "a@ctin.vn", label: "A", teamIds: [31] },
    { id: 42, key: "b@ctin.vn", label: "B", teamIds: [32] },
  ],
  ticketTypes: [{ key: "Incident", label: "Incident" }],
  severities: [{ id: 51, key: "Critical", label: "Critical" }],
  statuses: [{ key: "Open", label: "Open" }],
  slaStatuses: [{ key: "Breached", label: "Breached" }],
};

const createSerializer = (): { serializer: ReportSavedViewSerializer; optionService: ReportFilterOptionService } => {
  const repository: IReportFilterOptionRepository = {
    load: jest.fn(),
    loadGroup: jest.fn(),
  };
  const optionService = new ReportFilterOptionService(repository);
  return {
    serializer: new ReportSavedViewSerializer(new ReportQueryService(), optionService),
    optionService,
  };
};

describe("ReportSavedViewSerializer", () => {
  it("persists only the normalized versioned filter envelope", () => {
    const { serializer } = createSerializer();

    const persisted = JSON.parse(serializer.serialize({
      ...query,
      filter: {
        ...query.filter,
        regionKeys: [" South ", "North", "South"],
        assigneeEmails: [" A@CTIN.VN "],
      },
    })) as Record<string, unknown>;

    expect(Object.keys(persisted)).toEqual(["schemaVersion", "dateRange", "filter"]);
    expect(persisted).toEqual({
      schemaVersion: 1,
      dateRange: query.dateRange,
      filter: {
        ...emptyFilter(),
        regionKeys: ["North", "South"],
        assigneeEmails: ["a@ctin.vn"],
      },
    });
    expect("scope" in persisted).toBe(false);
  });

  it.each([
    '{"schemaVersion":2}',
    '{"schemaVersion":1,"dateRange":{},"filter":{}} trailing',
    '{"schemaVersion":1,"scope":{"all":true},"dateRange":{"fromInclusive":"2026-06-30T17:00:00.000Z","toExclusive":"2026-07-30T17:00:00.000Z","timeZone":"Asia/Ho_Chi_Minh"},"filter":{"regionKeys":[],"customerCodes":[],"projectCodes":[],"teamKeys":[],"assigneeEmails":[],"ticketTypeKeys":[],"severityKeys":[],"statusKeys":[],"slaStatusKeys":[]}}',
    '{"schemaVersion":1,"dateRange":{"fromInclusive":"2026-06-30T17:00:00.000Z","toExclusive":"2026-07-30T17:00:00.000Z","timeZone":"UTC"},"filter":{"regionKeys":[],"customerCodes":[],"projectCodes":[],"teamKeys":[],"assigneeEmails":[],"ticketTypeKeys":[],"severityKeys":[],"statusKeys":[],"slaStatusKeys":[]}}',
    '{"schemaVersion":1,"dateRange":{"fromInclusive":"2026-06-30T17:00:00.000Z","toExclusive":"2026-07-30T17:00:00.000Z","timeZone":"Asia/Ho_Chi_Minh"},"filter":{"regionKeys":[1],"customerCodes":[],"projectCodes":[],"teamKeys":[],"assigneeEmails":[],"ticketTypeKeys":[],"severityKeys":[],"statusKeys":[],"slaStatusKeys":[]}}',
  ])("rejects an unsupported persisted value before resolving options", (value) => {
    const { serializer, optionService } = createSerializer();
    const resolve = jest.spyOn(optionService, "resolve");

    expect(() => serializer.restore(value, snapshot)).toThrow("INVALID_SAVED_VIEW");
    expect(resolve).not.toHaveBeenCalled();
  });

  it("restores only current options and removes children outside their current parents", () => {
    const { serializer } = createSerializer();
    const persisted = JSON.stringify({
      schemaVersion: 1,
      dateRange: query.dateRange,
      filter: {
        ...emptyFilter(),
        customerCodes: ["CUS-A", "STALE"],
        projectCodes: ["PRJ-A", "PRJ-B", "STALE"],
        teamKeys: ["L1", "STALE"],
        assigneeEmails: ["a@ctin.vn", "b@ctin.vn", "stale@ctin.vn"],
        ticketTypeKeys: ["Incident", "Unknown"],
        severityKeys: ["Critical"],
        statusKeys: ["Open", "Unknown"],
        slaStatusKeys: ["Breached"],
      },
    });

    expect(serializer.restore(persisted, snapshot)).toEqual({
      dateRange: query.dateRange,
      scope: { all: true },
      filter: {
        ...emptyFilter(),
        customerCodes: ["CUS-A"],
        projectCodes: ["PRJ-A"],
        teamKeys: ["L1"],
        assigneeEmails: ["a@ctin.vn"],
        ticketTypeKeys: ["Incident"],
        severityKeys: ["Critical"],
        statusKeys: ["Open"],
        slaStatusKeys: ["Breached"],
      },
    });
  });
});

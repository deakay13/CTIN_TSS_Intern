import type {
  IReportFilterOptionRepository,
  IReportFilterOptionSnapshot,
  ReportFilterOptionLoadGroup,
} from "../../../../src/features/reporting/domain/models/ReportFilterOptions";
import type { IReportFilter } from "../../../../src/features/reporting/domain/models/ReportQuery";
import ReportFilterOptionService from "../../../../src/features/reporting/services/ReportFilterOptionService";

const snapshot: IReportFilterOptionSnapshot = {
  regions: [{ key: "North", label: "Miền Bắc", customerIds: [11] }],
  customers: [{ id: 11, key: "CUS-A", label: "Khách A", regionKey: "North" }],
  projects: [{ id: 21, key: "PRJ-A", label: "Dự án A", customerId: 11 }],
  teams: [{ id: 31, key: "L1", label: "Đội L1" }],
  assignees: [{ id: 41, key: "user@ctin.vn", label: "Nguyễn Văn A", teamIds: [31] }],
  ticketTypes: [{ key: "Incident", label: "Incident" }, { key: "Service Request", label: "Service Request" }],
  severities: [{ id: 51, key: "Critical", label: "Critical" }],
  statuses: [{ key: "Closed", label: "Closed" }],
  slaStatuses: [{ key: "Breached", label: "Breached" }],
};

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

const createRepository = (): IReportFilterOptionRepository => ({
  load: jest.fn().mockResolvedValue(snapshot),
  loadGroup: jest.fn().mockImplementation(async (group: ReportFilterOptionLoadGroup) => {
    const groups = {
      customerHierarchy: {
        regions: snapshot.regions,
        customers: snapshot.customers,
        projects: snapshot.projects,
      },
      teamHierarchy: { teams: snapshot.teams, assignees: snapshot.assignees },
      ticketTypes: { ticketTypes: snapshot.ticketTypes },
      severities: { severities: snapshot.severities },
      statuses: { statuses: snapshot.statuses },
      slaStatuses: { slaStatuses: snapshot.slaStatuses },
    };
    return groups[group];
  }),
});

describe("ReportFilterOptionService", () => {
  it("loads the option snapshot from its repository", async () => {
    const repository = createRepository();
    const service = new ReportFilterOptionService(repository);
    const signal = {} as AbortSignal;

    await expect(service.load(signal)).resolves.toBe(snapshot);
    expect(repository.load).toHaveBeenCalledWith(signal);
  });

  it("settles source groups independently and sanitizes only the failed group", async () => {
    const repository = createRepository();
    const loadGroup = repository.loadGroup as jest.Mock;
    loadGroup.mockImplementation(async (group: ReportFilterOptionLoadGroup) => {
      if (group === "teamHierarchy") {
        throw new Error("SharePoint 500: confidential response body");
      }
      if (group === "statuses") return { statuses: snapshot.statuses };
      throw new Error(`Unexpected group: ${group}`);
    });
    const service = new ReportFilterOptionService(repository);
    const signal = {} as AbortSignal;

    await expect(service.loadSettled(
      ["teamHierarchy", "statuses"],
      signal,
    )).resolves.toEqual({
      options: { statuses: snapshot.statuses },
      errors: { teamHierarchy: "REPORT_FILTER_OPTION_SOURCE_INVALID" },
    });
    expect(loadGroup).toHaveBeenNthCalledWith(1, "teamHierarchy", signal);
    expect(loadGroup).toHaveBeenNthCalledWith(2, "statuses", signal);
  });

  it("preserves AbortError from a settled source-group load", async () => {
    const repository = createRepository();
    const abortError = new Error("Aborted");
    abortError.name = "AbortError";
    (repository.loadGroup as jest.Mock).mockRejectedValue(abortError);
    const service = new ReportFilterOptionService(repository);

    await expect(service.loadSettled(["statuses"]))
      .rejects.toBe(abortError);
  });

  it("resolves parent-constrained filters to frozen indexed values", () => {
    const service = new ReportFilterOptionService(createRepository());
    const resolved = service.resolve({
      ...emptyFilter,
      regionKeys: ["North"],
      customerCodes: ["CUS-A"],
      projectCodes: ["PRJ-A"],
      teamKeys: ["L1"],
      assigneeEmails: [" USER@CTIN.VN "],
      ticketTypeKeys: ["Service Request", "Incident"],
      severityKeys: ["Critical"],
      statusKeys: ["Closed"],
      slaStatusKeys: ["Breached"],
    }, snapshot);

    expect(resolved).toEqual({
      customerIds: [11],
      projectIds: [21],
      teamIds: [31],
      assigneeIds: [41],
      ticketTypes: ["Incident", "Service Request"],
      severityIds: [51],
      statuses: ["Closed"],
      slaStatuses: ["Breached"],
    });
    expect(Object.isFrozen(resolved)).toBe(true);
    expect(Object.values(resolved).every((values) => Object.isFrozen(values))).toBe(true);
  });

  it("rejects a Region and Customer selection with an empty effective intersection", () => {
    const service = new ReportFilterOptionService(createRepository());
    const constrainedSnapshot: IReportFilterOptionSnapshot = {
      ...snapshot,
      regions: [...snapshot.regions, { key: "South", label: "Miền Nam", customerIds: [12] }],
      customers: [...snapshot.customers, { id: 12, key: "CUS-B", label: "Khách B", regionKey: "South" }],
      projects: [...snapshot.projects, { id: 22, key: "PRJ-B", label: "Dự án B", customerId: 12 }],
      teams: [...snapshot.teams, { id: 32, key: "L2", label: "Đội L2" }],
      assignees: [...snapshot.assignees, { id: 42, key: "other@ctin.vn", label: "Nguyễn Văn B", teamIds: [32] }],
    };

    expect(() => service.resolve({
      ...emptyFilter,
      regionKeys: ["North"],
      customerCodes: ["CUS-B"],
    }, constrainedSnapshot)).toThrow("REPORT_FILTER_OPTION_INVALID");
  });

  it.each([
    ["Customer and Project", { customerCodes: ["CUS-A"], projectCodes: ["PRJ-B"] }],
    ["Team and Assignee", { teamKeys: ["L1"], assigneeEmails: ["other@ctin.vn"] }],
  ] as const)("rejects a %s selection with an empty effective intersection", (_caseName, selectedFilter) => {
    const service = new ReportFilterOptionService(createRepository());
    const constrainedSnapshot: IReportFilterOptionSnapshot = {
      ...snapshot,
      regions: [...snapshot.regions, { key: "South", label: "South", customerIds: [12] }],
      customers: [...snapshot.customers, { id: 12, key: "CUS-B", label: "Customer B", regionKey: "South" }],
      projects: [...snapshot.projects, { id: 22, key: "PRJ-B", label: "Project B", customerId: 12 }],
      teams: [...snapshot.teams, { id: 32, key: "L2", label: "Team L2" }],
      assignees: [...snapshot.assignees, {
        id: 42, key: "other@ctin.vn", label: "Other user", teamIds: [32],
      }],
    };

    expect(() => service.resolve({
      ...emptyFilter,
      ...selectedFilter,
    }, constrainedSnapshot)).toThrow("REPORT_FILTER_OPTION_INVALID");
  });

  it("allows empty and one-sided parent-child selections", () => {
    const service = new ReportFilterOptionService(createRepository());

    expect(service.resolve(emptyFilter, snapshot)).toMatchObject({
      customerIds: [], projectIds: [], teamIds: [], assigneeIds: [],
    });
    expect(service.resolve({
      ...emptyFilter,
      regionKeys: ["North"],
      teamKeys: ["L1"],
    }, snapshot)).toMatchObject({
      customerIds: [11], projectIds: [], teamIds: [31], assigneeIds: [],
    });
    expect(service.resolve({
      ...emptyFilter,
      projectCodes: ["PRJ-A"],
      assigneeEmails: ["user@ctin.vn"],
    }, snapshot)).toMatchObject({
      customerIds: [], projectIds: [21], teamIds: [], assigneeIds: [41],
    });
  });

  it("rejects unknown option keys", () => {
    const service = new ReportFilterOptionService(createRepository());

    expect(() => service.resolve({
      ...emptyFilter,
      ticketTypeKeys: ["Unknown"],
    }, snapshot)).toThrow("REPORT_FILTER_OPTION_INVALID");
  });

  it("rejects case-mismatched non-email keys", () => {
    const service = new ReportFilterOptionService(createRepository());

    expect(() => service.resolve({
      ...emptyFilter,
      regionKeys: ["north"],
    }, snapshot)).toThrow("REPORT_FILTER_OPTION_INVALID");
  });

  it("rejects a malformed option snapshot as an invalid source", () => {
    const service = new ReportFilterOptionService(createRepository());

    expect(() => service.resolve(emptyFilter, {
      ...snapshot,
      customers: [{ ...snapshot.customers[0], regionKey: "Unknown" }],
    })).toThrow("REPORT_FILTER_OPTION_SOURCE_INVALID");
  });

  it("rejects sparse option-source arrays with the stable source code", () => {
    const service = new ReportFilterOptionService(createRepository());
    const sparseTicketTypes = new Array(1) as unknown as IReportFilterOptionSnapshot["ticketTypes"];

    expect(() => service.resolve(emptyFilter, {
      ...snapshot,
      ticketTypes: sparseTicketTypes,
    })).toThrow("REPORT_FILTER_OPTION_SOURCE_INVALID");
  });

  it("rejects sparse filter arrays with the stable invalid code", () => {
    const service = new ReportFilterOptionService(createRepository());
    const sparseStatusKeys = new Array(1) as unknown as IReportFilter["statusKeys"];

    expect(() => service.resolve({
      ...emptyFilter,
      statusKeys: sparseStatusKeys,
    }, snapshot)).toThrow("REPORT_FILTER_OPTION_INVALID");
  });
});

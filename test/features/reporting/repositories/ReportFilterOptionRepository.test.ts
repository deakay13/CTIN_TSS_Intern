import { runInThisContext } from "vm";

import ListRepository from "../../../../src/core/repositories/ListRepository";
import type {
  IReportFilterOptionLoadGroupMap,
  ReportFilterOptionLoadGroup,
} from "../../../../src/features/reporting/domain/models/ReportFilterOptions";
import ReportFilterOptionRepository from "../../../../src/features/reporting/repositories/ReportFilterOptionRepository";

jest.mock("@microsoft/sp-http", () => ({
  SPHttpClient: { configurations: { v1: {} } },
}));

const NodeAbortController = runInThisContext(
  "AbortController",
) as typeof AbortController;

const NOW = new Date("2026-08-01T00:00:00.000Z");

const installEmptyFieldMetadata = (
  repository: ReportFilterOptionRepository,
): void => {
  const target = repository as unknown as Record<string, unknown>;
  target.sanitizeListTitle = (value: string) => value;
  target.fetchData = jest.fn().mockResolvedValue({
    value: [{ Choices: { results: [] }, TypeAsString: "Choice" }],
  });
  target.extractCollection = (payload: { value: unknown[] }) => payload.value;
  Object.defineProperty(target, "webAbsoluteUrl", {
    configurable: true,
    value: "https://mock.sharepoint.com/sites/tss",
  });
};

describe("ReportFilterOptionRepository", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("loads bounded master-list pages, maps active current options, and never scans ticket items", async () => {
    const repository = new ReportFilterOptionRepository(
      {} as never,
      () => NOW,
    );
    const controller = new NodeAbortController();
    const getItems = jest.spyOn(repository, "getItems").mockImplementation(
      async (listTitle: string) => {
        if (listTitle === "TSS_Customers") {
          return {
            items: [
              { Id: 2, CustomerCode: "CUS-S", CustomerName: "Southern", Region: "South", IsActive: true },
              { Id: 1, CustomerCode: "CUS-N", CustomerName: "Northern", Region: "North", IsActive: 1 },
              { Id: 99, CustomerCode: "CUS-X", CustomerName: "Inactive", Region: "North", IsActive: false },
            ],
            nextLink: "customers-page-2",
          };
        }
        if (listTitle === "TSS_Projects") {
          return {
            items: [
              {
                Id: 10,
                ProjectCode: "PRJ-N",
                ProjectName: "Northern Project",
                CustomerId: { Id: 1 },
                Status: "Active",
                ServiceStartDate: "2026-08-01T00:00:00.000Z",
                ServiceEndDate: "2026-09-01T00:00:00.000Z",
              },
              {
                Id: 11,
                ProjectCode: "PRJ-ENDED",
                ProjectName: "Ended Project",
                CustomerIdId: 1,
                Status: "Active",
                ServiceStartDate: "2026-07-01T00:00:00.000Z",
                ServiceEndDate: "2026-08-01T00:00:00.000Z",
              },
              {
                Id: 12,
                ProjectCode: "PRJ-INACTIVE",
                ProjectName: "Inactive Project",
                CustomerIdId: 1,
                Status: "Inactive",
                ServiceStartDate: "2026-07-01T00:00:00.000Z",
                ServiceEndDate: "2026-09-01T00:00:00.000Z",
              },
            ],
          };
        }
        if (listTitle === "TSS_SupportTeams") {
          return {
            items: [
              { Id: 8, TeamCode: "TEAM-S", TeamName: "South Team", IsActive: true },
              { Id: 7, TeamCode: "TEAM-N", TeamName: "North Team", IsActive: 1 },
              { Id: 98, TeamCode: "TEAM-X", TeamName: "Inactive Team", IsActive: false },
            ],
          };
        }
        if (listTitle === "TSS_TeamMembers") {
          return {
            items: [
              {
                Id: 100,
                Title: "Nguyễn Văn An",
                TeamId: { Id: 7 },
                EmployeeId: { Id: 42, EMail: " An@Example.COM ", Title: "Nguyen Van An" },
              },
              {
                Id: 101,
                Title: "Nguyễn Văn An",
                TeamIdId: 8,
                EmployeeIdId: 42,
                EmployeeId: { Id: 42, EMail: "an@example.com", Title: "Nguyen Van An" },
              },
              {
                Id: 102,
                Title: "",
                TeamIdId: 8,
                EmployeeId: { Id: 43, EMail: "BAO@EXAMPLE.COM", Title: "Tran Bao" },
              },
              {
                Id: 103,
                Title: "Ignored Inactive Membership",
                TeamIdId: 98,
                EmployeeId: { Id: 44, EMail: "ignored@example.com", Title: "Ignored" },
              },
            ],
          };
        }
        if (listTitle === "TSS_Severity") {
          return {
            items: [
              { Id: 3, SeverityCode: "MINOR", Level: "Minor" },
              { Id: 1, SeverityCode: "CRITICAL", Level: "Critical" },
            ],
          };
        }
        throw new Error(`Unexpected item read: ${listTitle}`);
      },
    );
    const getItemsByUrl = jest.spyOn(repository, "getItemsByUrl")
      .mockResolvedValueOnce({
        items: [
          { Id: 3, CustomerCode: "CUS-C", CustomerName: "Central", Region: "Central", IsActive: true },
        ],
        nextLink: "customers-page-3",
      })
      .mockResolvedValueOnce({
        items: [
          { Id: 3, CustomerCode: "CUS-C", CustomerName: "Central", Region: "Central", IsActive: true },
        ],
      });
    const getFieldChoices = jest.spyOn(repository, "getFieldChoices")
      .mockImplementation(async (listTitle: string, fieldName: string) => {
        const choices: Record<string, string[]> = {
          "TSS_Tickets.TicketType": ["Service Request", "Software", "Incident", "Incident"],
          "TSS_Tickets.Status": ["PendingApproval", "InProgress"],
          "TSS_TicketSLA.SlaStatus": ["Breached", "On Track"],
        };
        return choices[`${listTitle}.${fieldName}`] ?? [];
      });

    const snapshot = await repository.load(controller.signal);

    expect(getItems).toHaveBeenCalledWith("TSS_Customers", expect.objectContaining({
      select: ["Id", "CustomerCode", "CustomerName", "Region", "IsActive"],
      filter: "IsActive eq 1",
      orderBy: [{ field: "Id", ascending: true }],
      top: 500,
    }), controller.signal);
    expect(getItems).toHaveBeenCalledWith("TSS_Projects", expect.objectContaining({
      select: [
        "Id", "ProjectCode", "ProjectName", "CustomerId/Id", "Status",
        "ServiceStartDate", "ServiceEndDate",
      ],
      expand: ["CustomerId"],
      orderBy: [{ field: "Id", ascending: true }],
      top: 500,
    }), controller.signal);
    expect(getItems).toHaveBeenCalledWith("TSS_SupportTeams", expect.objectContaining({
      select: ["Id", "TeamCode", "TeamName", "IsActive"],
      filter: "IsActive eq 1",
      orderBy: [{ field: "Id", ascending: true }],
      top: 500,
    }), controller.signal);
    expect(getItems).toHaveBeenCalledWith("TSS_TeamMembers", expect.objectContaining({
      select: [
        "Id", "Title", "TeamId/Id", "EmployeeId/Id", "EmployeeId/EMail", "EmployeeId/Title",
      ],
      expand: ["TeamId", "EmployeeId"],
      orderBy: [{ field: "Id", ascending: true }],
      top: 500,
    }), controller.signal);
    expect(getItems).toHaveBeenCalledWith("TSS_Severity", expect.objectContaining({
      select: ["Id", "SeverityCode", "Level"],
      orderBy: [{ field: "Id", ascending: true }],
      top: 500,
    }), controller.signal);
    expect(getItemsByUrl).toHaveBeenNthCalledWith(1, "customers-page-2", controller.signal);
    expect(getItemsByUrl).toHaveBeenNthCalledWith(2, "customers-page-3", controller.signal);
    expect(getFieldChoices).toHaveBeenCalledWith("TSS_Tickets", "TicketType");
    expect(getFieldChoices).toHaveBeenCalledWith("TSS_Tickets", "Status");
    expect(getFieldChoices).toHaveBeenCalledWith("TSS_TicketSLA", "SlaStatus");
    expect(getItems.mock.calls.some(([listTitle]) => listTitle === "TSS_Tickets")).toBe(false);
    expect(snapshot).toEqual({
      regions: [
        { key: "Central", label: "Central", customerIds: [3] },
        { key: "North", label: "North", customerIds: [1] },
        { key: "South", label: "South", customerIds: [2] },
      ],
      customers: [
        { key: "CUS-C", label: "Central", id: 3, regionKey: "Central" },
        { key: "CUS-N", label: "Northern", id: 1, regionKey: "North" },
        { key: "CUS-S", label: "Southern", id: 2, regionKey: "South" },
      ],
      projects: [
        { key: "PRJ-N", label: "Northern Project", id: 10, customerId: 1 },
      ],
      teams: [
        { key: "TEAM-N", label: "North Team", id: 7 },
        { key: "TEAM-S", label: "South Team", id: 8 },
      ],
      assignees: [
        { key: "an@example.com", label: "Nguyễn Văn An", id: 42, teamIds: [7, 8] },
        { key: "bao@example.com", label: "Tran Bao", id: 43, teamIds: [8] },
      ],
      ticketTypes: [
        { key: "Incident", label: "Sự cố" },
        { key: "Service Request", label: "Dịch vụ" },
        { key: "Software", label: "Phần mềm" },
      ],
      severities: [
        { key: "CRITICAL", label: "Critical", id: 1 },
        { key: "MINOR", label: "Minor", id: 3 },
      ],
      statuses: [
        { key: "In Progress", label: "In Progress" },
        { key: "Pending Approval", label: "Pending Approval" },
      ],
      slaStatuses: [
        { key: "Breached", label: "Breached" },
        { key: "On Track", label: "On Track" },
      ],
    });
  });

  it("loads only the requested team hierarchy source group", async () => {
    const repository = new ReportFilterOptionRepository({} as never, () => NOW);
    const getItems = jest.spyOn(repository, "getItems").mockImplementation(
      async (listTitle: string) => {
        if (listTitle === "TSS_SupportTeams") {
          return { items: [{ Id: 7, TeamCode: "TEAM-N", TeamName: "North Team", IsActive: true }] };
        }
        if (listTitle === "TSS_TeamMembers") {
          return { items: [{
            Id: 100,
            Title: "Nguyen Van An",
            TeamId: { Id: 7 },
            EmployeeId: { Id: 42, EMail: "an@example.com", Title: "Nguyen Van An" },
          }] };
        }
        throw new Error(`Unexpected item read: ${listTitle}`);
      },
    );
    const getFieldChoices = jest.spyOn(repository, "getFieldChoices");

    await expect(repository.loadGroup("teamHierarchy")).resolves.toEqual({
      teams: [{ key: "TEAM-N", label: "North Team", id: 7 }],
      assignees: [{
        key: "an@example.com", label: "Nguyen Van An", id: 42, teamIds: [7],
      }],
    });

    expect(getItems.mock.calls.map(([listTitle]) => listTitle)).toEqual([
      "TSS_SupportTeams",
      "TSS_TeamMembers",
    ]);
    expect(getFieldChoices).not.toHaveBeenCalled();
  });

  it("keeps the full snapshot load fail-closed when one source group fails", async () => {
    const repository = new ReportFilterOptionRepository({} as never, () => NOW);
    const sourceFailure = new Error("REPORT_FILTER_OPTION_SOURCE_INVALID");
    jest.spyOn(repository, "loadGroup").mockImplementation((async (
      group: ReportFilterOptionLoadGroup,
    ) => {
      if (group === "statuses") throw sourceFailure;
      const emptyGroups: Omit<IReportFilterOptionLoadGroupMap, "statuses"> = {
        customerHierarchy: { regions: [], customers: [], projects: [] },
        teamHierarchy: { teams: [], assignees: [] },
        ticketTypes: { ticketTypes: [] },
        severities: { severities: [] },
        slaStatuses: { slaStatuses: [] },
      };
      return emptyGroups[group];
    }) as ReportFilterOptionRepository["loadGroup"]);

    await expect(repository.load()).rejects.toBe(sourceFailure);
  });

  it("fails closed when a required master-list field is malformed", async () => {
    const repository = new ReportFilterOptionRepository({} as never, () => NOW);
    jest.spyOn(repository, "getItems").mockImplementation(async (listTitle: string) => {
      if (listTitle === "TSS_Customers") {
        return { items: [{ Id: 1, CustomerName: "Missing code", Region: "North", IsActive: true }] };
      }
      return { items: [] };
    });
    jest.spyOn(repository, "getFieldChoices").mockImplementation(
      async (_listTitle: string, fieldName: string) => fieldName === "TicketType"
        ? ["Incident", "Software", "Service Request"]
        : fieldName === "Status"
          ? ["Assigned"]
          : ["Valid"],
    );

    await expect(repository.load()).rejects.toThrow("REPORT_FILTER_OPTION_SOURCE_INVALID");
  });

  it("rejects TicketType metadata outside the verified tenant value set", async () => {
    const repository = new ReportFilterOptionRepository({} as never, () => NOW);
    jest.spyOn(repository, "getItems").mockResolvedValue({ items: [] });
    jest.spyOn(repository, "getFieldChoices").mockImplementation(
      async (_listTitle: string, fieldName: string) => fieldName === "TicketType"
        ? ["Incident", "Software", "Service Request", "Problem"]
        : ["Valid"],
    );

    await expect(repository.load()).rejects.toThrow("REPORT_FILTER_OPTION_SOURCE_INVALID");
  });

  it("rejects whitespace-padded TicketType metadata before whitelist matching", async () => {
    const repository = new ReportFilterOptionRepository({} as never, () => NOW);
    jest.spyOn(repository, "getItems").mockResolvedValue({ items: [] });
    jest.spyOn(repository, "getFieldChoices").mockImplementation(
      async (_listTitle: string, fieldName: string) => fieldName === "TicketType"
        ? [" Incident ", "Software", "Service Request"]
        : ["Valid"],
    );

    await expect(repository.load()).rejects.toThrow("REPORT_FILTER_OPTION_SOURCE_INVALID");
  });

  it("blocks real empty-metadata fallbacks from scanning Ticket and Ticket SLA items", async () => {
    const repository = new ReportFilterOptionRepository({} as never, () => NOW);
    installEmptyFieldMetadata(repository);
    const getItems = jest.spyOn(repository, "getItems");
    const getFieldChoices = ListRepository.prototype.getFieldChoices;

    await expect(getFieldChoices.call(repository, "TSS_Tickets", "TicketType"))
      .rejects.toThrow("REPORT_FILTER_OPTION_SOURCE_INVALID");
    await expect(getFieldChoices.call(repository, "TSS_TicketSLA", "SlaStatus"))
      .rejects.toThrow("REPORT_FILTER_OPTION_SOURCE_INVALID");
    expect(getItems).not.toHaveBeenCalled();
  });

  it("loads fresh Choice metadata on every snapshot without clearing unrelated cache entries", async () => {
    const repository = new ReportFilterOptionRepository({} as never, () => NOW);
    jest.spyOn(repository, "getItems").mockResolvedValue({ items: [] });
    const target = repository as unknown as {
      cache: Map<string, unknown>;
      fetchData: jest.Mock;
      extractCollection: (payload: { value: unknown[] }) => unknown[];
      getFieldChoices: (listTitle: string, fieldName: string) => Promise<string[]>;
      sanitizeListTitle: (value: string) => string;
      webAbsoluteUrl: string;
    };
    const calls: Record<string, number> = {};
    const choicesByField: Record<string, readonly (readonly string[])[]> = {
      TicketType: [
        ["Incident", "Software", "Service Request"],
        ["Incident", "Software", "Service Request"],
      ],
      Status: [["Assigned"], ["Closed"]],
      SlaStatus: [["On Track"], ["Breached"]],
    };
    target.cache.set("unrelated", "preserved");
    target.sanitizeListTitle = (value: string) => value;
    target.getFieldChoices = (listTitle: string, fieldName: string) =>
      ListRepository.prototype.getFieldChoices.call(repository, listTitle, fieldName);
    target.fetchData = jest.fn().mockImplementation(async (endpoint: string) => {
      const fieldName = Object.keys(choicesByField).find((field) =>
        endpoint.indexOf(`InternalName eq '${field}'`) >= 0);
      if (!fieldName) throw new Error(`Unexpected metadata endpoint: ${endpoint}`);
      const callIndex = calls[fieldName] ?? 0;
      calls[fieldName] = callIndex + 1;
      const versions = choicesByField[fieldName];
      return {
        value: [{
          Choices: { results: versions[Math.min(callIndex, versions.length - 1)] },
          TypeAsString: "Choice",
        }],
      };
    });
    target.extractCollection = (payload) => payload.value;
    Object.defineProperty(target, "webAbsoluteUrl", {
      configurable: true,
      value: "https://mock.sharepoint.com/sites/tss",
    });

    const first = await repository.load();
    const second = await repository.load();

    expect(first.statuses).toEqual([{ key: "Assigned", label: "Assigned" }]);
    expect(first.slaStatuses).toEqual([{ key: "On Track", label: "On Track" }]);
    expect(second.statuses).toEqual([{ key: "Closed", label: "Closed" }]);
    expect(second.slaStatuses).toEqual([{ key: "Breached", label: "Breached" }]);
    expect(target.fetchData).toHaveBeenCalledTimes(6);
    expect(target.cache.get("unrelated")).toBe("preserved");
  });

  it("excludes an active project whose service window starts after the injected clock", async () => {
    const repository = new ReportFilterOptionRepository({} as never, () => NOW);
    jest.spyOn(repository, "getItems").mockImplementation(async (listTitle: string) => {
      if (listTitle === "TSS_Customers") {
        return {
          items: [
            { Id: 1, CustomerCode: "CUS-N", CustomerName: "Northern", Region: "North", IsActive: true },
          ],
        };
      }
      if (listTitle === "TSS_Projects") {
        return {
          items: [{
            Id: 10,
            ProjectCode: "PRJ-FUTURE",
            ProjectName: "Future Project",
            CustomerId: { Id: 1 },
            Status: "Active",
            ServiceStartDate: "2026-08-01T00:00:00.001Z",
            ServiceEndDate: "2026-09-01T00:00:00.000Z",
          }],
        };
      }
      return { items: [] };
    });
    jest.spyOn(repository, "getFieldChoices").mockImplementation(
      async (_listTitle: string, fieldName: string) => fieldName === "TicketType"
        ? ["Incident", "Software", "Service Request"]
        : fieldName === "Status"
          ? ["Assigned"]
          : ["Valid"],
    );

    const snapshot = await repository.load();

    expect(snapshot.projects).toEqual([]);
  });

  it.each([
    ["empty Status choices", "Status", []],
    ["blank SLA status choice", "SlaStatus", ["On Track", " "]],
  ])("fails closed for malformed choice metadata: %s", async (_case, malformedField, malformedChoices) => {
    const repository = new ReportFilterOptionRepository({} as never, () => NOW);
    jest.spyOn(repository, "getItems").mockResolvedValue({ items: [] });
    jest.spyOn(repository, "getFieldChoices").mockImplementation(
      async (_listTitle: string, fieldName: string) => fieldName === "TicketType"
        ? ["Incident", "Software", "Service Request"]
        : fieldName === malformedField
          ? malformedChoices
          : ["Valid"],
    );

    await expect(repository.load()).rejects.toThrow("REPORT_FILTER_OPTION_SOURCE_INVALID");
  });
});

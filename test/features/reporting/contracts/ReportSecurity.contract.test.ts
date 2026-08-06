import { fetchWithRetryAndTimeout } from "@core/helper/httpHelper";

import type {
  IReportFilterOptionRepository,
  IReportFilterOptionSnapshot,
  IResolvedReportFilter,
} from "../../../../src/features/reporting/domain/models/ReportFilterOptions";
import ReportDetailRequestPolicy from "../../../../src/features/reporting/domain/policies/ReportDetailRequestPolicy";
import ReportSavedViewPolicy from "../../../../src/features/reporting/domain/policies/ReportSavedViewPolicy";
import ReportTicketNavigationPolicy from "../../../../src/features/reporting/domain/policies/ReportTicketNavigationPolicy";
import SharePointReportDetailRepository from "../../../../src/features/reporting/repositories/SharePointReportDetailRepository";
import SharePointReportSavedViewRepository from "../../../../src/features/reporting/repositories/SharePointReportSavedViewRepository";
import type { IReportExportDatasetPort, IReportExportWriter } from "../../../../src/features/reporting/domain/models/ReportExport";
import type { IReportSavedViewRepository } from "../../../../src/features/reporting/repositories/interfaces/IReportSavedViewRepository";
import ReportExportService from "../../../../src/features/reporting/services/ReportExportService";
import ReportFilterOptionService from "../../../../src/features/reporting/services/ReportFilterOptionService";
import ReportQueryService from "../../../../src/features/reporting/services/ReportQueryService";
import ReportSavedViewSerializer from "../../../../src/features/reporting/services/ReportSavedViewSerializer";
import ReportSavedViewService from "../../../../src/features/reporting/services/ReportSavedViewService";
import ReportDetailReadService from "../../../../src/features/reporting/services/ReportDetailReadService";

import { reportContractFixtures } from "./helpers/reportContractFixtures";

jest.mock("@microsoft/sp-http", () => ({
  SPHttpClient: { configurations: { v1: {} } },
}));

jest.mock("@core/helper/httpHelper", () => ({
  fetchWithRetryAndTimeout: jest.fn(),
}));

const createSavedViewSerializer = (): ReportSavedViewSerializer => {
  const optionRepository: IReportFilterOptionRepository = {
    load: jest.fn(),
    loadGroup: jest.fn(),
  };
  return new ReportSavedViewSerializer(
    new ReportQueryService(),
    new ReportFilterOptionService(optionRepository),
  );
};

const createSavedViewRow = (): Record<string, unknown> => ({
  Id: 201,
  "@odata.etag": '"1"',
  ViewName: "North incidents",
  Owner: { Id: 42, EMail: "owner@example.com" },
  ReportType: "Dashboard",
  FilterJson: reportContractFixtures.savedViewRows[0].filterJson,
  SharedScope: null,
});

const createSavedViewServiceRepository = (): jest.Mocked<IReportSavedViewRepository> => ({
  listVisible: jest.fn().mockResolvedValue([]),
  findOwnerName: jest.fn().mockResolvedValue(undefined),
  create: jest.fn(),
  update: jest.fn(),
});

const createPolicySnapshot = (): IReportFilterOptionSnapshot => ({
  ...reportContractFixtures.optionSnapshot,
  customers: [
    ...reportContractFixtures.optionSnapshot.customers,
    { key: "CUS-OTHER", label: "Other", id: 2, regionKey: "South" },
  ],
  projects: [
    ...reportContractFixtures.optionSnapshot.projects,
    { key: "PRJ-OTHER", label: "Other Project", id: 20, customerId: 2 },
  ],
  teams: [
    ...reportContractFixtures.optionSnapshot.teams,
    { key: "TEAM-OTHER", label: "Other Team", id: 8 },
  ],
  assignees: [
    ...reportContractFixtures.optionSnapshot.assignees,
    { key: "other@example.com", label: "Other", id: 43, teamIds: [8] },
  ],
});

const resolvedFilter: IResolvedReportFilter = {
  customerIds: [],
  projectIds: [],
  teamIds: [],
  assigneeIds: [],
  ticketTypes: [],
  severityIds: [],
  statuses: [],
  slaStatuses: [],
};

describe("REP-4C current-scope security evidence", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("restores only current filter options and reconstructs the all scope", () => {
    const serializer = createSavedViewSerializer();
    const persisted = JSON.stringify({
      schemaVersion: 1,
      dateRange: reportContractFixtures.query.dateRange,
      filter: {
        ...reportContractFixtures.query.filter,
        projectCodes: ["PROJECT-FORGED"],
      },
    });

    expect(serializer.restore(persisted, reportContractFixtures.optionSnapshot)).toMatchObject({
      filter: { projectCodes: [] },
    });
  });

  it("rejects persisted FilterJson that attempts to restore a scope", () => {
    const serializer = createSavedViewSerializer();
    const injected = JSON.stringify({
      schemaVersion: 1,
      dateRange: reportContractFixtures.query.dateRange,
      filter: reportContractFixtures.query.filter,
      scope: { all: true },
    });

    expect(() => serializer.restore(injected, reportContractFixtures.optionSnapshot))
      .toThrow("INVALID_SAVED_VIEW");
  });

  it("drops forged project and assignee narrowing that are outside their current parents", () => {
    const sanitized = new ReportSavedViewPolicy().sanitizeFilter({
      ...reportContractFixtures.query.filter,
      customerCodes: ["CUS-N"],
      projectCodes: ["PRJ-OTHER"],
      teamKeys: ["TEAM-N"],
      assigneeEmails: ["other@example.com"],
    }, createPolicySnapshot());

    expect(sanitized).toMatchObject({
      customerCodes: ["CUS-N"],
      projectCodes: [],
      teamKeys: ["TEAM-N"],
      assigneeEmails: [],
    });
  });

  it.each([
    ["a denied share", { canShare: false, visibleSharedScopes: ["Support.Team.A"] }],
    ["an unknown SharedScope", { canShare: true, visibleSharedScopes: ["Support.Team.B"] }],
  ])("records unit policy rejection for %s without claiming mutation-boundary ordering", (_name, access) => {
    expect(() => new ReportSavedViewPolicy().assertCanSave({
      viewName: "North incidents",
      reportType: "Dashboard",
      query: reportContractFixtures.query,
      sharedScope: "Support.Team.A",
    }, {
      principalEmail: reportContractFixtures.access.email,
      ...access,
    })).toThrow("FORBIDDEN");
  });

  it("stops a non-owner Saved View update before the SharePoint mutation", async () => {
    const repository = new SharePointReportSavedViewRepository({} as never);
    jest.spyOn(repository, "getItemById").mockResolvedValue(createSavedViewRow());

    await expect(repository.update(201, '"1"', "other@example.com", {
      viewName: "North incidents",
      reportType: "Dashboard",
      filterJson: reportContractFixtures.savedViewRows[0].filterJson,
    })).rejects.toThrow("FORBIDDEN");

    expect(fetchWithRetryAndTimeout).not.toHaveBeenCalled();
  });

  it.each(["", 42])("rejects structurally invalid detail continuation %p before repository navigation", (nextLink) => {
    expect(() => new ReportDetailRequestPolicy().normalize({
      query: reportContractFixtures.query,
      population: { kind: "Metric", metric: "open" },
      page: { pageSize: 1, nextLink },
    })).toThrow("REPORT_DETAIL_REQUEST_INVALID");
  });

  it("rejects a malformed opaque continuation before reading the detail source", async () => {
    const source = { loadSourceData: jest.fn() };
    const repository = new ReportDetailReadService(
      new SharePointReportDetailRepository({} as never),
      source,
      { loadByTicketIds: jest.fn() },
    );

    await expect(repository.loadDrilldown({
      query: reportContractFixtures.query,
      resolvedFilter,
      population: { kind: "Metric", metric: "open" },
      page: { pageSize: 1, nextLink: "not-a-continuation" },
    })).rejects.toThrow("REPORT_DETAIL_CONTINUATION_INVALID");

    expect(source.loadSourceData).not.toHaveBeenCalled();
  });

  it("denies export preparation before count, load, or either writer", async () => {
    const dataset: jest.Mocked<IReportExportDatasetPort> = {
      count: jest.fn(),
      load: jest.fn(),
    };
    const csv: jest.Mocked<IReportExportWriter> = { write: jest.fn() };
    const xlsx: jest.Mocked<IReportExportWriter> = { write: jest.fn() };
    const service = new ReportExportService(
      dataset,
      csv,
      xlsx,
      jest.fn().mockRejectedValue(new Error("FORBIDDEN")),
      200,
    );

    await expect(service.prepare({
      reportType: "Dashboard",
      query: reportContractFixtures.query,
      format: "csv",
    })).rejects.toThrow("FORBIDDEN");

    expect(dataset.count).not.toHaveBeenCalled();
    expect(dataset.load).not.toHaveBeenCalled();
    expect(csv.write).not.toHaveBeenCalled();
    expect(xlsx.write).not.toHaveBeenCalled();
  });

  it.each(["create", "update"] as const)(
    "denies an unauthorized Saved View share before repository %s",
    async (operation) => {
      const repository = createSavedViewServiceRepository();
      const service = new ReportSavedViewService(repository, createSavedViewSerializer());
      const access = {
        principalEmail: reportContractFixtures.access.email,
        canShare: false,
        visibleSharedScopes: ["Support.Team.A"],
      };
      const draft = {
        viewName: "North incidents",
        reportType: "Dashboard" as const,
        query: reportContractFixtures.query,
        sharedScope: "Support.Team.A",
      };

      const result = operation === "create"
        ? service.create(access, draft)
        : service.update(access, {
          id: 201,
          etag: '"1"',
          viewName: "North incidents",
          ownerEmail: reportContractFixtures.access.email,
          reportType: "Dashboard",
          filterJson: reportContractFixtures.savedViewRows[0].filterJson,
        }, draft);

      await expect(result).rejects.toThrow("FORBIDDEN");
      expect(repository.findOwnerName).not.toHaveBeenCalled();
      expect(repository.create).not.toHaveBeenCalled();
      expect(repository.update).not.toHaveBeenCalled();
    },
  );

  it.each([
    [17, "/tickets/17"],
    [0, undefined],
    [-1, undefined],
    [1.5, undefined],
    [Number.NaN, undefined],
  ])("maps ticket identity %p to an identity-only route", (ticketId, expected) => {
    expect(new ReportTicketNavigationPolicy().path(ticketId)).toBe(expected);
  });
});

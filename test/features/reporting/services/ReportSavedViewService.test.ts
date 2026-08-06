import type { IReportFilterOptionSnapshot } from "../../../../src/features/reporting/domain/models/ReportFilterOptions";
import type {
  IReportSavedView,
  IReportSavedViewAccess,
  IReportSavedViewDraft,
} from "../../../../src/features/reporting/domain/models/ReportSavedView";
import type { IReportSavedViewRepository } from "../../../../src/features/reporting/repositories/interfaces/IReportSavedViewRepository";
import ReportQueryService from "../../../../src/features/reporting/services/ReportQueryService";
import ReportSavedViewSerializer from "../../../../src/features/reporting/services/ReportSavedViewSerializer";
import ReportFilterOptionService from "../../../../src/features/reporting/services/ReportFilterOptionService";
import ReportSavedViewService from "../../../../src/features/reporting/services/ReportSavedViewService";

const query = new ReportQueryService().createDefaultQuery(new Date("2026-08-01T10:00:00.000Z"));

const access: IReportSavedViewAccess = {
  principalEmail: "owner@ctin.vn",
  canShare: true,
  visibleSharedScopes: ["team:l1"],
};

const draft: IReportSavedViewDraft = {
  viewName: "Báo cáo tuần",
  reportType: "Dashboard",
  query,
};

const view: IReportSavedView = {
  id: 9,
  etag: '"2"',
  viewName: draft.viewName,
  ownerEmail: access.principalEmail,
  reportType: draft.reportType,
  filterJson: "{}",
};

const options: IReportFilterOptionSnapshot = {
  regions: [], customers: [], projects: [], teams: [], assignees: [], ticketTypes: [],
  severities: [], statuses: [], slaStatuses: [],
};

const createRepository = (): jest.Mocked<IReportSavedViewRepository> => ({
  listVisible: jest.fn().mockResolvedValue([]),
  findOwnerName: jest.fn().mockResolvedValue(undefined),
  create: jest.fn().mockResolvedValue(view),
  update: jest.fn().mockResolvedValue(view),
});

const createService = (repository = createRepository()): ReportSavedViewService => {
  const filterOptions = new ReportFilterOptionService({ load: jest.fn(), loadGroup: jest.fn() });
  return new ReportSavedViewService(
    repository,
    new ReportSavedViewSerializer(new ReportQueryService(), filterOptions),
  );
};

describe("ReportSavedViewService", () => {
  it("checks duplicate owner name before create", async () => {
    const repository = createRepository();
    repository.findOwnerName.mockResolvedValue(view);

    await expect(createService(repository).create(access, draft)).rejects.toThrow("SAVED_VIEW_NAME_EXISTS");

    expect(repository.create).not.toHaveBeenCalled();
  });

  it("denies an unauthorized share before any repository mutation or lookup", async () => {
    const repository = createRepository();

    await expect(createService(repository).create({ ...access, canShare: false }, {
      ...draft,
      sharedScope: "team:l1",
    })).rejects.toThrow("FORBIDDEN");

    expect(repository.findOwnerName).not.toHaveBeenCalled();
    expect(repository.create).not.toHaveBeenCalled();
  });

  it("denies a non-owner update before duplicate lookup or mutation", async () => {
    const repository = createRepository();

    await expect(createService(repository).update({ ...access, principalEmail: "other@ctin.vn" }, view, draft))
      .rejects.toThrow("FORBIDDEN");

    expect(repository.findOwnerName).not.toHaveBeenCalled();
    expect(repository.update).not.toHaveBeenCalled();
  });

  it("denies an unauthorized update share before duplicate lookup or mutation", async () => {
    const repository = createRepository();

    await expect(createService(repository).update({ ...access, canShare: false }, view, {
      ...draft,
      sharedScope: "team:l1",
    })).rejects.toThrow("FORBIDDEN");

    expect(repository.findOwnerName).not.toHaveBeenCalled();
    expect(repository.update).not.toHaveBeenCalled();
  });

  it("blocks an update when another owner view has the submitted name", async () => {
    const repository = createRepository();
    repository.findOwnerName.mockResolvedValue({ ...view, id: 10 });

    await expect(createService(repository).update(access, view, draft))
      .rejects.toThrow("SAVED_VIEW_NAME_EXISTS");

    expect(repository.update).not.toHaveBeenCalled();
  });

  it("preserves cancellation and maps an unexpected repository write error to a safe code", async () => {
    const repository = createRepository();
    const abortError = new Error("Aborted");
    abortError.name = "AbortError";
    repository.create.mockRejectedValueOnce(abortError).mockRejectedValueOnce(new Error("raw SharePoint body"));
    const service = createService(repository);

    await expect(service.create(access, draft)).rejects.toMatchObject({ name: "AbortError" });
    await expect(service.create(access, { ...draft, viewName: "Báo cáo tháng" }))
      .rejects.toThrow("SAVED_VIEW_WRITE_FAILED");
  });

  it("does not return a non-cooperative repository value after cancellation", async () => {
    let resolveList!: (views: readonly IReportSavedView[]) => void;
    const signal = { aborted: false } as { aborted: boolean } & AbortSignal;
    const repository = createRepository();
    repository.listVisible.mockImplementation(() => new Promise<readonly IReportSavedView[]>((resolve) => {
      resolveList = resolve;
    }));

    const operation = createService(repository).list(access, signal);
    // Node treats a rejection that occurs while the deferred repository settles as unhandled
    // until the assertion below is registered. Observe it immediately without changing the assertion.
    void operation.catch(() => undefined);
    await Promise.resolve();
    signal.aborted = true;
    resolveList([view]);

    await expect(operation).rejects.toMatchObject({ name: "AbortError" });
  });

  it("restores only against the current option snapshot", () => {
    const restored = createService().restore({ ...view, filterJson: JSON.stringify({
      schemaVersion: 1,
      dateRange: query.dateRange,
      filter: query.filter,
    }) }, options);

    expect(restored).toEqual(expect.objectContaining({ filter: query.filter }));
  });
});

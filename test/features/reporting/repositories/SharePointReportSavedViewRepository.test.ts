import { fetchWithRetryAndTimeout } from "@core/helper/httpHelper";

import SharePointReportSavedViewRepository from "../../../../src/features/reporting/repositories/SharePointReportSavedViewRepository";
import { access, view } from "../helpers/reportPhase3Fixtures";

jest.mock("@microsoft/sp-http", () => ({
  SPHttpClient: { configurations: { v1: {} } },
}));

jest.mock("@core/helper/httpHelper", () => ({
  fetchWithRetryAndTimeout: jest.fn(),
}));

const draft = {
  viewName: "Báo cáo tuần",
  reportType: "Dashboard" as const,
  filterJson: view.filterJson,
};

const savedViewRow: Record<string, unknown> = {
  Id: 9,
  "@odata.etag": '"2"',
  ViewName: "Báo cáo tuần",
  Owner: { Id: 42, EMail: "owner@ctin.vn" },
  ReportType: "Dashboard",
  FilterJson: view.filterJson,
  SharedScope: null,
};

describe("SharePointReportSavedViewRepository", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  const ensureOwner = (repository: SharePointReportSavedViewRepository): jest.Mock => {
    const ensureUser = jest.fn().mockResolvedValue(42);
    Object.defineProperty(repository, "ensureUser", {
      configurable: true,
      value: ensureUser,
    });
    return ensureUser;
  };

  it("lists every accessible page using only owner and approved shared-scope equality filters", async () => {
    const repository = new SharePointReportSavedViewRepository({} as never);
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({
      items: [savedViewRow], nextLink: "https://tenant/next-page",
    });
    const getItemsByUrl = jest.spyOn(repository, "getItemsByUrl").mockResolvedValue({
      items: [{ ...savedViewRow, Id: 10, ViewName: "Nhóm trực" }],
    });
    ensureOwner(repository);

    const result = await repository.listVisible({
      ...access,
      visibleSharedScopes: ["Support.Team.A"],
    });

    expect(result.map((item: { readonly id: number }) => item.id)).toEqual([9, 10]);
    expect(getItems).toHaveBeenCalledWith("TSS_ReportSavedViews", expect.objectContaining({
      select: ["Id", "@odata.etag", "ViewName", "Owner/EMail", "ReportType", "FilterJson", "SharedScope"],
      expand: ["Owner"],
      filter: "(OwnerId eq 42 or SharedScope eq 'Support.Team.A')",
      orderBy: [{ field: "ViewName", ascending: true }, { field: "Id", ascending: true }],
      top: 200,
    }), undefined);
    expect(getItemsByUrl).toHaveBeenCalledWith("https://tenant/next-page", undefined);
  });

  it("uses an owner-only filter when no shared scope is visible", async () => {
    const repository = new SharePointReportSavedViewRepository({} as never);
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({ items: [savedViewRow] });
    ensureOwner(repository);

    const result = await repository.listVisible(access);

    expect(result).toEqual([view]);
    expect(getItems).toHaveBeenCalledWith("TSS_ReportSavedViews", expect.objectContaining({
      filter: "OwnerId eq 42",
      top: 200,
    }), undefined);
  });

  it("rejects a repeated SharePoint continuation instead of looping", async () => {
    const repository = new SharePointReportSavedViewRepository({} as never);
    jest.spyOn(repository, "getItems").mockResolvedValue({
      items: [], nextLink: "https://tenant/repeated-page",
    });
    jest.spyOn(repository, "getItemsByUrl").mockResolvedValue({
      items: [], nextLink: "https://tenant/repeated-page",
    });
    ensureOwner(repository);

    await expect(repository.listVisible(access))
      .rejects.toThrow("SAVED_VIEW_CONTINUATION_REPEATED");
  });

  it("finds an owner view with an escaped exact-name query", async () => {
    const repository = new SharePointReportSavedViewRepository({} as never);
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({ items: [savedViewRow] });
    ensureOwner(repository);

    const result = await repository.findOwnerName("owner@ctin.vn", "Báo cáo 'tuần'");

    expect(result).toEqual(view);
    expect(getItems).toHaveBeenCalledWith("TSS_ReportSavedViews", expect.objectContaining({
      filter: "OwnerId eq 42 and ViewName eq 'Báo cáo ''tuần'''",
      orderBy: [{ field: "Id", ascending: true }],
      top: 2,
    }), undefined);
  });

  it("rejects a non-unique owner/name result", async () => {
    const repository = new SharePointReportSavedViewRepository({} as never);
    jest.spyOn(repository, "getItems").mockResolvedValue({
      items: [savedViewRow, { ...savedViewRow, Id: 10 }],
    });
    ensureOwner(repository);

    await expect(repository.findOwnerName("owner@ctin.vn", "Báo cáo tuần"))
      .rejects.toThrow("SAVED_VIEW_NAME_NOT_UNIQUE");
  });

  it("writes only the five approved business fields with the ensured Owner id", async () => {
    const repository = new SharePointReportSavedViewRepository({} as never);
    ensureOwner(repository);
    const addItem = jest.spyOn(repository, "addItem").mockResolvedValue({ Id: 9 } as never);
    jest.spyOn(repository, "getItemById").mockResolvedValue(savedViewRow);

    const result = await repository.create("owner@ctin.vn", draft);

    expect(result).toEqual(view);
    expect(addItem).toHaveBeenCalledWith("TSS_ReportSavedViews", {
      ViewName: "Báo cáo tuần",
      OwnerId: 42,
      ReportType: "Dashboard",
      FilterJson: draft.filterJson,
      SharedScope: null,
    });
  });

  it("rejects an unknown report type before a create mutation", async () => {
    const repository = new SharePointReportSavedViewRepository({} as never);
    const ensureUser = ensureOwner(repository);
    const addItem = jest.spyOn(repository, "addItem").mockResolvedValue({ Id: 9 } as never);
    jest.spyOn(repository, "getItemById").mockResolvedValue(savedViewRow);

    await expect(repository.create("owner@ctin.vn", {
      ...draft,
      reportType: "Unknown" as never,
    })).rejects.toThrow("SAVED_VIEW_REQUEST_INVALID");
    expect(ensureUser).not.toHaveBeenCalled();
    expect(addItem).not.toHaveBeenCalled();
  });

  it("stops before create readback when cancellation arrives during addItem", async () => {
    const repository = new SharePointReportSavedViewRepository({} as never);
    const mutableSignal = { aborted: false };
    ensureOwner(repository);
    jest.spyOn(repository, "addItem").mockImplementation(async () => {
      mutableSignal.aborted = true;
      return { Id: 9 } as never;
    });
    const getItemById = jest.spyOn(repository, "getItemById").mockResolvedValue(savedViewRow);

    await expect(repository.create(
      "owner@ctin.vn",
      draft,
      mutableSignal as AbortSignal,
    )).rejects.toMatchObject({ name: "AbortError" });
    expect(getItemById).not.toHaveBeenCalled();
  });

  it("refuses a non-owner update before sending a SharePoint mutation", async () => {
    const repository = new SharePointReportSavedViewRepository({} as never);
    jest.spyOn(repository, "getItemById").mockResolvedValue(savedViewRow);

    await expect(repository.update(9, '"2"', "other@ctin.vn", draft))
      .rejects.toThrow("FORBIDDEN");
    expect(fetchWithRetryAndTimeout).not.toHaveBeenCalled();
  });

  it("rejects a stale preflight ETag before sending a mutation", async () => {
    const repository = new SharePointReportSavedViewRepository({} as never);
    jest.spyOn(repository, "getItemById").mockResolvedValue(savedViewRow);

    await expect(repository.update(9, '"1"', "owner@ctin.vn", draft))
      .rejects.toThrow("SAVED_VIEW_CONFLICT");
    expect(fetchWithRetryAndTimeout).not.toHaveBeenCalled();
  });

  it("rejects an unknown report type before an update mutation", async () => {
    const repository = new SharePointReportSavedViewRepository({} as never);
    const getItemById = jest.spyOn(repository, "getItemById")
      .mockResolvedValueOnce(savedViewRow)
      .mockResolvedValueOnce({ ...savedViewRow, "@odata.etag": '"3"' });
    jest.spyOn(repository, "ensureListItemEntityType").mockResolvedValue("SP.Data.SavedView");
    (fetchWithRetryAndTimeout as jest.Mock).mockResolvedValue({ ok: true, status: 204 });

    await expect(repository.update(9, '"2"', "owner@ctin.vn", {
      ...draft,
      reportType: "Unknown" as never,
    })).rejects.toThrow("SAVED_VIEW_REQUEST_INVALID");
    expect(getItemById).not.toHaveBeenCalled();
    expect(fetchWithRetryAndTimeout).not.toHaveBeenCalled();
  });

  it("merges an owner update with the supplied ETag and returns a fresh projection", async () => {
    const repository = new SharePointReportSavedViewRepository({} as never);
    jest.spyOn(repository, "getItemById")
      .mockResolvedValueOnce(savedViewRow)
      .mockResolvedValueOnce({ ...savedViewRow, "@odata.etag": '"3"' });
    jest.spyOn(repository, "ensureListItemEntityType").mockResolvedValue("SP.Data.TSS_x005f_ReportSavedViewsListItem");
    (fetchWithRetryAndTimeout as jest.Mock).mockResolvedValue({ ok: true, status: 204 });

    const result = await repository.update(9, '"2"', "owner@ctin.vn", draft);

    expect(result.etag).toBe('"3"');
    expect(fetchWithRetryAndTimeout).toHaveBeenCalledWith(
      undefined,
      expect.stringContaining("items(9)"),
      "POST",
      expect.objectContaining({
        headers: expect.objectContaining({ "IF-MATCH": '"2"', "X-HTTP-Method": "MERGE" }),
        body: JSON.stringify({
          __metadata: { type: "SP.Data.TSS_x005f_ReportSavedViewsListItem" },
          ViewName: "Báo cáo tuần",
          ReportType: "Dashboard",
          FilterJson: draft.filterJson,
          SharedScope: null,
        }),
      }),
      undefined,
      undefined,
    );
  });

  it.each([409, 412])("maps a SharePoint %i update response to SAVED_VIEW_CONFLICT", async (status) => {
    const repository = new SharePointReportSavedViewRepository({} as never);
    jest.spyOn(repository, "getItemById").mockResolvedValue(savedViewRow);
    jest.spyOn(repository, "ensureListItemEntityType").mockResolvedValue("SP.Data.SavedView");
    (fetchWithRetryAndTimeout as jest.Mock).mockResolvedValue({ ok: false, status });

    await expect(repository.update(9, '"2"', "owner@ctin.vn", draft))
      .rejects.toThrow("SAVED_VIEW_CONFLICT");
  });

  it("sanitizes raw SharePoint read failures even when they mimic a public error prefix", async () => {
    const repository = new SharePointReportSavedViewRepository({} as never);
    jest.spyOn(repository, "getItems").mockRejectedValue(new Error("SAVED_VIEW_raw-body-secret"));
    ensureOwner(repository);

    await expect(repository.listVisible(access)).rejects.toEqual(new Error("SAVED_VIEW_READ_FAILED"));
  });

  it("sanitizes raw SharePoint write failures even when they mimic a public error prefix", async () => {
    const repository = new SharePointReportSavedViewRepository({} as never);
    jest.spyOn(repository, "getItemById").mockResolvedValue(savedViewRow);
    jest.spyOn(repository, "ensureListItemEntityType").mockResolvedValue("SP.Data.SavedView");
    (fetchWithRetryAndTimeout as jest.Mock).mockRejectedValue(new Error("SAVED_VIEW_raw-body-secret"));

    await expect(repository.update(9, '"2"', "owner@ctin.vn", draft))
      .rejects.toEqual(new Error("SAVED_VIEW_WRITE_FAILED"));
  });

  it("preserves AbortError for a pre-aborted visible-list read", async () => {
    const repository = new SharePointReportSavedViewRepository({} as never);
    const signal = { aborted: true } as AbortSignal;

    await expect(repository.listVisible(access, signal))
      .rejects.toMatchObject({ name: "AbortError" });
  });

  it("propagates the AbortSignal to supported SharePoint reads", async () => {
    const repository = new SharePointReportSavedViewRepository({} as never);
    const signal = { aborted: false } as AbortSignal;
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({ items: [savedViewRow] });
    ensureOwner(repository);

    const result = await repository.listVisible(access, signal);

    expect(result).toEqual([view]);
    expect(getItems).toHaveBeenCalledWith("TSS_ReportSavedViews", expect.any(Object), signal);
  });
});

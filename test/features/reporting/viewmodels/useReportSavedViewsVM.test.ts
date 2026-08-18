import * as React from "react";
import { act, create, type ReactTestRenderer } from "react-test-renderer";

import type { IReportFilterOptionSnapshot } from "../../../../src/features/reporting/domain/models/ReportFilterOptions";
import type { IReportQuery } from "../../../../src/features/reporting/domain/models/ReportQuery";
import type {
  IReportSavedView,
  IReportSavedViewAccess,
} from "../../../../src/features/reporting/domain/models/ReportSavedView";
import ReportQueryService from "../../../../src/features/reporting/services/ReportQueryService";
import {
  useReportSavedViewsVM,
  type IReportSavedViewsServices,
} from "../../../../src/features/reporting/viewmodels/useReportSavedViewsVM";
import { renderHook } from "../../../helpers/renderHook";

class TestAbortSignal {
  public aborted = false;
  private readonly listeners: Array<() => void> = [];

  public addEventListener(type: string, listener: () => void): void {
    if (type === "abort") this.listeners.push(listener);
  }

  public dispatchAbort(): void {
    this.aborted = true;
    this.listeners.forEach((listener) => listener());
  }
}

class TestAbortController {
  public readonly signal = new TestAbortSignal();

  public abort(): void {
    this.signal.dispatchAbort();
  }
}

if (typeof globalThis.AbortController === "undefined") {
  Object.assign(globalThis, {
    AbortController: TestAbortController,
    AbortSignal: TestAbortSignal,
  });
}

const query = new ReportQueryService().createDefaultQuery(new Date("2026-08-01T10:00:00.000Z"));
const access: IReportSavedViewAccess = {
  principalEmail: "owner@ctin.vn", canShare: true, visibleSharedScopes: ["team:l1"],
};
const options: IReportFilterOptionSnapshot = {
  regions: [], customers: [], projects: [], teams: [], assignees: [], ticketTypes: [],
  severities: [], statuses: [], slaStatuses: [],
};
const view: IReportSavedView = {
  id: 9, etag: '"2"', viewName: "Báo cáo tuần", ownerEmail: access.principalEmail,
  reportType: "Dashboard", filterJson: "{}",
};

const createServices = (): IReportSavedViewsServices => ({
  savedViews: {
    list: jest.fn().mockResolvedValue([view]),
    create: jest.fn().mockResolvedValue(view),
    update: jest.fn().mockResolvedValue(view),
    restore: jest.fn().mockReturnValue(query),
    delete: jest.fn().mockResolvedValue(undefined),
  },
});

const renderSavedViewsHook = async (
  services: IReportSavedViewsServices,
  onRestore = jest.fn(),
  customAccess = access,
) => renderHook(useReportSavedViewsVM, { services, access: customAccess, query, options, onRestore });

describe("useReportSavedViewsVM", () => {
  it("opens an empty draft when creating a saved view", async () => {
    const hook = await renderSavedViewsHook(createServices());

    act(() => { hook.getResult().beginCreate(); });

    expect(hook.getResult()).toMatchObject({
      isFormOpen: true,
      editingView: undefined,
      draft: { viewName: "", reportType: "Dashboard" },
    });
  });

  it("opens preview modal on open and restores query on applyView", async () => {
    const services = createServices();
    const onRestore = jest.fn();
    const hook = await renderSavedViewsHook(services, onRestore);

    act(() => { hook.getResult().open(view); });
    expect(hook.getResult().viewSummary).toEqual(view);
    expect(services.savedViews.restore).not.toHaveBeenCalled();
    expect(onRestore).not.toHaveBeenCalled();

    act(() => { hook.getResult().applyView(view); });
    expect(services.savedViews.restore).toHaveBeenCalledWith(view, options);
    expect(onRestore).toHaveBeenCalledWith(expect.objectContaining({ filter: query.filter }));
    expect(hook.getResult().viewSummary).toBeNull();
  });

  it("retains the submitted form after a save error and blocks a second submit", async () => {
    let rejectCreate!: (error: Error) => void;
    const pendingCreate = new Promise<IReportSavedView>((_resolve, reject) => { rejectCreate = reject; });
    const services = createServices();
    (services.savedViews.create as jest.Mock).mockReturnValue(pendingCreate);
    const hook = await renderSavedViewsHook(services);

    act(() => { hook.getResult().beginCreate(); });
    act(() => { hook.getResult().updateDraft({ viewName: "Bộ lọc trực ca" }); });
    let firstSave!: Promise<void>;
    await act(async () => {
      firstSave = hook.getResult().save();
      await Promise.resolve();
      await hook.getResult().save();
    });

    expect(services.savedViews.create).toHaveBeenCalledTimes(1);
    await act(async () => {
      rejectCreate(new Error("SAVED_VIEW_WRITE_FAILED"));
      await firstSave;
    });

    expect(hook.getResult()).toMatchObject({
      state: "ready",
      isSaving: false,
      error: "Không thể lưu bộ lọc. Vui lòng thử lại.",
      draft: expect.objectContaining({ viewName: "Bộ lọc trực ca" }),
    });
  });

  it("keeps save locked when the initial list load resolves during a save", async () => {
    let resolveList!: (views: readonly IReportSavedView[]) => void;
    let resolveCreate!: (saved: IReportSavedView) => void;
    const services = createServices();
    (services.savedViews.list as jest.Mock)
      .mockImplementationOnce(() => new Promise<readonly IReportSavedView[]>((resolve) => { resolveList = resolve; }))
      .mockResolvedValue([view]);
    (services.savedViews.create as jest.Mock)
      .mockImplementation(() => new Promise<IReportSavedView>((resolve) => { resolveCreate = resolve; }));
    const hook = await renderSavedViewsHook(services);

    act(() => { hook.getResult().beginCreate(); });
    act(() => { hook.getResult().updateDraft({ viewName: "Bộ lọc trực ca" }); });
    let firstSave!: Promise<void>;
    await act(async () => {
      firstSave = hook.getResult().save();
      await Promise.resolve();
      resolveList([view]);
      await Promise.resolve();
    });

    expect(hook.getResult()).toMatchObject({ state: "ready", isSaving: true });
    let secondSave!: Promise<void>;
    await act(async () => {
      secondSave = hook.getResult().save();
      await Promise.resolve();
    });
    expect(services.savedViews.create).toHaveBeenCalledTimes(1);

    await act(async () => {
      resolveCreate(view);
      await Promise.all([firstSave, secondSave]);
    });
  });

  it("recovers from an aborted save without clearing the draft", async () => {
    const abortError = new Error("Aborted");
    abortError.name = "AbortError";
    const services = createServices();
    (services.savedViews.create as jest.Mock).mockRejectedValue(abortError);
    const hook = await renderSavedViewsHook(services);

    act(() => { hook.getResult().beginCreate(); });
    act(() => { hook.getResult().updateDraft({ viewName: "Bộ lọc trực ca" }); });
    await act(async () => { await hook.getResult().save(); });

    expect(hook.getResult()).toMatchObject({
      state: "ready",
      isSaving: false,
      isFormOpen: true,
      draft: expect.objectContaining({ viewName: "Bộ lọc trực ca" }),
    });
    expect(hook.getResult().error).toBeUndefined();
  });

  it("maps allowlisted codes and arbitrary save failures to safe Vietnamese copy", async () => {
    const services = createServices();
    (services.savedViews.create as jest.Mock)
      .mockRejectedValueOnce(new Error("SAVED_VIEW_NAME_EXISTS"))
      .mockRejectedValueOnce(new Error("raw SharePoint response with secret"));
    const hook = await renderSavedViewsHook(services);

    act(() => { hook.getResult().beginCreate(); });
    await act(async () => { await hook.getResult().save(); });
    expect(hook.getResult().error).toBe("Tên bộ lọc đã tồn tại.");

    await act(async () => { await hook.getResult().save(); });
    expect(hook.getResult().error).toBe("Không thể lưu bộ lọc. Vui lòng thử lại.");
    expect(hook.getResult().error).not.toContain("secret");
  });

  it("does not expose an arbitrary restore or onRestore error", async () => {
    const services = createServices();
    const onRestore = jest.fn(() => { throw new Error("consumer secret"); });
    const hook = await renderSavedViewsHook(services, onRestore);

    act(() => { hook.getResult().applyView(view); });

    expect(hook.getResult().error).toBe("Không thể áp dụng bộ lọc đã lưu. Vui lòng thử lại.");
    expect(hook.getResult().error).not.toContain("secret");
  });

  it("retains a newer save error when the earlier list load resolves", async () => {
    let resolveList!: (views: readonly IReportSavedView[]) => void;
    let rejectCreate!: (error: Error) => void;
    const services = createServices();
    (services.savedViews.list as jest.Mock)
      .mockImplementation(() => new Promise<readonly IReportSavedView[]>((resolve) => { resolveList = resolve; }));
    (services.savedViews.create as jest.Mock)
      .mockImplementation(() => new Promise<IReportSavedView>((_resolve, reject) => { rejectCreate = reject; }));
    const hook = await renderSavedViewsHook(services);

    act(() => { hook.getResult().beginCreate(); });
    act(() => { hook.getResult().updateDraft({ viewName: "Bộ lọc trực ca" }); });
    let save!: Promise<void>;
    await act(async () => {
      save = hook.getResult().save();
      await Promise.resolve();
      rejectCreate(new Error("SAVED_VIEW_WRITE_FAILED"));
      await save;
    });
    expect(hook.getResult().error).toBe("Không thể lưu bộ lọc. Vui lòng thử lại.");

    await act(async () => {
      resolveList([view]);
      await Promise.resolve();
    });

    expect(hook.getResult()).toMatchObject({
      state: "ready",
      error: "Không thể lưu bộ lọc. Vui lòng thử lại.",
      isFormOpen: true,
      draft: expect.objectContaining({ viewName: "Bộ lọc trực ca" }),
    });
  });

  it("aborts the old principal load and publishes only the new service result after rerender", async () => {
    let oldSignal: AbortSignal | undefined;
    let resolveOld!: (views: readonly IReportSavedView[]) => void;
    const servicesA = createServices();
    (servicesA.savedViews.list as jest.Mock).mockImplementation((_access, signal) => {
      oldSignal = signal;
      return new Promise<readonly IReportSavedView[]>((resolve) => { resolveOld = resolve; });
    });
    const accessB: IReportSavedViewAccess = {
      principalEmail: "owner-b@ctin.vn",
      canShare: false,
      visibleSharedScopes: [],
    };
    const viewB: IReportSavedView = {
      ...view,
      id: 20,
      viewName: "Bộ lọc B",
      ownerEmail: accessB.principalEmail,
    };
    const servicesB = createServices();
    (servicesB.savedViews.list as jest.Mock).mockResolvedValue([viewB]);
    const onRestore = jest.fn();
    const hook = await renderSavedViewsHook(servicesA, onRestore);

    await hook.rerender({ services: servicesB, access: accessB, query, options, onRestore });

    expect(oldSignal?.aborted).toBe(true);
    expect(servicesB.savedViews.list).toHaveBeenCalledWith(accessB, expect.any(AbortSignal));
    expect(hook.getResult()).toMatchObject({
      state: "ready",
      principalEmail: accessB.principalEmail,
      views: [viewB],
    });

    await act(async () => {
      resolveOld([view]);
      await Promise.resolve();
    });
    expect(hook.getResult().views).toEqual([viewB]);
  });

  it.each([
    ["create", "resolve"],
    ["update", "reject"],
  ] as const)(
    "invalidates a pending A %s when it later %s and leaves B save ownership intact",
    async (operation, outcome) => {
      let oldSignal: AbortSignal | undefined;
      let resolveOld!: (saved: IReportSavedView) => void;
      let rejectOld!: (error: Error) => void;
      const pendingOld = new Promise<IReportSavedView>((resolve, reject) => {
        resolveOld = resolve;
        rejectOld = reject;
      });
      const servicesA = createServices();
      if (operation === "create") {
        (servicesA.savedViews.create as jest.Mock).mockImplementation((_access, _draft, signal) => {
          oldSignal = signal;
          return pendingOld;
        });
      } else {
        (servicesA.savedViews.update as jest.Mock).mockImplementation((_access, _view, _draft, signal) => {
          oldSignal = signal;
          return pendingOld;
        });
      }
      const onRestore = jest.fn();
      const hook = await renderSavedViewsHook(servicesA, onRestore);

      if (operation === "create") act(() => { hook.getResult().beginCreate(); });
      else act(() => { hook.getResult().beginEdit(view); });
      act(() => { hook.getResult().updateDraft({ viewName: "Bộ lọc A đang lưu" }); });
      let saveA!: Promise<void>;
      await act(async () => {
        saveA = hook.getResult().save();
        await Promise.resolve();
      });

      const accessB: IReportSavedViewAccess = {
        principalEmail: "owner-b@ctin.vn",
        canShare: false,
        visibleSharedScopes: [],
      };
      const viewB: IReportSavedView = {
        ...view,
        id: 20,
        viewName: "Bộ lọc B",
        ownerEmail: accessB.principalEmail,
      };
      let resolveB!: (saved: IReportSavedView) => void;
      const servicesB = createServices();
      (servicesB.savedViews.list as jest.Mock).mockResolvedValue([viewB]);
      (servicesB.savedViews.create as jest.Mock).mockImplementation(() =>
        new Promise<IReportSavedView>((resolve) => { resolveB = resolve; }));

      await hook.rerender({ services: servicesB, access: accessB, query, options, onRestore });

      expect(oldSignal?.aborted).toBe(true);
      expect(hook.getResult()).toMatchObject({
        principalEmail: accessB.principalEmail,
        views: [viewB],
        isSaving: false,
        isFormOpen: false,
        editingView: undefined,
        error: undefined,
        draft: { viewName: "", reportType: "Dashboard" },
      });

      act(() => { hook.getResult().beginCreate(); });
      act(() => { hook.getResult().updateDraft({ viewName: "Bộ lọc B đang lưu" }); });
      let saveB!: Promise<void>;
      await act(async () => {
        saveB = hook.getResult().save();
        await Promise.resolve();
      });
      expect(servicesB.savedViews.create).toHaveBeenCalledTimes(1);

      await act(async () => {
        if (outcome === "resolve") resolveOld(view);
        else rejectOld(new Error("SAVED_VIEW_WRITE_FAILED"));
        await saveA;
      });

      expect(hook.getResult()).toMatchObject({
        principalEmail: accessB.principalEmail,
        isSaving: true,
        isFormOpen: true,
        error: undefined,
        draft: expect.objectContaining({ viewName: "Bộ lọc B đang lưu" }),
      });
      expect(servicesB.savedViews.list).toHaveBeenCalledTimes(1);

      await act(async () => {
        resolveB(viewB);
        await saveB;
      });
      expect(hook.getResult()).toMatchObject({
        principalEmail: accessB.principalEmail,
        isSaving: false,
        isFormOpen: false,
        views: [viewB],
      });
    },
  );

  it("invalidates A save and masks A state at the synchronous B commit boundary", async () => {
    let oldSignal: AbortSignal | undefined;
    let rejectOld!: (error: Error) => void;
    const servicesA = createServices();
    (servicesA.savedViews.create as jest.Mock).mockImplementation((_access, _draft, signal) => {
      oldSignal = signal;
      return new Promise<IReportSavedView>((_resolve, reject) => { rejectOld = reject; });
    });
    const accessB: IReportSavedViewAccess = {
      principalEmail: "owner-b@ctin.vn",
      canShare: false,
      visibleSharedScopes: [],
    };
    const servicesB = createServices();
    (servicesB.savedViews.list as jest.Mock).mockReturnValue(new Promise(() => undefined));
    const onRestore = jest.fn();
    type HookProps = Parameters<typeof useReportSavedViewsVM>[0];
    let result!: ReturnType<typeof useReportSavedViewsVM>;
    let renderer!: ReactTestRenderer;
    const TestComponent = (props: HookProps): null => {
      result = useReportSavedViewsVM(props);
      return null;
    };

    await act(async () => {
      renderer = create(React.createElement(TestComponent, {
        services: servicesA, access, query, options, onRestore,
      }));
      await Promise.resolve();
    });
    act(() => { result.beginCreate(); });
    act(() => { result.updateDraft({ viewName: "Bộ lọc A đang lưu" }); });
    let saveA!: Promise<void>;
    await act(async () => {
      saveA = result.save();
      await Promise.resolve();
    });
    expect(result).toMatchObject({
      principalEmail: access.principalEmail,
      views: [view],
      isSaving: true,
      isFormOpen: true,
      draft: expect.objectContaining({ viewName: "Bộ lọc A đang lưu" }),
    });

    renderer.update(React.createElement(TestComponent, {
      services: servicesB, access: accessB, query, options, onRestore,
    }));

    expect(oldSignal?.aborted).toBe(true);
    expect(result).toMatchObject({
      state: "loading",
      principalEmail: accessB.principalEmail,
      views: [],
      isSaving: false,
      isFormOpen: false,
      editingView: undefined,
      error: undefined,
      draft: { viewName: "", reportType: "Dashboard" },
    });

    rejectOld(new Error("SAVED_VIEW_WRITE_FAILED"));
    await saveA;
    expect(result).toMatchObject({
      principalEmail: accessB.principalEmail,
      views: [],
      isSaving: false,
      isFormOpen: false,
      error: undefined,
      draft: { viewName: "", reportType: "Dashboard" },
    });
    renderer.unmount();
  });

  it("aborts a stale visible-list load before accepting the next load", async () => {
    let firstSignal: AbortSignal | undefined;
    let resolveFirst!: (views: readonly IReportSavedView[]) => void;
    const services = createServices();
    (services.savedViews.list as jest.Mock)
      .mockImplementationOnce((_access, signal) => {
        firstSignal = signal;
        return new Promise<readonly IReportSavedView[]>((resolve) => { resolveFirst = resolve; });
      })
      .mockResolvedValueOnce([]);
    const hook = await renderSavedViewsHook(services);

    await act(async () => { await hook.getResult().reload(); });
    await act(async () => { resolveFirst([view]); });

    expect(firstSignal?.aborted).toBe(true);
    expect(hook.getResult()).toMatchObject({ state: "empty", views: [] });
  });

  describe("sharedScopeOptions resolution", () => {
    it("11.1. uses runtime options when available", async () => {
      const customAccess: IReportSavedViewAccess = {
        principalEmail: "owner@ctin.vn",
        canShare: true,
        visibleSharedScopes: ["token1"],
        sharedScopeOptions: [
          { key: "token1", text: "Đội HTKT: TEAM_NORTH_L1 · Tập quyền TKT_TEAM_LEAD" }
        ]
      };
      const hook = await renderSavedViewsHook(createServices(), undefined, customAccess);
      expect(hook.getResult().sharedScopeOptions).toEqual([
        { key: "token1", text: "Đội HTKT: TEAM_NORTH_L1 · Tập quyền TKT_TEAM_LEAD" }
      ]);
    });

    it("11.2. generates a valid fallback for well-formed tokens", async () => {
      const customAccess: IReportSavedViewAccess = {
        principalEmail: "owner@ctin.vn",
        canShare: true,
        visibleSharedScopes: ["rep:v1:TKT_TEAM_LEAD:Team:hash"],
      };
      const hook = await renderSavedViewsHook(createServices(), undefined, customAccess);
      expect(hook.getResult().sharedScopeOptions).toEqual([
        { key: "rep:v1:TKT_TEAM_LEAD:Team:hash", text: "Đội HTKT · Tập quyền TKT_TEAM_LEAD" }
      ]);
    });

    it("11.3. generates generic fallback for unknown tokens", async () => {
      const customAccess: IReportSavedViewAccess = {
        principalEmail: "owner@ctin.vn",
        canShare: true,
        visibleSharedScopes: ["invalid-token-format"],
      };
      const hook = await renderSavedViewsHook(createServices(), undefined, customAccess);
      expect(hook.getResult().sharedScopeOptions).toEqual([
        { key: "invalid-token-format", text: "Phạm vi chia sẻ hiện có" }
      ]);
    });

    it("11.4. returns empty options when canShare is false", async () => {
      const customAccess: IReportSavedViewAccess = {
        principalEmail: "owner@ctin.vn",
        canShare: false,
        visibleSharedScopes: ["token1"],
        sharedScopeOptions: [
          { key: "token1", text: "Valid Option" }
        ]
      };
      const hook = await renderSavedViewsHook(createServices(), undefined, customAccess);
      expect(hook.getResult().sharedScopeOptions).toEqual([]);
    });

    it("11.5. updates options when access changes", async () => {
      const accessA: IReportSavedViewAccess = {
        principalEmail: "owner@ctin.vn",
        canShare: true,
        visibleSharedScopes: ["token1"],
        sharedScopeOptions: [{ key: "token1", text: "Label A" }]
      };
      const accessB: IReportSavedViewAccess = {
        principalEmail: "owner@ctin.vn",
        canShare: true,
        visibleSharedScopes: ["token1"],
        sharedScopeOptions: [{ key: "token1", text: "Label B" }]
      };
      const services = createServices();
      const hook = await renderHook(useReportSavedViewsVM, { services, access: accessA, query, options, onRestore: jest.fn() });
      expect(hook.getResult().sharedScopeOptions[0].text).toBe("Label A");

      await hook.rerender({ services, access: accessB, query, options, onRestore: jest.fn() });
      expect(hook.getResult().sharedScopeOptions[0].text).toBe("Label B");
    });
  });

  describe("draft query management", () => {
    it("initializes draft query on beginCreate and preserves customized query on save", async () => {
      const services = createServices();
      let capturedDraft: any;
      services.savedViews.create = jest.fn().mockImplementation((_acc, d) => {
        capturedDraft = d;
        return Promise.resolve({ ...view, id: 101, filterJson: JSON.stringify(d.query) });
      });
      const hook = await renderSavedViewsHook(services);

      act(() => { hook.getResult().beginCreate(); });
      expect(hook.getResult().draft.query).toEqual(query);

      const updatedQuery: IReportQuery = {
        ...query,
        filter: { ...query.filter, regionKeys: ["MB"] },
      };
      act(() => {
        hook.getResult().updateDraft({
          viewName: "Bộ lọc tùy chỉnh miền Bắc",
          query: updatedQuery,
        });
      });

      await act(async () => {
        await hook.getResult().save();
      });

      expect(capturedDraft.query.filter.regionKeys).toEqual(["MB"]);
      expect(capturedDraft.viewName).toBe("Bộ lọc tùy chỉnh miền Bắc");
    });

    it("parses filterJson into draft query on beginEdit", async () => {
      const services = createServices();
      const customQuery: IReportQuery = {
        ...query,
        filter: { ...query.filter, customerCodes: ["CUST_01"] },
      };
      const existingView: IReportSavedView = {
        ...view,
        id: 12,
        viewName: "Bộ lọc khách hàng 01",
        filterJson: JSON.stringify(customQuery),
      };
      const hook = await renderSavedViewsHook(services);

      act(() => {
        hook.getResult().beginEdit(existingView);
      });

      expect(hook.getResult().draft.viewName).toBe("Bộ lọc khách hàng 01");
      expect(hook.getResult().draft.query.filter.customerCodes).toEqual(["CUST_01"]);
    });
  });
});


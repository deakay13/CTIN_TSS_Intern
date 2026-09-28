import type { ITicket } from "@features/tickets";
import { act } from "react-test-renderer";
import {
  TICKET_PERMISSION_ACTION_CODE_LIST,
  type ITicketRuntimeAccess,
  type TicketPermissionActionCode,
} from "@features/tickets/contracts/TicketAuthorization";
import {
  useTicketListVM,
  type ITicketQueueDataSource,
  type ITicketQueueItem,
} from "@features/tickets/viewmodels/useTicketListVM";
import { flushPromises, renderHook } from "../../../helpers/renderHook";

const createAccess = (denied: readonly TicketPermissionActionCode[] = [], all = true): ITicketRuntimeAccess => {
  const deniedSet = new Set(denied);
  const decisions = Object.fromEntries(TICKET_PERMISSION_ACTION_CODE_LIST.map((action) => [action, {
    action,
    allowed: !deniedSet.has(action),
    decision: deniedSet.has(action) ? "denied" : "granted",
      effectiveScope: {
        isSystemAdmin: false,
        all,
      keyedScopes: {},
      dynamicScopes: [],
      sources: [],
      issues: [],
    },
    sources: [],
    issues: [],
  }])) as ITicketRuntimeAccess["snapshot"]["decisions"];
  const snapshot = { principalEmail: "l1.north@ctin.vn", decisions, resolvedAt: 1 };
  return {
    snapshot,
    canAction: (action) => snapshot.decisions[action].allowed,
    assertActionAllowed: async (action) => {
      if (!snapshot.decisions[action].allowed) throw new Error("TKT_PERMISSION_DENIED");
    },
  };
};

const createTicket = (overrides: Partial<ITicketQueueItem> = {}): ITicketQueueItem => ({
  id: 1,
  ticketNumber: "TSS-0001",
  source: "Portal",
  status: "New",
  region: "North",
  summary: "Mất kết nối",
  requesterEmail: "requester@ctin.vn",
  slaState: "OnTrack",
  slaElapsedPercent: 20,
  ...overrides,
});

const createDataSource = (items: readonly ITicketQueueItem[]): ITicketQueueDataSource => ({
  loadQueue: jest.fn().mockImplementation((_access, queue, options) => {
    const filtered = items.filter((item) => {
      if (queue === "in_progress") return ["New", "Triage", "Assigned", "InProgress"].includes(item.status as string);
      if (queue === "waiting") return ["Waiting", "PendingApproval"].includes(item.status as string);
      if (queue === "resolved") return item.status === "Resolved";
      if (queue === "cancelled") return item.status === "Cancelled";
      if (queue === "closed") return item.status === "Closed";
      return queue !== "active" || (item.status !== "Closed" && item.status !== "Cancelled");
    });
    const pageSize = options?.pageSize || 10;
    const offset = options?.continuationToken ? Number(options.continuationToken) : 0;
    const pageItems = filtered.slice(offset, offset + pageSize);
    return Promise.resolve({
      items: pageItems,
      pageNumber: options?.pageNumber || 1,
      pageSize,
      hasNextPage: offset + pageItems.length < filtered.length,
      continuationToken: offset + pageItems.length < filtered.length ? String(offset + pageItems.length) : undefined,
    });
  }),
  loadCounts: jest.fn().mockResolvedValue({
    myTickets: items.length, teamQueue: items.filter((item) => item.status !== "Closed" && item.status !== "Cancelled").length,
    slaRisk: items.filter((item) => item.slaState === "AtRisk" || item.slaState === "Breached").length,
    pendingApproval: items.filter((item) => (item.status as string) === "PendingApproval").length,
    all: items.length, total: items.length,
    newItems: items.filter((item) => item.status === "New" || item.status === "Triage").length,
    inProgress: items.filter((item) => item.status === "InProgress" || item.status === "Assigned").length,
    waiting: items.filter((item) => item.status === "Waiting").length,
    resolved: items.filter((item) => item.status === "Resolved").length,
    cancelled: items.filter((item) => item.status === "Cancelled").length,
    closed: items.filter((item) => item.status === "Closed").length,
    atRisk: items.filter((item) => item.slaState === "AtRisk").length,
    breached: items.filter((item) => item.slaState === "Breached").length,
  }),
});

describe("useTicketListVM", () => {
  it("starts with all tickets for a user with the full data scope", async () => {
    const dataSource = createDataSource([
      createTicket({ id: 1, status: "New" }),
      createTicket({ id: 2, status: "Closed" }),
    ]);

    const hook = await renderHook(
      () => useTicketListVM({ access: createAccess(), dataSource }),
      {},
    );

    expect(hook.getResult().items.map((ticket) => ticket.id)).toEqual([1, 2]);
    expect(hook.getResult().queue).toBe("all");
    expect(dataSource.loadQueue).toHaveBeenCalledTimes(1);
    expect(dataSource.loadQueue).toHaveBeenCalledWith(expect.anything(), "all", expect.objectContaining({ pageNumber: 1, pageSize: 10 }));
  });

  it("keeps the team queue as the default for a scoped user", async () => {
    const dataSource = createDataSource([
      createTicket({ id: 1, status: "New" }),
      createTicket({ id: 2, status: "Closed" }),
    ]);

    const hook = await renderHook(
      () => useTicketListVM({ access: createAccess([], false), dataSource }),
      {},
    );

    expect(hook.getResult().items.map((ticket) => ticket.id)).toEqual([1]);
    expect(hook.getResult().queue).toBe("in_progress");
    expect(dataSource.loadQueue).toHaveBeenCalledWith(expect.anything(), "in_progress", expect.objectContaining({ pageNumber: 1, pageSize: 10 }));
  });

  it("keeps the queue data already filtered by the authorization gateway", async () => {
    const dataSource = createDataSource([
      createTicket({ id: 1, region: "North" }),
      createTicket({ id: 2, region: "Central" }),
    ]);

    const hook = await renderHook(
      () => useTicketListVM({ access: createAccess(), dataSource }),
      {},
    );

    expect(hook.getResult().items.map((ticket) => ticket.id)).toEqual([1, 2]);
  });

  it("keeps the stable order returned by the server", async () => {
    const dataSource = createDataSource([
      createTicket({ id: 1, slaState: "OnTrack", slaElapsedPercent: 90 }),
      createTicket({ id: 2, slaState: "AtRisk", slaElapsedPercent: 55 }),
      createTicket({ id: 3, slaState: "AtRisk", slaElapsedPercent: 81 }),
      createTicket({ id: 4, slaState: "Breached", slaElapsedPercent: 100 }),
    ]);

    const hook = await renderHook(
      () => useTicketListVM({ access: createAccess(), dataSource }),
      {},
    );

    expect(hook.getResult().items.map((ticket) => ticket.id)).toEqual([1, 2, 3, 4]);
  });

  it("exposes actions only when the RBAC v2 snapshot grants the action", async () => {
    const dataSource = createDataSource([
      createTicket({ id: 1, region: "North" }),
      createTicket({ id: 2, region: "Central" }),
    ]);
    const access = createAccess(["ticket.assign"]);

    const hook = await renderHook(
      () => useTicketListVM({ access, dataSource }),
      {},
    );

    expect(hook.getResult().canPerformAction(hook.getResult().items[0], "ticket.assign")).toBe(false);
    expect(hook.getResult().canPerformAction(createTicket({ region: "Central" }), "ticket.create")).toBe(true);
  });

  it("uses continuation tokens to navigate beyond the first 100 tickets and caches previous pages", async () => {
    const tickets = Array.from({ length: 125 }, (_value, index) => createTicket({ id: index + 1 }));
    const dataSource = createDataSource(tickets);
    const hook = await renderHook(() => useTicketListVM({ access: createAccess(), dataSource }), {});

    await act(async () => { hook.getResult().setPageSize(20); await flushPromises(); });

    for (let page = 2; page <= 6; page += 1) {
      await act(async () => { await hook.getResult().goToNextPage(); await flushPromises(); });
    }

    expect(hook.getResult().currentPage).toBe(6);
    expect(hook.getResult().items[0].id).toBe(101);
    const callsBeforePrevious = (dataSource.loadQueue as jest.Mock).mock.calls.length;
    await act(async () => { await hook.getResult().goToPreviousPage(); await flushPromises(); });
    expect(hook.getResult().currentPage).toBe(5);
    expect((dataSource.loadQueue as jest.Mock).mock.calls).toHaveLength(callsBeforePrevious);
  });
});

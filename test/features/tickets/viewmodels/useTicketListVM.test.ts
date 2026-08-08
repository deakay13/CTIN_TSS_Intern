import type { ITicket } from "@features/tickets";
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
import { renderHook } from "../../../helpers/renderHook";

const createAccess = (denied: readonly TicketPermissionActionCode[] = []): ITicketRuntimeAccess => {
  const deniedSet = new Set(denied);
  const decisions = Object.fromEntries(TICKET_PERMISSION_ACTION_CODE_LIST.map((action) => [action, {
    action,
    allowed: !deniedSet.has(action),
    decision: deniedSet.has(action) ? "denied" : "granted",
    effectiveScope: {
      isSystemAdmin: false,
      all: true,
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
  loadQueue: jest.fn().mockResolvedValue(items),
});

describe("useTicketListVM", () => {
  it("starts with the active queue and excludes closed tickets", async () => {
    const dataSource = createDataSource([
      createTicket({ id: 1, status: "New" }),
      createTicket({ id: 2, status: "Closed" }),
    ]);

    const hook = await renderHook(
      () => useTicketListVM({ access: createAccess(), dataSource }),
      {},
    );

    expect(hook.getResult().items.map((ticket) => ticket.id)).toEqual([1]);
    expect(hook.getResult().queue).toBe("active");
    expect(dataSource.loadQueue).toHaveBeenCalledTimes(1);
    expect(dataSource.loadQueue).toHaveBeenCalledWith(expect.anything(), "all", { page: 1, pageSize: 100 });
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

  it("sorts the active queue by SLA risk before lower-risk tickets", async () => {
    const dataSource = createDataSource([
      createTicket({ id: 1, slaState: "OnTrack", slaElapsedPercent: 90 }),
      createTicket({ id: 2, slaState: "Warning", slaElapsedPercent: 55 }),
      createTicket({ id: 3, slaState: "AtRisk", slaElapsedPercent: 81 }),
      createTicket({ id: 4, slaState: "Breached", slaElapsedPercent: 100 }),
    ]);

    const hook = await renderHook(
      () => useTicketListVM({ access: createAccess(), dataSource }),
      {},
    );

    expect(hook.getResult().items.map((ticket) => ticket.id)).toEqual([4, 3, 2, 1]);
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
});

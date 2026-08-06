import type { ISupportAccess } from "@features/supportAccess";
import type { ITicket } from "@features/tickets";
import {
  useTicketListVM,
  type ITicketQueueDataSource,
  type ITicketQueueItem,
} from "@features/tickets/viewmodels/useTicketListVM";
import { renderHook } from "../../../helpers/renderHook";

const createAccess = (overrides: Partial<ISupportAccess> = {}): ISupportAccess => ({
  email: "l1.north@ctin.vn",
  displayName: "L1 North",
  isActive: true,
  roles: ["L1"],
  homeRegion: "North",
  permittedRegions: ["North"],
  permittedSupportProjectIds: [],
  skillIds: [],
  ...overrides,
});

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
    expect(dataSource.loadQueue).toHaveBeenCalledWith(expect.anything(), "all", {});
  });

  it("keeps the queue within the actor's permitted regions", async () => {
    const dataSource = createDataSource([
      createTicket({ id: 1, region: "North" }),
      createTicket({ id: 2, region: "Central" }),
    ]);

    const hook = await renderHook(
      () => useTicketListVM({ access: createAccess(), dataSource }),
      {},
    );

    expect(hook.getResult().items.map((ticket) => ticket.id)).toEqual([1]);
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

  it("exposes actions only when the actor has permission and ticket region access", async () => {
    const dataSource = createDataSource([
      createTicket({ id: 1, region: "North" }),
      createTicket({ id: 2, region: "Central" }),
    ]);
    const access = createAccess({
      roles: ["RegionalLead"],
      permittedRegions: ["North"],
    });

    const hook = await renderHook(
      () => useTicketListVM({ access, dataSource }),
      {},
    );

    expect(hook.getResult().canPerformAction(hook.getResult().items[0], "AssignTicket")).toBe(true);
    expect(hook.getResult().canPerformAction(createTicket({ region: "Central" }), "AssignTicket")).toBe(false);
  });
});

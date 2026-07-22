import type { ISupportAccess } from "@features/supportAccess";
import type { ITicketEvent } from "@features/tickets";
import {
  MockTicketDataSource,
  type ICreateMockTicketInput,
  type IMockTicketSeed,
} from "@features/supportMock";

const northAccess: ISupportAccess = {
  email: "north.operator@example.test",
  displayName: "North operator",
  isActive: true,
  roles: ["RegionalLead"],
  permittedRegions: ["North"],
  permittedSupportProjectIds: [101],
  skillIds: [],
};

const inactiveAccess: ISupportAccess = {
  ...northAccess,
  isActive: false,
};

const seed: IMockTicketSeed = {
  tickets: [
    {
      id: 1,
      ticketNumber: "TSS-000001",
      source: "Portal",
      status: "InProgress",
      region: "North",
      summary: "North incident",
      requesterEmail: "north.requester@example.test",
      supportProjectId: 101,
      slaState: "Warning",
      slaElapsedPercent: 60,
    },
    {
      id: 2,
      ticketNumber: "TSS-000002",
      source: "Email",
      status: "Assigned",
      region: "Central",
      summary: "Central incident",
      requesterEmail: "central.requester@example.test",
      supportProjectId: 102,
      slaState: "OnTrack",
      slaElapsedPercent: 20,
    },
  ],
  events: [
    {
      ticketId: 1,
      type: "StatusChanged",
      actor: { email: "north.operator@example.test", displayName: "North operator" },
      occurredAt: new Date("2026-07-22T01:00:00.000Z"),
      changes: { status: "InProgress" },
    },
  ],
};

const createInput: ICreateMockTicketInput = {
  ticketNumber: "TSS-000003",
  source: "Hotline",
  status: "New",
  region: "North",
  summary: "New north incident",
  requesterEmail: "new.requester@example.test",
  supportProjectId: 101,
  slaState: "OnTrack",
  slaElapsedPercent: 0,
};

describe("MockTicketDataSource", () => {
  it("seeds storage once and persists a created ticket across instances", async () => {
    const storage = new Map<string, string>();
    const first = new MockTicketDataSource(storage, seed);

    const created = await first.create(createInput);
    const second = new MockTicketDataSource(storage, { tickets: [], events: [] });

    expect(created.id).toBe(3);
    await expect(second.loadTicket(created.id, northAccess)).resolves.toMatchObject({
      ticketNumber: createInput.ticketNumber,
      summary: createInput.summary,
    });
  });

  it("provides ticket-number collision checks for number allocation", async () => {
    const source = new MockTicketDataSource(new Map<string, string>(), seed);

    await expect(source.exists("TSS-000001")).resolves.toBe(true);
    await expect(source.exists("TSS-009999")).resolves.toBe(false);
  });

  it("persists updates without exposing mutable stored records", async () => {
    const storage = new Map<string, string>();
    const source = new MockTicketDataSource(storage, seed);

    const updated = await source.update(1, {
      status: "Resolved",
      resolutionSummary: "Recovered",
    });
    updated.summary = "Caller mutation";

    await expect(new MockTicketDataSource(storage, seed).getById(1)).resolves.toMatchObject({
      status: "Resolved",
      resolutionSummary: "Recovered",
      summary: "North incident",
    });
  });

  it("appends, persists, hydrates and clones ticket events", async () => {
    const storage = new Map<string, string>();
    const source = new MockTicketDataSource(storage, seed);
    const event: ITicketEvent = {
      ticketId: 1,
      type: "Resolved",
      actor: { email: "north.operator@example.test", displayName: "North operator" },
      occurredAt: new Date("2026-07-22T02:00:00.000Z"),
      changes: { resolutionSummary: "Recovered" },
    };

    await source.append(event);
    const reloaded = new MockTicketDataSource(storage, seed);
    const events = await reloaded.loadEvents(1, northAccess);

    expect(events).toHaveLength(2);
    expect(events[1].occurredAt).toEqual(event.occurredAt);
    expect(events[1].occurredAt).toBeInstanceOf(Date);
    (events[1].changes as Record<string, unknown>).resolutionSummary = "Caller mutation";
    await expect(reloaded.loadEvents(1, northAccess)).resolves.toMatchObject([
      {},
      { changes: { resolutionSummary: "Recovered" } },
    ]);
  });

  it("denies queue, detail and event loads outside the actor scope", async () => {
    const source = new MockTicketDataSource(new Map<string, string>(), seed);
    const scopedDetail = source.forAccess(northAccess);

    await expect(source.loadQueue(northAccess)).resolves.toMatchObject([{ id: 1 }]);
    await expect(scopedDetail.loadTicket(1)).resolves.toMatchObject({ id: 1 });
    await expect(scopedDetail.loadTicket(2)).resolves.toBeUndefined();
    await expect(scopedDetail.loadEvents(2)).resolves.toEqual([]);
    await expect(source.loadTicket(1, inactiveAccess)).resolves.toBeUndefined();
    await expect(source.loadTicket(1)).resolves.toBeUndefined();
  });

  it("rejects an event for a missing ticket", async () => {
    const source = new MockTicketDataSource(new Map<string, string>(), seed);

    await expect(
      source.append({
        ...seed.events[0],
        ticketId: 999,
      }),
    ).rejects.toThrow("not found");
  });
});

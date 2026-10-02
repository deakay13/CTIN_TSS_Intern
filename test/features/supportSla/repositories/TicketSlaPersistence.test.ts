import {
  TicketSlaEventRepository,
  TicketSlaLifecycleService,
  TicketSlaRepository,
  InMemoryTicketSlaEventRepository,
  InMemoryTicketSlaRepository,
  type ISlaPolicyAdministrationRecord,
  type ISlaProjectSlaMapping,
} from "@features/supportSla";

const policy: ISlaPolicyAdministrationRecord = {
  id: 1,
  code: "SLA-CRIT",
  name: "Critical",
  calendarType: "AlwaysOn",
  responseMinutes: 30,
  onsiteMinutes: 60,
  workaroundMinutes: 120,
  resolutionMinutes: 480,
  effectiveFrom: "2026-01-01T00:00:00.000Z",
  revisionLabel: "2.0",
  version: 2,
  status: "Published",
};
const mapping: ISlaProjectSlaMapping = {
  id: 1,
  projectId: 7,
  severity: "Critical",
  slaDefinitionId: 1,
  priority: 10,
  effectiveFrom: "2026-01-01",
};

const aggregate = () => new TicketSlaLifecycleService().start({
  ticketId: 99,
  ticketCode: "TSS-99",
  projectId: 7,
  severity: "Critical",
  openedAt: new Date("2026-07-30T00:00:00.000Z"),
  actor: "System",
  policies: [policy],
  mappings: [mapping],
});

describe("Ticket SLA SharePoint persistence", () => {
  it("writes all confirmed due fields and status to TSS_TicketSLA", async () => {
    const repository = new TicketSlaRepository({} as never);
    const addItem = jest.spyOn(repository, "addItem").mockResolvedValue({ Id: 44 });

    const saved = await repository.save(aggregate().snapshot);

    expect(addItem).toHaveBeenCalledWith("TSS_TicketSLA", expect.objectContaining({
      Title: "TSS-99",
      TicketIdId: 99,
      PolicyRevisionLabel: "2.0",
      ResponseDueAt: "2026-07-30T00:30:00.000Z",
      OnsiteDueAt: "2026-07-30T01:00:00.000Z",
      WorkaroundDueAt: "2026-07-30T02:00:00.000Z",
      ResolutionDueAt: "2026-07-30T08:00:00.000Z",
      SlaStatus: "On Track",
    }));
    expect(addItem.mock.calls[0][1]).not.toHaveProperty("VersionSLA");
    expect(addItem.mock.calls[0][1]).not.toHaveProperty("SlaCodeVersion");
    expect(saved.id).toBe(44);
  });

  it("queries the indexed NextSlaActionAt and clears it with null", async () => {
    const repository = new TicketSlaRepository({} as never);
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({ items: [] });
    await repository.getDueForNotificationEvaluation(new Date("2026-08-24T03:00:00.000Z"), 100);
    expect(getItems).toHaveBeenCalledWith("TSS_TicketSLA", expect.objectContaining({
      filter: "NextSlaActionAt le '2026-08-24T03:00:00.000Z'",
      orderBy: [{ field: "NextSlaActionAt", ascending: true }, { field: "Id", ascending: true }],
      top: 100,
    }));

    const update = jest.spyOn(repository, "updateItem").mockResolvedValue({});
    await repository.save({ ...aggregate().snapshot, id: 44, nextSlaActionAt: undefined });
    expect(update).toHaveBeenCalledWith("TSS_TicketSLA", 44, expect.objectContaining({
      NextSlaActionAt: null,
    }));
  });

  it("appends SLA events once by EventKey", async () => {
    const repository = new TicketSlaEventRepository({} as never);
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({ items: [] });
    const addItem = jest.spyOn(repository, "addItem").mockResolvedValue({ Id: 55 });
    const event = { ...aggregate().events[0], ticketSlaId: 44 };

    const saved = await repository.append(event);

    expect(getItems).toHaveBeenCalledWith("TSS_TicketSLAEvents", expect.objectContaining({
      filter: "IdempotencyKey eq '99:SLA_STARTED:ticket:2.0'",
      select: ["Id", "IdempotencyKey"],
      top: 1,
    }));
    expect(addItem).toHaveBeenCalledWith("TSS_TicketSLAEvents", expect.objectContaining({
      Title: event.eventKey,
      TicketIdId: 99,
      TicketSLAIdId: 44,
      EventType: "START",
      IdempotencyKey: event.eventKey,
    }));
    expect(saved.id).toBe(55);
  });

  it("stores a pause request with the valid SharePoint choice and preserves its domain event type", async () => {
    const repository = new TicketSlaEventRepository({} as never);
    jest.spyOn(repository, "getItems").mockResolvedValue({ items: [] });
    const addItem = jest.spyOn(repository, "addItem").mockResolvedValue({ Id: 57 });
    const event = {
      ...aggregate().events[0],
      ticketSlaId: 44,
      eventKey: "99:SLA_PAUSE_REQUESTED:pause-1",
      type: "SLA_PAUSE_REQUESTED" as const,
      detail: "Customer",
    };

    await repository.append(event);

    expect(addItem).toHaveBeenCalledWith("TSS_TicketSLAEvents", expect.objectContaining({
      EventType: "PAUSE",
      IdempotencyKey: event.eventKey,
      NewValueJson: expect.stringContaining('"type":"SLA_PAUSE_REQUESTED"'),
    }));
  });

  it("stores an approved SLA pause with the valid SharePoint choice", async () => {
    const repository = new TicketSlaEventRepository({} as never);
    jest.spyOn(repository, "getItems").mockResolvedValue({ items: [] });
    const addItem = jest.spyOn(repository, "addItem").mockResolvedValue({ Id: 58 });
    const event = {
      ...aggregate().events[0],
      ticketSlaId: 44,
      eventKey: "99:SLA_PAUSED:pause-1",
      type: "SLA_PAUSED" as const,
      detail: "Customer",
    };

    await repository.append(event);

    expect(addItem).toHaveBeenCalledWith("TSS_TicketSLAEvents", expect.objectContaining({
      EventType: "PAUSE",
      IdempotencyKey: event.eventKey,
      NewValueJson: expect.stringContaining('"type":"SLA_PAUSED"'),
    }));
  });

  it("queries the timeline by the SharePoint lookup ID field", async () => {
    const repository = new TicketSlaEventRepository({} as never);
    const getAllItems = jest.spyOn(repository, "getAllItems").mockResolvedValue([]);

    await repository.getByTicketSlaId(44, 99);

    expect(getAllItems).toHaveBeenCalledWith("TSS_TicketSLAEvents", expect.objectContaining({
      expand: ["TicketId", "TicketSLAId", "Author"],
      filter: "TicketSLAIdId eq 44",
      top: 200,
    }));
  });

  it("restores a milestone event type from SharePoint rich-text numeric entities", async () => {
    const repository = new TicketSlaEventRepository({} as never);
    jest.spyOn(repository, "getAllItems").mockResolvedValue([{
      Id: 128,
      Title: "99:FIRST_RESPONSE_RECORDED:response:2.0",
      TicketId: { Id: 99, TicketCode: "TSS-99" },
      TicketSLAId: { Id: 44, Title: "TSS-99" },
      EventType: "MET",
      IdempotencyKey: "99:FIRST_RESPONSE_RECORDED:response:2.0",
      OccurredAt: "2026-08-12T14:00:00Z",
      PreviousValueJson: "<div class=\"ExternalClass\">&#123;&quot;state&quot;&#58;&quot;OnTrack&quot;&#125;</div>",
      NewValueJson: "<div class=\"ExternalClass\">&#123;&quot;event&quot;&#58;&#123;&quot;type&quot;&#58;&quot;FIRST_RESPONSE_RECORDED&quot;&#44;&quot;actor&quot;&#58;&quot;TKT&quot;&#125;&#125;</div>",
      Created: "2026-08-12T14:00:01Z",
    }] as any);

    const [event] = await repository.getByTicketSlaId(44, 99);

    expect(event.type).toBe("FIRST_RESPONSE_RECORDED");
  });

  it("rejects invalid lookup IDs before issuing a SharePoint query", async () => {
    const repository = new TicketSlaEventRepository({} as never);
    const getAllItems = jest.spyOn(repository, "getAllItems");

    await expect(repository.getByTicketSlaId(0, 99)).rejects.toThrow("TicketSLAId must be a positive integer");
    expect(getAllItems).not.toHaveBeenCalled();
  });

  it("returns the existing event instead of appending a duplicate", async () => {
    const repository = new TicketSlaEventRepository({} as never);
    jest.spyOn(repository, "getItems").mockResolvedValue({ items: [{ Id: 56 }] });
    const addItem = jest.spyOn(repository, "addItem");
    const event = { ...aggregate().events[0], ticketSlaId: 44 };

    const saved = await repository.append(event);

    expect(saved.id).toBe(56);
    expect(addItem).not.toHaveBeenCalled();
  });

  it("keeps the complete immutable snapshot and append-only timeline in standalone mode", async () => {
    const snapshots = new InMemoryTicketSlaRepository();
    const events = new InMemoryTicketSlaEventRepository();
    const current = aggregate();
    const savedSnapshot = await snapshots.save(current.snapshot);
    const event = await events.append({ ...current.events[0], ticketSlaId: savedSnapshot.id });
    await events.append({ ...current.events[0], ticketSlaId: savedSnapshot.id });

    const loaded = await snapshots.getByTicketId(99);
    const timeline = await events.getByTicketSlaId(savedSnapshot.id!, 99);

    expect(loaded?.projection?.policy).toEqual(expect.objectContaining({
      code: "SLA-CRIT",
      revisionLabel: "2.0",
      version: 2,
    }));
    expect(loaded?.calendarSnapshot).toEqual(expect.objectContaining({ name: "24x7", timeZone: "UTC" }));
    expect(loaded?.projection?.clocks.workaround?.dueAt).toEqual(new Date("2026-07-30T02:00:00.000Z"));
    expect(timeline).toHaveLength(1);
    expect(timeline[0].id).toBe(event.id);
  });
});

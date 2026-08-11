import TicketRepository from "@features/tickets/repositories/TicketRepository";

describe("TicketRepository", () => {
  const ticketRow = {
    Id: 5,
    TicketCode: "TSS-000005",
    TicketNumber: "TSS-000005",
    Channel: "Portal",
    Source: "Portal",
    Status: "Triaged",
    Region: "North",
    Subject: "Router is offline",
    Summary: "Router is offline",
    RequesterEmail: "customer@example.com",
    SeverityId: {
      Id: 3,
      SeverityCode: "Major",
      Level: "3",
    },
    SupportProjectId: 12,
    AssetId: 21,
    SlaPolicyId: 3,
    SlaJson: JSON.stringify({
      policy: { id: 3, code: "SLA-N-HIGH", version: 2 },
      calendarType: "AlwaysOn",
      startedAt: "2026-07-22T00:00:00.000Z",
      clocks: {
        response: {
          target: "response",
          targetMinutes: 30,
          dueAt: "2026-07-22T00:30:00.000Z",
          clock: { startedAt: "2026-07-22T00:00:00.000Z", pausedMinutes: 0 },
        },
      },
    }),
    AssigneeEmail: "l1@ctin.vn",
    PrimaryAssignee: "l1@ctin.vn",
    ProjectIdId: 12,
    DeviceIdId: 21,
    SLADefinitionIdId: 3,
    SlaSnapshotJson: JSON.stringify({
      policy: { id: 3, code: "SLA-N-HIGH", version: 2 },
      calendarType: "AlwaysOn",
      startedAt: "2026-07-22T00:00:00.000Z",
      clocks: {
        response: {
          target: "response",
          targetMinutes: 30,
          dueAt: "2026-07-22T00:30:00.000Z",
          clock: { startedAt: "2026-07-22T00:00:00.000Z", pausedMinutes: 0 },
        },
      },
    }),
  };

  it("maps a concise ticket row for an operational queue", async () => {
    const repository = new TicketRepository({} as never);
    jest.spyOn(repository, "getItemById").mockResolvedValue(ticketRow);

    const ticket = await repository.getById(5);

    expect(ticket).toEqual({
      id: 5,
      ticketNumber: "TSS-000005",
      source: "Portal",
      status: "Triaged",
      region: "North",
      summary: "Router is offline",
      requesterEmail: "customer@example.com",
      severityId: 3,
      severity: "Major",
      severityLevel: "3",
      supportProjectId: 12,
      assetId: 21,
      slaPolicyId: 3,
      sla: {
        policy: { id: 3, code: "SLA-N-HIGH", version: 2 },
        calendarType: "AlwaysOn",
        startedAt: new Date("2026-07-22T00:00:00.000Z"),
        clocks: {
          response: {
            target: "response",
            targetMinutes: 30,
            dueAt: new Date("2026-07-22T00:30:00.000Z"),
            clock: { startedAt: new Date("2026-07-22T00:00:00.000Z"), pausedMinutes: 0 },
          },
        },
      },
      assigneeEmail: "l1@ctin.vn",
      rootCause: undefined,
      workaround: undefined,
      resolution: undefined,
    });
  });

  it("writes the SeverityId lookup instead of a Severity choice value", async () => {
    const repository = new TicketRepository({} as never);
    const updateItem = jest.spyOn(repository, "updateItem").mockResolvedValue({});
    jest.spyOn(repository, "getItemById").mockResolvedValue(ticketRow);

    await repository.update(5, { severityId: 3 });

    expect(updateItem).toHaveBeenCalledWith("TSS_Tickets", 5, {
      SeverityIdId: 3,
    });
  });
});

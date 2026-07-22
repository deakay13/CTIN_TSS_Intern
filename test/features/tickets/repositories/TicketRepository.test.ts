import TicketRepository from "@features/tickets/repositories/TicketRepository";

describe("TicketRepository", () => {
  it("maps a concise ticket row for an operational queue", async () => {
    const repository = new TicketRepository({} as never);
    jest.spyOn(repository, "getItemById").mockResolvedValue({
      Id: 5,
      TicketNumber: "TSS-000005",
      Source: "Portal",
      Status: "Triaged",
      Region: "North",
      Summary: "Router is offline",
      RequesterEmail: "customer@example.com",
      Severity: "Major",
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
    });

    const ticket = await repository.getById(5);

    expect(ticket).toEqual({
      id: 5,
      ticketNumber: "TSS-000005",
      source: "Portal",
      status: "Triaged",
      region: "North",
      summary: "Router is offline",
      requesterEmail: "customer@example.com",
      severity: "Major",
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
      resolutionSummary: undefined,
      closureEvidence: undefined,
    });
  });
});

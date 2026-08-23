import { TicketSlaTransitionCoordinator, operationKey, parsePayload } from "@features/tickets/services/TicketSlaTransitionCoordinator";

describe("TicketSlaTransitionCoordinator journal contract", () => {
  it("creates deterministic operation keys", () => {
    expect(operationKey(3, "Resolve", "corr-1")).toBe("ticket-sla:3:Resolve:corr-1");
  });

  it("rejects malformed or unversioned journal payloads", () => {
    expect(parsePayload("not-json")).toBeUndefined();
    expect(parsePayload(JSON.stringify({ schemaVersion: 2 }))).toBeUndefined();
    expect(parsePayload(JSON.stringify({
      schemaVersion: 1,
      operationType: "Resolve",
      actionCode: "ticket.resolve",
      occurredAt: "2026-08-20T09:00:00.000Z",
      slaEventKey: "ticket-sla:3:Resolve:corr-1",
      changes: { status: "Resolved" },
    }))).toBeDefined();
  });

  it("keeps workflow transitions valid when a Ticket has an explicit NotConfigured SLA snapshot", async () => {
    const update = jest.fn(async () => ({
      id: 3,
      ticketCode: "TKT-3",
      subject: "Subject",
      status: "Resolved" as const,
      customerId: 1,
      projectId: 2,
      severityId: 3,
      createdAt: new Date("2026-08-20T09:00:00.000Z"),
      version: "2",
      slaSnapshot: { state: "NotConfigured" },
    }));
    const signalMilestone = jest.fn();
    const coordinator = new TicketSlaTransitionCoordinator({
      store: { update } as any,
      sla: { signalMilestone } as any,
      appendActivity: jest.fn(async () => ({ id: 1, idempotencyKey: "journal-1", persistenceState: "Pending" as const })),
      canPerform: async () => true,
    });

    const result = await coordinator.execute({
      ticket: {
        id: 3,
        ticketCode: "TKT-3",
        subject: "Subject",
        status: "InProgress",
        customerId: 1,
        projectId: 2,
        severityId: 3,
        createdAt: new Date("2026-08-20T09:00:00.000Z"),
        version: "1",
        slaSnapshot: { state: "NotConfigured" },
      },
      command: {
        actor: { userId: "u1", email: "u1@example.com", roles: ["Agent"] },
        occurredAt: new Date("2026-08-20T10:00:00.000Z"),
        correlationId: "corr-not-configured",
        ticketId: 3,
      },
      operationType: "Resolve",
      activityType: "Status",
      actionCode: "ticket.resolve" as any,
      changes: { status: "Resolved", version: "2" },
      targetStatus: "Resolved",
      slaStep: { kind: "milestone", milestone: "Resolved" },
    });

    expect(result.ok).toBe(true);
    expect(signalMilestone).not.toHaveBeenCalled();
    expect(update).toHaveBeenCalled();
  });
});

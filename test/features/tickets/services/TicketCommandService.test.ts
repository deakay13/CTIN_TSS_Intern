import {
  MockTicketAccessGateway,
  MockTicketMasterDataGateway,
  MockTicketNotificationGateway,
  MockTicketSlaGateway,
  MockTicketStore,
  TicketCommandService,
} from "@features/tickets";

const actor = { userId: "user-1", email: "user1@example.com", roles: ["Agent"] };

describe("TicketCommandService", () => {
  const createService = () => {
    const sla = new MockTicketSlaGateway();
    const notifications = new MockTicketNotificationGateway();
    const service = new TicketCommandService(
      new MockTicketStore(),
      new MockTicketAccessGateway(),
      new MockTicketMasterDataGateway(),
      sla,
      notifications,
      () => new Date("2026-08-01T00:00:00.000Z"),
    );
    return { service, sla, notifications };
  };

  it("creates a ticket and starts SLA", async () => {
    const { service, sla } = createService();
    const result = await service.create({
      actor,
      occurredAt: new Date("2026-08-01T00:00:00.000Z"),
      correlationId: "corr-1",
      subject: "Cannot access VPN",
      description: "VPN error",
      source: "Manual",
      requesterId: "user-1",
      requesterEmail: "user1@example.com",
      requesterName: "User One",
      customerId: 1,
      projectId: 2,
      severityId: 3,
      priority: "P1",
      ticketType: "Incident",
    });
    expect(result.ok).toBe(true);
    expect(result.value?.status).toBe("New");
    expect(sla.calls).toContain("start:1");
  });

  it("rejects a stale status update", async () => {
    const { service } = createService();
    const created = await service.create({
      actor, occurredAt: new Date(), correlationId: "corr-1", subject: "A", description: "B", source: "Manual", requesterId: "user-1", requesterEmail: "user1@example.com", requesterName: "User One", customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident",
    });
    const result = await service.changeStatus({ actor, occurredAt: new Date(), correlationId: "corr-2", ticketId: created.value!.id, status: "Triage", expectedVersion: "0" });
    expect(result.code).toBe("ConcurrencyConflict");
  });

  it("records assignment history and notification outbox", async () => {
    const { service, notifications } = createService();
    const created = await service.create({ actor, occurredAt: new Date(), correlationId: "corr-1", subject: "A", description: "B", source: "Manual", requesterId: "user-1", requesterEmail: "user1@example.com", requesterName: "User One", customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident" });
    const result = await service.assign({ actor, occurredAt: new Date(), correlationId: "corr-2", ticketId: created.value!.id, teamId: 7, assigneeId: "agent@example.com" });
    expect(result.ok).toBe(true);
    expect(result.value?.assignedTeamId).toBe(7);
    expect(notifications.outbox.some((event) => event.type === "Assigned" && event.status === "Sent")).toBe(true);
  });
});


import {
  TicketCommandService,
} from "@features/tickets";
import MockTicketStore from "@features/tickets/adapters/mock/MockTicketStore";
import {
  MockTicketAccessGateway,
  MockTicketMasterDataGateway,
  MockTicketNotificationGateway,
  MockTicketSlaGateway,
} from "@features/tickets/adapters/mock/MockTicketGateways";
import type { ITicketSlaGateway } from "@features/tickets/contracts/ITicketDependencyGateways";

const actor = { userId: "user-1", email: "user1@example.com", roles: ["Agent"] };

describe("TicketCommandService", () => {
  const createService = () => {
    const sla = new MockTicketSlaGateway();
    const slaWithSnapshot = sla as unknown as ITicketSlaGateway;
    const notifications = new MockTicketNotificationGateway();
    const store = new MockTicketStore();
    const service = new TicketCommandService(
      store,
      new MockTicketAccessGateway(),
      new MockTicketMasterDataGateway(),
      slaWithSnapshot,
      notifications,
      () => new Date("2026-08-01T00:00:00.000Z"),
    );
    return { service, sla, notifications, store };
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

  it("allows requester name when email is unavailable", async () => {
    const { service } = createService();
    const result = await service.create({
      actor, occurredAt: new Date(), correlationId: "corr-name-only", subject: "A", description: "B", source: "Manual",
      requesterName: "Walk-in requester", customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident",
    });
    expect(result.ok).toBe(true);
    expect(result.value?.requesterEmail).toBeUndefined();
    expect(result.value?.requesterName).toBe("Walk-in requester");
  });

  it("requires email for Email channel", async () => {
    const { service } = createService();
    const result = await service.create({
      actor, occurredAt: new Date(), correlationId: "corr-email-channel", subject: "A", description: "B", source: "Email",
      requesterName: "Requester", customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident",
    });
    expect(result.ok).toBe(false);
    expect(result.code).toBe("EmailChannelRequiresRequesterEmail");
  });

  it("rejects a stale status update", async () => {
    const { service } = createService();
    const created = await service.create({
      actor, occurredAt: new Date(), correlationId: "corr-1", subject: "A", description: "B", source: "Manual", requesterEmail: "user1@example.com", requesterName: "User One", customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident",
    });
    const result = await service.changeStatus({ actor, occurredAt: new Date(), correlationId: "corr-2", ticketId: created.value!.id, status: "Triage", expectedVersion: "0" });
    expect(result.code).toBe("ConcurrencyConflict");
  });

  it("records assignment history and notification outbox", async () => {
    const { service, notifications } = createService();
    const created = await service.create({ actor, occurredAt: new Date(), correlationId: "corr-1", subject: "A", description: "B", source: "Manual", requesterEmail: "user1@example.com", requesterName: "User One", customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident" });
    const result = await service.assign({ actor, occurredAt: new Date(), correlationId: "corr-2", ticketId: created.value!.id, teamId: 7, assigneeId: "agent@example.com", expectedVersion: created.value!.version });
    expect(result.ok).toBe(true);
    expect(result.value?.assignedTeamId).toBe(7);
    expect(notifications.outbox.some((event) => event.type === "Assigned" && event.status === "Sent")).toBe(true);
  });

  it("does not persist a Ticket when SLA preflight fails", async () => {
    const { service, sla, store } = createService();
    sla.validateConfiguration = async () => { throw new Error("No Published SLA mapping."); };
    const result = await service.create({ actor, occurredAt: new Date(), correlationId: "corr-preflight", subject: "A", description: "B", source: "Manual", requesterEmail: "user1@example.com", requesterName: "User One", customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident" });
    expect(result.ok).toBe(false);
    expect(result.message).toContain("No Published SLA mapping");
    expect(await store.list()).toHaveLength(0);
  });

  it("does not persist a Ticket when SLA preflight returns NotConfigured", async () => {
    const { service, sla, store } = createService();
    sla.validateConfiguration = async () => ({ state: "NotConfigured" });

    const result = await service.create({ actor, occurredAt: new Date(), correlationId: "corr-not-configured", subject: "A", description: "B", source: "Manual", requesterEmail: "user1@example.com", requesterName: "User One", customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident" });

    expect(result.ok).toBe(false);
    expect(result.code).toBe("SlaNotConfigured");
    expect(result.message).toContain("No Published SLA Definition maps Project #2");
    expect(await store.list()).toHaveLength(0);
  });

  it("keeps a confirmed Ticket and returns a warning when SLA persistence fails after preflight", async () => {
    const { service, sla, store } = createService();
    sla.start = async () => { throw new Error("TSS_TicketSLA write failed."); };
    const result = await service.create({ actor, occurredAt: new Date(), correlationId: "corr-compensate", subject: "A", description: "B", source: "Manual", requesterEmail: "user1@example.com", requesterName: "User One", customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident" });
    const tickets = await store.list();
    expect(result.ok).toBe(true);
    expect(result.code).toBe("CreatedWithWarnings");
    expect(result.warning).toContain("SLA");
    expect(tickets).toHaveLength(1);
    expect(tickets[0].status).toBe("New");
  });

  it("shares one in-flight create for concurrent requests with the same idempotency key", async () => {
    const { service, store } = createService();
    const originalCreate = store.create.bind(store);
    const createSpy = jest.spyOn(store, "create").mockImplementation(async (ticket) => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      return originalCreate(ticket);
    });
    const command = {
      actor,
      occurredAt: new Date("2026-08-01T00:00:00.000Z"),
      correlationId: "corr-concurrent",
      idempotencyKey: "idemp-concurrent",
      subject: "Concurrent request",
      description: "Same payload",
      source: "Manual" as const,
      requesterEmail: "user1@example.com",
      requesterName: "User One",
      customerId: 1,
      projectId: 2,
      severityId: 3,
      priority: "P1" as const,
      ticketType: "Incident",
    };

    const [first, second] = await Promise.all([service.create(command), service.create(command)]);

    expect(createSpy).toHaveBeenCalledTimes(1);
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    expect(first.value?.id).toBe(second.value?.id);
  });
});


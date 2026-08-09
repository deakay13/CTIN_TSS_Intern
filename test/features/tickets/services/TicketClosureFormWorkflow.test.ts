import { TicketCommandService } from "@features/tickets/services/TicketCommandService";
import MockTicketStore from "@features/tickets/adapters/mock/MockTicketStore";
import {
  MockTicketAccessGateway,
  MockTicketClosureFormGateway,
  MockTicketMasterDataGateway,
  MockTicketNotificationGateway,
  MockTicketSlaGateway,
} from "@features/tickets/adapters/mock/MockTicketGateways";
import type { ITicketWorkflowFormGateway } from "@features/tickets/contracts/ITicketDependencyGateways";
import type { ITicketSlaGateway } from "@features/tickets/contracts/ITicketDependencyGateways";

const actor = { userId: "agent-1", email: "agent@ctin.vn", roles: ["Agent"] };

function createClosureGateway(valid = true): ITicketWorkflowFormGateway {
  const gateway = new MockTicketClosureFormGateway();
  gateway.validate = async (ticketId, responseId) => ({
    valid: valid && ticketId > 0 && responseId > 0,
    responseId,
  });
  return gateway;
}

function createService(closureForm: ITicketWorkflowFormGateway) {
  const store = new MockTicketStore();
  const sla = new MockTicketSlaGateway();
  const notifications = new MockTicketNotificationGateway();
  const service = new TicketCommandService(
    store,
    new MockTicketAccessGateway(),
    new MockTicketMasterDataGateway(),
    sla as unknown as ITicketSlaGateway,
    notifications,
    undefined,
    undefined,
    closureForm,
  );
  return { service, store, notifications };
}

async function createInProgressTicket(service: TicketCommandService, store: MockTicketStore) {
  const created = await service.create({
    actor,
    occurredAt: new Date("2026-08-07T00:00:00.000Z"),
    correlationId: "create-1",
    subject: "Network issue",
    description: "The network is unavailable.",
    source: "Manual",
    requesterEmail: "requester@ctin.vn",
    customerId: 1,
    projectId: 2,
    severityId: 3,
    priority: "P1",
    ticketType: "Incident",
  });
  expect(created.ok).toBe(true);
  await store.update(created.value!.id, { status: "InProgress", version: "2" });
  return created.value!.id;
}

describe("TicketCommandService closure form contract", () => {
  it("blocks Resolve when no FRM response ID is supplied", async () => {
    const { service, store } = createService(createClosureGateway());
    const ticketId = await createInProgressTicket(service, store);

    const result = await service.resolve({
      actor,
      occurredAt: new Date(),
      correlationId: "resolve-missing-response",
      ticketId,
      resolutionSummary: "Fixed",
      closureFormResponseId: undefined as unknown as number,
      expectedVersion: "2",
    });

    expect(result.ok).toBe(false);
    expect(result.code).toBe("ValidationFailed");
    expect((await store.getById(ticketId))?.status).toBe("InProgress");
  });

  it("does not transition when FRM validation rejects the response", async () => {
    const { service, store } = createService(createClosureGateway(false));
    const ticketId = await createInProgressTicket(service, store);

    const result = await service.resolve({
      actor,
      occurredAt: new Date(),
      correlationId: "resolve-invalid-response",
      ticketId,
      resolutionSummary: "Fixed",
      closureFormResponseId: 55,
      expectedVersion: "2",
    });

    expect(result.ok).toBe(false);
    expect(result.code).toBe("ValidationFailed");
    expect((await store.getById(ticketId))?.status).toBe("InProgress");
  });

  it("stores the Resolve response and requires a separate Close response", async () => {
    const closureForm = createClosureGateway();
    const validate = jest.spyOn(closureForm, "validate");
    const { service, store } = createService(closureForm);
    const ticketId = await createInProgressTicket(service, store);

    const resolved = await service.resolve({
      actor,
      occurredAt: new Date(),
      correlationId: "resolve-valid-response",
      ticketId,
      resolutionSummary: "Fixed",
      closureFormResponseId: 55,
      expectedVersion: "2",
    });
    expect(resolved.ok).toBe(true);
    expect(resolved.value?.closureFormResponseId).toBe(55);

    const closed = await service.close({
      actor,
      occurredAt: new Date(),
      correlationId: "close-valid-response",
      ticketId,
      expectedVersion: resolved.value?.version,
      formResponseId: 77,
    });
    expect(closed.ok).toBe(true);
    expect(closed.value?.status).toBe("Closed");
    expect(closed.value?.closureFormResponseId).toBe(55);
    expect(validate).toHaveBeenLastCalledWith(ticketId, 77, "Close");
  });

  it("blocks approval when PendingApproval has no closure response", async () => {
    const { service, store } = createService(createClosureGateway());
    const ticketId = await createInProgressTicket(service, store);
    await store.update(ticketId, {
      status: "PendingApproval",
      approvalStatus: "Pending",
      resolutionSummary: "Fixed",
      version: "3",
    });

    const result = await service.approveResolution({
      actor,
      occurredAt: new Date(),
      correlationId: "approve-missing-response",
      ticketId,
      expectedVersion: "3",
    });

    expect(result.ok).toBe(false);
    expect(result.code).toBe("ValidationFailed");
    expect((await store.getById(ticketId))?.status).toBe("PendingApproval");
  });

  it("validates Approve and Escalate against their own form responses", async () => {
    const closureForm = createClosureGateway();
    const validate = jest.spyOn(closureForm, "validate");
    const { service, store, notifications } = createService(closureForm);
    const ticketId = await createInProgressTicket(service, store);

    const escalated = await service.escalate({
      actor,
      occurredAt: new Date(),
      correlationId: "escalate-form",
      ticketId,
      reason: "SLA risk",
      expectedVersion: "2",
      formResponseId: 88,
    });
    expect(escalated.ok).toBe(true);
    expect(validate).toHaveBeenLastCalledWith(ticketId, 88, "Escalate");

    await store.update(ticketId, {
      status: "PendingApproval",
      approvalStatus: "Pending",
      resolutionSummary: "Fixed",
      version: "3",
    });
    const approved = await service.approveResolution({
      actor,
      occurredAt: new Date(),
      correlationId: "approve-form",
      ticketId,
      expectedVersion: "3",
      formResponseId: 99,
    });
    expect(approved.ok).toBe(true);
    expect(validate).toHaveBeenLastCalledWith(ticketId, 99, "Approve");
    expect(notifications.events).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: "Escalated", templateType: "Escalation" }),
      expect.objectContaining({ type: "Approved", templateType: "Closure" }),
    ]));
  });
});

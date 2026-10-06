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

function createService(
  closureForm: ITicketWorkflowFormGateway,
  access = new MockTicketAccessGateway(),
) {
  const store = new MockTicketStore();
  const sla = new MockTicketSlaGateway();
  const notifications = new MockTicketNotificationGateway();
  const service = new TicketCommandService(
    store,
    access,
    new MockTicketMasterDataGateway(),
    sla as unknown as ITicketSlaGateway,
    notifications,
    undefined,
    undefined,
    closureForm,
  );
  return { service, store, notifications, sla, access };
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

async function createOutOfScopeInProgressTicket(service: TicketCommandService, store: MockTicketStore) {
  const created = await service.create({
    actor,
    occurredAt: new Date("2026-08-07T00:00:00.000Z"),
    correlationId: "create-out-of-scope-1",
    subject: "Unknown device",
    description: "The device is outside the support catalogue.",
    source: "Manual",
    requesterEmail: "requester@ctin.vn",
    serialNumber: "UNKNOWN-SN-CLOSURE",
    scopeStatus: "OutOfScope",
    priority: "P1",
    ticketType: "Incident",
  });
  expect(created.ok).toBe(true);
  await store.update(created.value!.id, { status: "InProgress", version: "2" });
  return created.value!.id;
}

describe("TicketCommandService closure form contract", () => {
  it("authorizes TKT before FRM and creates no side effect when TKT denies", async () => {
    const closureForm = createClosureGateway();
    const validate = jest.spyOn(closureForm, "validate");
    const access = new MockTicketAccessGateway();
    const { service, store, sla } = createService(closureForm, access);
    const ticketId = await createInProgressTicket(service, store);
    access.deniedUsers.add(actor.userId);
    const update = jest.spyOn(store, "update");
    const signalMilestone = jest.spyOn(sla, "signalMilestone");

    const result = await service.resolve({
      actor,
      occurredAt: new Date(),
      correlationId: "resolve-tkt-denied",
      ticketId,
      expectedVersion: "2",
      resolution: "Fixed",
      closureFormResponseId: 55,
    });

    expect(result).toMatchObject({ ok: false, code: "Forbidden" });
    expect(access.actionCalls).toContain("ticket.resolve");
    expect(validate).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
    expect(signalMilestone).not.toHaveBeenCalled();
    expect(await store.getById(ticketId)).toMatchObject({ status: "InProgress" });
  });

  it("updates partial resolution content without changing status and records before/after activity", async () => {
    const { service, store } = createService(createClosureGateway());
    const ticketId = await createInProgressTicket(service, store);

    const result = await service.updateResolutionContent({
      actor,
      occurredAt: new Date("2026-08-11T09:00:00.000Z"),
      correlationId: "update-resolution-content",
      ticketId,
      expectedVersion: "2",
      rootCause: "Configuration drift",
    });

    expect(result).toMatchObject({ ok: true, value: { status: "InProgress", rootCause: "Configuration drift" } });
    expect(store.activities).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: "ResolutionContentUpdated", previousValueJson: expect.any(String), newValueJson: expect.any(String) }),
    ]));
  });

  it("allows partial content updates while Waiting but rejects a no-op", async () => {
    const { service, store } = createService(createClosureGateway());
    const ticketId = await createInProgressTicket(service, store);
    await store.update(ticketId, { status: "Waiting", waitingReason: "Customer", version: "3" });

    const updated = await service.updateResolutionContent({
      actor,
      occurredAt: new Date(),
      correlationId: "waiting-resolution-content",
      ticketId,
      expectedVersion: "3",
      workaround: "Temporary route",
    });
    expect(updated).toMatchObject({ ok: true, value: { status: "Waiting", workaround: "Temporary route" } });

    const unchanged = await service.updateResolutionContent({
      actor,
      occurredAt: new Date(),
      correlationId: "waiting-resolution-noop",
      ticketId,
      expectedVersion: updated.value?.version,
      workaround: "Temporary route",
    });
    expect(unchanged).toMatchObject({ ok: false, code: "ValidationFailed" });
  });

  it("requires Resolution for Resolve and all three fields for Close", async () => {
    const { service, store } = createService(createClosureGateway());
    const ticketId = await createInProgressTicket(service, store);
    const missingResolution = await service.resolve({
      actor,
      occurredAt: new Date(),
      correlationId: "resolve-without-resolution",
      ticketId,
      expectedVersion: "2",
      resolution: "",
      closureFormResponseId: 50,
    });
    expect(missingResolution.ok).toBe(false);

    const resolved = await service.resolve({
      actor,
      occurredAt: new Date(),
      correlationId: "resolve-resolution-only",
      ticketId,
      expectedVersion: "2",
      resolution: "Permanent fix",
      closureFormResponseId: 50,
    });
    expect(resolved.ok).toBe(true);

    const closed = await service.close({
      actor,
      occurredAt: new Date(),
      correlationId: "close-incomplete-content",
      ticketId,
      expectedVersion: resolved.value?.version,
      formResponseId: 51,
    });
    expect(closed).toMatchObject({ ok: false, code: "TransitionConflict" });
  });

  it("blocks Resolve when no FRM response ID is supplied", async () => {
    const { service, store } = createService(createClosureGateway());
    const ticketId = await createInProgressTicket(service, store);

    const result = await service.resolve({
      actor,
      occurredAt: new Date(),
      correlationId: "resolve-missing-response",
      ticketId,
      resolution: "Fixed",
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
      resolution: "Fixed",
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
      rootCause: "Cause",
      workaround: "Temporary fix",
      resolution: "Fixed",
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
    expect(closed.value?.closureFormResponseId).toBe(77);
    expect(validate).toHaveBeenLastCalledWith(ticketId, 77, expect.objectContaining({ action: "Close", customerKey: "CUS-1", projectKey: "PRJ-2" }));
  });

  it("closes an in-progress Ticket directly when closure content and the Close form are complete", async () => {
    const { service, store } = createService(createClosureGateway());
    const ticketId = await createInProgressTicket(service, store);

    const closed = await service.close({
      actor,
      occurredAt: new Date("2026-10-06T09:00:00.000Z"),
      correlationId: "close-directly-from-in-progress",
      ticketId,
      expectedVersion: "2",
      formResponseId: 77,
      rootCause: "Configuration drift",
      workaround: "Restarted the service",
      resolution: "Corrected the configuration",
    });

    expect(closed).toMatchObject({
      ok: true,
      value: {
        status: "Closed",
        rootCause: "Configuration drift",
        workaround: "Restarted the service",
        resolution: "Corrected the configuration",
        resolvedAt: new Date("2026-10-06T09:00:00.000Z"),
      },
    });
  });

  it("allows Resolve and Close for an OutOfScope Ticket without Customer or Project snapshots", async () => {
    const closureForm = createClosureGateway();
    const validate = jest.spyOn(closureForm, "validate");
    const { service, store } = createService(closureForm);
    const ticketId = await createOutOfScopeInProgressTicket(service, store);

    const resolved = await service.resolve({
      actor,
      occurredAt: new Date(),
      correlationId: "resolve-out-of-scope",
      ticketId,
      rootCause: "Not supported by the service catalogue",
      workaround: "Redirected to the owning team",
      resolution: "Ticket handled outside the supported scope",
      closureFormResponseId: 55,
      expectedVersion: "2",
    });

    expect(resolved).toMatchObject({
      ok: true,
      value: {
        status: "Resolved",
        scopeResolutionState: "OutOfScope",
        customerSnapshot: undefined,
        projectSnapshot: undefined,
      },
    });
    expect(validate).toHaveBeenNthCalledWith(
      1,
      ticketId,
      55,
      expect.objectContaining({
        action: "Resolve",
        authorizationScope: { type: "Default" },
      }),
    );

    const closed = await service.close({
      actor,
      occurredAt: new Date(),
      correlationId: "close-out-of-scope",
      ticketId,
      expectedVersion: resolved.value?.version,
      formResponseId: 77,
    });

    expect(closed).toMatchObject({ ok: true, value: { status: "Closed", scopeResolutionState: "OutOfScope" } });
    expect(validate).toHaveBeenNthCalledWith(
      2,
      ticketId,
      77,
      expect.objectContaining({
        action: "Close",
        authorizationScope: { type: "Default" },
      }),
    );
  });

  it("blocks approval when PendingApproval has no closure response", async () => {
    const { service, store } = createService(createClosureGateway());
    const ticketId = await createInProgressTicket(service, store);
    await store.update(ticketId, {
      status: "PendingApproval",
      approvalStatus: "Pending",
      rootCause: "Cause",
      workaround: "Temporary fix",
      resolution: "Fixed",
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
    expect(escalated.value?.closureFormResponseId).toBe(88);
    expect(validate).toHaveBeenLastCalledWith(ticketId, 88, expect.objectContaining({ action: "Escalate", customerKey: "CUS-1", projectKey: "PRJ-2" }));

    await store.update(ticketId, {
      status: "PendingApproval",
      approvalStatus: "Pending",
      rootCause: "Cause",
      workaround: "Temporary fix",
      resolution: "Fixed",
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
    expect(approved.value?.closureFormResponseId).toBe(99);
    expect(validate).toHaveBeenLastCalledWith(ticketId, 99, expect.objectContaining({ action: "Approve", customerKey: "CUS-1", projectKey: "PRJ-2" }));
    expect(notifications.events).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: "Escalated", templateType: "Escalation" }),
      expect.objectContaining({ type: "Closed", templateType: "Closure" }),
    ]));
  });

  it("rejects a valid flag when FRM returns a different response identity", async () => {
    const closureForm = createClosureGateway();
    closureForm.validate = jest.fn().mockResolvedValue({ valid: true, responseId: 999 });
    const { service, store } = createService(closureForm);
    const ticketId = await createInProgressTicket(service, store);

    const result = await service.resolve({
      actor,
      occurredAt: new Date(),
      correlationId: "resolve-mismatched-response",
      ticketId,
      resolution: "Fixed",
      closureFormResponseId: 55,
      expectedVersion: "2",
    });

    expect(result).toMatchObject({ ok: false, code: "ValidationFailed" });
    expect(await store.getById(ticketId)).toMatchObject({ status: "InProgress" });
    expect((await store.getById(ticketId))?.closureFormResponseId).toBeUndefined();
  });

  it.each(["Close", "Approve", "Escalate"] as const)(
    "does not persist Ticket changes when %s validation fails",
    async (action) => {
      const { service, store } = createService(createClosureGateway(false));
      const ticketId = await createInProgressTicket(service, store);
      const status = action === "Close" ? "Resolved" : action === "Approve" ? "PendingApproval" : "InProgress";
      const approvalStatus = action === "Approve" ? "Pending" : "NotRequired";
      await store.update(ticketId, { status, approvalStatus, rootCause: "Cause", workaround: "Temporary fix", resolution: "Fixed", version: "3" });
      const update = jest.spyOn(store, "update");
      const base = {
        actor,
        occurredAt: new Date(),
        correlationId: `invalid-${action}`,
        ticketId,
        expectedVersion: "3",
        formResponseId: 77,
      };

      const result = action === "Close"
        ? await service.close(base)
        : action === "Approve"
          ? await service.approveResolution(base)
          : await service.escalate({ ...base, reason: "SLA risk" });

      expect(result).toMatchObject({ ok: false, code: "ValidationFailed" });
      expect(update).not.toHaveBeenCalled();
      expect(await store.getById(ticketId)).toMatchObject({ status });
      expect((await store.getById(ticketId))?.closureFormResponseId).toBeUndefined();
    },
  );
});

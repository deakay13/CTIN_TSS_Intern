import {
  TicketCommandService,
} from "@features/tickets";
import MockTicketStore from "@features/tickets/adapters/mock/MockTicketStore";
import {
  MockTicketAccessGateway,
  MockTicketMasterDataGateway,
  MockTicketNotificationGateway,
  MockTicketRoutingGateway,
  MockTicketSlaGateway,
  MockTicketClosureFormGateway,
} from "@features/tickets/adapters/mock/MockTicketGateways";
import type { ITicketActivityAttachmentGateway, ITicketAssignmentEligibilityGateway, ITicketCatalogGateway, ITicketSlaGateway } from "@features/tickets/contracts/ITicketDependencyGateways";

const actor = { userId: "user-1", email: "user1@example.com", roles: ["Agent"] };

describe("TicketCommandService", () => {
  const createService = (ticketCatalog?: ITicketCatalogGateway) => {
    const sla = new MockTicketSlaGateway();
    const slaWithSnapshot = sla as unknown as ITicketSlaGateway;
    const notifications = new MockTicketNotificationGateway();
    const store = new MockTicketStore();
    const access = new MockTicketAccessGateway();
    const routing = new MockTicketRoutingGateway();
    const masterData = new MockTicketMasterDataGateway();
    const assignmentEligibility: ITicketAssignmentEligibilityGateway = {
      validate: async () => ({ allowed: true }),
    };
    const service = new TicketCommandService(
      store,
      access,
      masterData,
      slaWithSnapshot,
      notifications,
      routing,
      () => new Date("2026-08-01T00:00:00.000Z"),
      undefined,
      undefined,
      undefined,
      undefined,
      assignmentEligibility,
      ticketCatalog,
    );
    return { service, sla, notifications, store, access, routing, masterData, assignmentEligibility };
  };

  it("validates a dynamic channel and persists its canonical id and code", async () => {
    const ticketCatalog = {
      getTicketChannels: jest.fn().mockResolvedValue([{
        id: 7,
        code: "Phone",
        label: "Điện thoại",
        requiresRequesterEmail: false,
        isDefault: true,
      }]),
    } as unknown as ITicketCatalogGateway;
    const { service } = createService(ticketCatalog);

    const result = await service.create({
      actor,
      occurredAt: new Date("2026-09-15T08:00:00.000Z"),
      correlationId: "corr-dynamic-channel",
      subject: "Dynamic channel",
      description: "Created from managed channel.",
      source: "phone",
      channelId: 7,
      requesterName: "User One",
      customerId: 1,
      projectId: 2,
    });

    expect(result).toEqual(expect.objectContaining({ ok: true }));
    expect(result.value).toEqual(expect.objectContaining({ source: "Phone", channelId: 7 }));
  });

  it("rejects a stale or deactivated channel before creating a Ticket", async () => {
    const ticketCatalog = {
      getTicketChannels: jest.fn().mockResolvedValue([]),
    } as unknown as ITicketCatalogGateway;
    const { service, store } = createService(ticketCatalog);

    const result = await service.create({
      actor,
      occurredAt: new Date("2026-09-15T08:00:00.000Z"),
      correlationId: "corr-stale-channel",
      subject: "Stale channel",
      description: "Must not persist.",
      source: "Phone",
      channelId: 7,
      requesterName: "User One",
      customerId: 1,
      projectId: 2,
    });

    expect(result).toEqual(expect.objectContaining({ ok: false, code: "ValidationFailed" }));
    expect(await store.list()).toHaveLength(0);
  });

  it("preserves master-data code and context for create and triage without persisting", async () => {
    const { service, store, masterData } = createService();
    const createError = Object.assign(new Error("Project #2 is outside its service period."), {
      ticketContext: {
        scope: "Project",
        projectId: 2,
        projectCode: "PRJ-2",
        serviceEndDate: "2026-08-20T23:59:59.000Z",
      },
    });
    jest.spyOn(masterData, "validateAndSnapshot").mockRejectedValueOnce(createError);

    const failedCreate = await service.create({
      actor,
      occurredAt: new Date("2026-08-25T00:00:00.000Z"),
      correlationId: "corr-expired-create",
      subject: "Expired project",
      description: "Description",
      source: "Manual",
      requesterEmail: actor.email,
      customerId: 1,
      projectId: 2,
    });

    expect(failedCreate).toEqual(expect.objectContaining({
      ok: false,
      code: "ProjectServiceExpired",
      context: expect.objectContaining({ projectCode: "PRJ-2", serviceEndDate: "2026-08-20T23:59:59.000Z" }),
    }));
    expect(await store.list()).toHaveLength(0);

    const created = await service.create({
      actor,
      occurredAt: new Date("2026-08-25T00:00:00.000Z"),
      correlationId: "corr-triage-base",
      subject: "Triage project",
      description: "Description",
      source: "Manual",
      requesterEmail: actor.email,
      customerId: 1,
      projectId: 2,
    });
    const triageError = Object.assign(new Error("Project #2 does not belong to Customer #1."), {
      ticketContext: { scope: "Project", projectId: 2, projectCode: "PRJ-2", customerId: 1, customerName: "Customer 1" },
    });
    (masterData.validateAndSnapshot as jest.Mock).mockRejectedValueOnce(triageError);

    const failedTriage = await service.triage({
      actor,
      occurredAt: new Date("2026-08-25T00:00:00.000Z"),
      correlationId: "corr-mismatch-triage",
      ticketId: created.value!.id,
      expectedVersion: created.value!.version,
      severityId: 3,
      priority: "P1",
      ticketType: "Incident",
    });

    expect(failedTriage).toEqual(expect.objectContaining({
      ok: false,
      code: "CustomerProjectMismatch",
      context: expect.objectContaining({ projectCode: "PRJ-2", customerName: "Customer 1" }),
    }));
    expect((await store.getById(created.value!.id))?.status).toBe("New");
  });

  it("creates a New unclassified Ticket without starting SLA", async () => {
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
    expect(result.value?.severityId).toBeUndefined();
    expect(result.value?.priority).toBeUndefined();
    expect(result.value?.ticketType).toBeUndefined();
    expect(result.value?.slaSnapshot).toBeUndefined();
    expect(sla.calls).not.toContain("start:1");
  });

  it.each(["Software", "Service Request"])("creates a Manual %s Ticket without a serial in the selected Project scope", async (ticketType) => {
    const { service, masterData } = createService();
    const validateAndSnapshot = jest.spyOn(masterData, "validateAndSnapshot");

    const result = await service.create({
      actor,
      occurredAt: new Date("2026-08-01T00:00:00.000Z"),
      correlationId: `corr-${ticketType}`,
      creationContext: "Manual",
      subject: "Không đăng nhập được ứng dụng",
      description: "Người dùng không thể đăng nhập.",
      source: "Portal",
      requesterEmail: actor.email,
      customerId: 1,
      projectId: 2,
      severityId: 3,
      priority: "P2",
      ticketType,
    });

    expect(result).toEqual(expect.objectContaining({ ok: true }));
    expect(result.value).toEqual(expect.objectContaining({
      customerId: 1,
      projectId: 2,
      deviceId: undefined,
      serialNumber: undefined,
      scopeResolutionState: "Matched",
      customerSnapshot: expect.objectContaining({ id: 1 }),
      projectSnapshot: expect.objectContaining({ id: 2 }),
    }));
    expect(validateAndSnapshot).toHaveBeenCalledWith({ customerId: 1, projectId: 2, deviceId: undefined });
  });

  it.each(["Software", "Service Request"])("creates and triages a Manual %s Ticket with Project SLA and no serial", async (ticketType) => {
    const { service, sla, store } = createService();
    const created = await service.create({
      actor,
      occurredAt: new Date("2026-08-01T00:00:00.000Z"),
      correlationId: `corr-${ticketType}-triage`,
      creationContext: "Manual",
      subject: "Yêu cầu phần mềm hoặc dịch vụ",
      description: "Chi tiết yêu cầu.",
      source: "Portal",
      requesterEmail: actor.email,
      customerId: 1,
      projectId: 2,
      severityId: 3,
      priority: "P2",
      ticketType,
    });

    expect(created.ok).toBe(true);
    const triaged = await service.triage({
      actor,
      occurredAt: new Date("2026-08-01T00:00:00.000Z"),
      correlationId: `corr-${ticketType}-triage-command`,
      ticketId: created.value!.id,
      expectedVersion: created.value!.version,
      severityId: 3,
      priority: "P2",
      ticketType,
    });

    expect(triaged).toEqual(expect.objectContaining({ ok: true }));
    expect(triaged.value).toEqual(expect.objectContaining({
      ticketType,
      customerId: 1,
      projectId: 2,
      serialNumber: undefined,
      slaSnapshot: expect.objectContaining({ policyCode: "TEST-SLA" }),
    }));
    expect(sla.calls).toContain(`start:${created.value!.id}`);
    expect((await store.list()).filter((ticket) => ticket.id === created.value!.id)).toHaveLength(1);
  });

  it("keeps a Manual Incident Ticket without a serial rejected at the service boundary", async () => {
    const { service, store } = createService();
    const storeCreate = jest.spyOn(store, "create");

    const result = await service.create({
      actor,
      occurredAt: new Date("2026-08-01T00:00:00.000Z"),
      correlationId: "corr-incident-without-serial",
      creationContext: "Manual",
      subject: "Mất kết nối mạng",
      description: "Người dùng không thể truy cập mạng.",
      source: "Portal",
      requesterEmail: actor.email,
      customerId: 1,
      projectId: 2,
      severityId: 3,
      priority: "P2",
      ticketType: "Incident",
    });

    expect(result).toEqual(expect.objectContaining({
      ok: false,
      code: "ValidationFailed",
      message: "Số sê-ri là bắt buộc khi tạo Ticket.",
    }));
    expect(storeCreate).not.toHaveBeenCalled();
  });

  it.each(["Software", "Service Request"])("creates an OutOfScope %s Ticket without serial, Customer, or Project", async (ticketType) => {
    const { service, masterData } = createService();
    const validateAndSnapshot = jest.spyOn(masterData, "validateAndSnapshot");
    const validateCustomerAndSnapshot = jest.spyOn(masterData, "validateCustomerAndSnapshot");

    const result = await service.create({
      actor,
      occurredAt: new Date("2026-08-01T00:00:00.000Z"),
      correlationId: `corr-out-of-scope-${ticketType}`,
      creationContext: "Manual",
      subject: "Unsupported software or service",
      description: "The request is outside the supported scope.",
      source: "Portal",
      requesterEmail: actor.email,
      scopeResolutionState: "OutOfScope",
      priority: "P2",
      ticketType,
    });

    expect(result).toMatchObject({
      ok: true,
      value: {
        scopeResolutionState: "OutOfScope",
        customerId: undefined,
        projectId: undefined,
        serialNumber: undefined,
      },
    });
    expect(validateAndSnapshot).not.toHaveBeenCalled();
    expect(validateCustomerAndSnapshot).not.toHaveBeenCalled();
  });

  it("captures the canonical device name in the Ticket snapshot", async () => {
    const { service, masterData } = createService();
    masterData.deviceProjects.set(3, 2);

    const result = await service.create({
      actor,
      occurredAt: new Date("2026-08-01T00:00:00.000Z"),
      correlationId: "corr-device-name-snapshot",
      subject: "Device snapshot",
      description: "The device name must remain visible after reload.",
      source: "Manual",
      requesterEmail: actor.email,
      customerId: 1,
      projectId: 2,
      deviceId: 3,
      serialNumber: "SN-3",
    });

    expect(result).toEqual(expect.objectContaining({ ok: true }));
    expect(result.value?.deviceSnapshot).toEqual(expect.objectContaining({
      id: 3,
      code: "DEV-3",
      name: "Device 3",
      serialNumber: "SN-3",
    }));
  });

  it("creates an OutOfScope Ticket from the serial and starts the code-based SLA without master-data lookups", async () => {
    const { service, sla, masterData, store, access } = createService();
    const validateAndSnapshot = jest.spyOn(masterData, "validateAndSnapshot");

    const result = await service.create({
      actor,
      occurredAt: new Date("2026-08-01T00:00:00.000Z"),
      correlationId: "corr-out-of-scope",
      subject: "Unknown device",
      description: "Serial is not in the support catalogue",
      source: "Manual",
      requesterEmail: actor.email,
      serialNumber: "UNKNOWN-SN",
      scopeStatus: "OutOfScope",
      priority: "P2",
      ticketType: "Incident",
    });

    expect(result).toEqual(expect.objectContaining({ ok: true }));
    expect(result.value).toEqual(expect.objectContaining({
      scopeStatus: "OutOfScope",
      serialNumber: "UNKNOWN-SN",
      severityId: 15,
      slaSnapshot: expect.objectContaining({ policyCode: "Out of scope" }),
    }));
    expect(result.value).not.toEqual(expect.objectContaining({ customerId: expect.anything(), projectId: expect.anything(), deviceId: expect.anything() }));
    expect(validateAndSnapshot).not.toHaveBeenCalled();
    expect(sla.calls).toEqual(expect.arrayContaining([
      "resolveOutOfScope:Out of scope",
      `startOutOfScope:${result.value!.id}:Out of scope`,
    ]));
    expect((await store.list()).every((ticket) => ticket.scopeStatus === "OutOfScope")).toBe(true);
    expect(store.activities.some((activity) => activity.persistenceState === "Pending")).toBe(false);
    expect(access.actionCalls).toContain("ticket.create");
    expect(access.actionCalls).not.toContain("ticket.out_of_scope.create");
  });

  it("creates an OutOfScope Ticket with an optional active Customer snapshot but no Project or Device", async () => {
    const { service, masterData, store } = createService();
    const validateCustomerAndSnapshot = jest.spyOn(masterData, "validateCustomerAndSnapshot");
    const validateAndSnapshot = jest.spyOn(masterData, "validateAndSnapshot");

    const result = await service.create({
      actor,
      occurredAt: new Date("2026-08-01T00:00:00.000Z"),
      correlationId: "corr-out-of-scope-customer",
      subject: "Unknown device with customer context",
      description: "Serial is not in the support catalogue but the requester identified the customer.",
      source: "Manual",
      requesterEmail: actor.email,
      customerId: 1,
      serialNumber: "UNKNOWN-SN-CUSTOMER",
      scopeStatus: "OutOfScope",
      priority: "P2",
      ticketType: "Incident",
    });

    expect(result).toEqual(expect.objectContaining({ ok: true }));
    expect(result.value).toEqual(expect.objectContaining({
      customerId: 1,
      customerSnapshot: { id: 1, code: "CUS-1", name: "Customer 1" },
      projectId: undefined,
      deviceId: undefined,
      scopeResolutionState: "OutOfScope",
      serialNumber: "UNKNOWN-SN-CUSTOMER",
    }));
    expect(validateCustomerAndSnapshot).toHaveBeenCalledWith(1);
    expect(validateAndSnapshot).not.toHaveBeenCalled();
    expect((await store.list())[0]).toEqual(expect.objectContaining({
      customerId: 1,
      projectId: undefined,
      deviceId: undefined,
    }));
  });

  it("triages an OutOfScope Ticket with the existing SLA and without Project validation", async () => {
    const { service, sla, masterData, store } = createService();
    const created = await service.create({
      actor,
      occurredAt: new Date("2026-08-01T00:00:00.000Z"),
      correlationId: "corr-out-of-scope-triage-create",
      subject: "Unknown device",
      description: "Serial is not in the support catalogue",
      source: "Manual",
      requesterEmail: actor.email,
      serialNumber: "TOC-OOS-TRIAGE-001",
      scopeStatus: "OutOfScope",
      priority: "P2",
      ticketType: "Incident",
    });
    expect(created.ok).toBe(true);

    const validateAndSnapshot = jest.spyOn(masterData, "validateAndSnapshot");
    const validateSla = jest.spyOn(sla, "validateConfiguration");
    validateAndSnapshot.mockClear();
    validateSla.mockClear();
    sla.calls.length = 0;

    const result = await service.triage({
      actor,
      occurredAt: new Date("2026-08-01T00:10:00.000Z"),
      correlationId: "corr-out-of-scope-triage",
      ticketId: created.value!.id,
      expectedVersion: created.value!.version,
      severityId: 15,
      priority: "P2",
      ticketType: "Incident",
    });

    expect(result).toEqual(expect.objectContaining({ ok: true }));
    expect(result.value).toEqual(expect.objectContaining({
      status: "Triage",
      scopeStatus: "OutOfScope",
      scopeResolutionState: "OutOfScope",
      severityId: 15,
      slaSnapshot: expect.objectContaining({ policyCode: "Out of scope" }),
    }));
    expect(validateAndSnapshot).not.toHaveBeenCalled();
    expect(validateSla).not.toHaveBeenCalled();
    expect(sla.calls).toContain(`startOutOfScope:${created.value!.id}:Out of scope`);
    expect((await store.listActivities(created.value!.id)).some((activity) => activity.type === "Triage")).toBe(true);
  });

  it("does not create a Corrected Ticket directly; scope supplementation uses Ticket detail", async () => {
    const { service, store } = createService();

    const result = await service.create({
      actor,
      occurredAt: new Date("2026-08-01T00:00:00.000Z"),
      correlationId: "corr-corrected-create-rejected",
      subject: "Corrected scope must use detail",
      description: "The canonical scope is added after creation.",
      source: "Manual",
      requesterEmail: actor.email,
      serialNumber: "UNKNOWN-SN-CORRECTED-CREATE",
      scopeResolutionState: "Corrected",
      customerId: 1,
      projectId: 2,
      priority: "P2",
      ticketType: "Incident",
    });

    expect(result).toEqual(expect.objectContaining({ ok: false, code: "ValidationFailed" }));
    expect(result.message).toContain("màn hình chi tiết");
    expect(await store.list()).toHaveLength(0);
  });

  it("gates OutOfScope creation with the existing ticket.create permission", async () => {
    const { service, access, store } = createService();
    const actionCalls: string[] = [];
    jest.spyOn(access, "canPerform").mockImplementation(async (_actor, _ticket, action) => {
      actionCalls.push(action);
      return action !== "ticket.create";
    });

    const result = await service.create({
      actor,
      occurredAt: new Date("2026-08-01T00:00:00.000Z"),
      correlationId: "corr-out-of-scope-denied-by-create",
      subject: "Unknown device",
      description: "Serial is not in the support catalogue",
      source: "Manual",
      requesterEmail: actor.email,
      serialNumber: "UNKNOWN-SN-DENIED",
      scopeStatus: "OutOfScope",
      priority: "P2",
      ticketType: "Incident",
    });

    expect(result).toEqual(expect.objectContaining({ ok: false, code: "Forbidden" }));
    expect(actionCalls).toEqual(["ticket.create"]);
    expect(await store.list()).toHaveLength(0);
  });

  it("does not duplicate an OutOfScope Ticket when SLA relation creation fails and is retried", async () => {
    const { service, sla, store } = createService();
    sla.startOutOfScope = async () => { throw new Error("TSS_TicketSLA write failed."); };

    const result = await service.create({
      actor,
      occurredAt: new Date("2026-08-01T00:00:00.000Z"),
      correlationId: "corr-out-of-scope-retry",
      subject: "Unknown device",
      description: "Serial is not in the support catalogue",
      source: "Manual",
      requesterEmail: actor.email,
      serialNumber: "UNKNOWN-SN-RETRY",
      scopeStatus: "OutOfScope",
      priority: "P2",
      ticketType: "Incident",
    });

    expect(result).toEqual(expect.objectContaining({ ok: true, code: "CreatedWithWarnings" }));
    expect(result.warning).toContain("đồng bộ SLA Ngoài phạm vi");
    expect(await store.list()).toHaveLength(1);
    expect(store.activities.some((activity) => activity.persistenceState === "Pending")).toBe(true);

    sla.startOutOfScope = async (ticket, slaCode = "Out of scope") => {
      sla.calls.push(`startOutOfScope:${ticket.id}:${slaCode}`);
      sla.states.set(ticket.id, "OnTrack");
      return { policyCode: slaCode, state: "OnTrack" };
    };
    const reconciled = await service.reconcilePendingSla({
      actor,
      occurredAt: new Date("2026-08-01T00:05:00.000Z"),
      correlationId: "corr-out-of-scope-reconcile",
      ticketId: result.value!.id,
      mode: "UserConfirmed",
    });

    expect(reconciled.ok).toBe(true);
    expect(await store.list()).toHaveLength(1);
    expect(store.activities.some((activity) => activity.persistenceState === "Pending")).toBe(false);
  });

  it("fills canonical scope during correction without replacing the OutOfScope SLA", async () => {
    const { service, sla, store, access, masterData } = createService();
    const created = await service.create({
      actor,
      occurredAt: new Date("2026-08-01T00:00:00.000Z"),
      correlationId: "corr-scope-correction-base",
      subject: "Unknown device",
      description: "Serial is not in the support catalogue",
      source: "Manual",
      requesterEmail: actor.email,
      serialNumber: "UNKNOWN-SN-CORRECT",
      scopeStatus: "OutOfScope",
      priority: "P2",
      ticketType: "Incident",
    });
    expect(created.ok).toBe(true);
    masterData.deviceProjects.set(3, 2);

    const corrected = await service.correctScope({
      actor,
      occurredAt: new Date("2026-08-01T01:00:00.000Z"),
      correlationId: "corr-scope-correction-fail",
      expectedVersion: created.value!.version,
      ticketId: created.value!.id,
      customerId: 1,
      projectId: 2,
      deviceId: 3,
      reason: "Khach hang da xac nhan du an.",
    });

    expect(corrected).toEqual(expect.objectContaining({ ok: true }));
    expect((await store.getById(created.value!.id))).toEqual(expect.objectContaining({
      scopeResolutionState: "OutOfScope",
      scopeStatus: "OutOfScope",
      customerId: 1,
      projectId: 2,
      deviceSnapshot: expect.objectContaining({
        id: 3,
        name: "Device 3",
      }),
    }));
    expect(store.activities.filter((activity) => activity.persistenceState === "Pending")).toHaveLength(0);
    expect(sla.calls).not.toContain(`startCorrected:${created.value!.id}:2:15`);
    expect(sla.calls).toContain(`startOutOfScope:${created.value!.id}:Out of scope`);
    expect(await store.list()).toHaveLength(1);
    expect(access.actionCalls).toContain("ticket.status.update");
    expect(access.actionCalls).not.toContain("ticket.scope.correct");
  });

  it("requires the current ticket version and preserves the customer-provided serial during correction", async () => {
    const { service, store, sla } = createService();
    const created = await service.create({
      actor,
      occurredAt: new Date("2026-08-01T00:00:00.000Z"),
      correlationId: "corr-scope-correction-version-base",
      subject: "Unknown device",
      description: "Serial is not in the support catalogue",
      source: "Manual",
      requesterEmail: actor.email,
      serialNumber: "TOC-P2-VERSION-001",
      scopeStatus: "OutOfScope",
      priority: "P2",
      ticketType: "Incident",
    });
    expect(created.ok).toBe(true);

    const missingVersion = await service.correctScope({
      actor,
      occurredAt: new Date("2026-08-01T01:00:00.000Z"),
      correlationId: "corr-scope-correction-version-missing",
      ticketId: created.value!.id,
      customerId: 1,
      projectId: 2,
      reason: "Đã đối chiếu lại hồ sơ hỗ trợ.",
    });

    expect(missingVersion).toEqual(expect.objectContaining({ ok: false, code: "ConcurrencyConflict" }));
    expect((await store.getById(created.value!.id))?.serialNumber).toBe("TOC-P2-VERSION-001");
    expect(sla.calls.filter((call) => call.startsWith("startOutOfScope:")).length).toBe(1);
  });

  it("does not create a second correction when the submitted ETag is stale", async () => {
    const { service, store } = createService();
    const created = await service.create({
      actor,
      occurredAt: new Date("2026-08-01T00:00:00.000Z"),
      correlationId: "corr-scope-correction-idempotent-base",
      subject: "Unknown device",
      description: "Serial is not in the support catalogue",
      source: "Manual",
      requesterEmail: actor.email,
      serialNumber: "TOC-P2-IDEMPOTENT-001",
      scopeStatus: "OutOfScope",
      priority: "P2",
      ticketType: "Incident",
    });
    const expectedVersion = created.value!.version;
    const first = await service.correctScope({
      actor,
      occurredAt: new Date("2026-08-01T01:00:00.000Z"),
      correlationId: "corr-scope-correction-idempotent-first",
      ticketId: created.value!.id,
      expectedVersion,
      customerId: 1,
      projectId: 2,
      reason: "Đã đối chiếu lại hồ sơ hỗ trợ.",
    });
    const second = await service.correctScope({
      actor,
      occurredAt: new Date("2026-08-01T01:01:00.000Z"),
      correlationId: "corr-scope-correction-idempotent-retry",
      ticketId: created.value!.id,
      expectedVersion,
      customerId: 1,
      projectId: 2,
      reason: "Đã đối chiếu lại hồ sơ hỗ trợ.",
    });

    expect(first.ok).toBe(true);
    expect(second).toEqual(expect.objectContaining({ ok: false, code: "ConcurrencyConflict" }));
    expect((await store.listActivities(created.value!.id)).filter((activity) => activity.type === "ScopeCorrection")).toHaveLength(1);
  });

  it("gates scope correction with the existing ticket.status.update permission", async () => {
    const { service, sla, store, access } = createService();
    const created = await service.create({
      actor,
      occurredAt: new Date("2026-08-01T00:00:00.000Z"),
      correlationId: "corr-scope-correction-denied-base",
      subject: "Unknown device",
      description: "Serial is not in the support catalogue",
      source: "Manual",
      requesterEmail: actor.email,
      serialNumber: "UNKNOWN-SN-CORRECT-DENIED",
      scopeStatus: "OutOfScope",
      priority: "P2",
      ticketType: "Incident",
    });
    expect(created.ok).toBe(true);
    const actionCalls: string[] = [];
    jest.spyOn(access, "canPerform").mockImplementation(async (_actor, _ticket, action) => {
      actionCalls.push(action);
      return action !== "ticket.status.update";
    });

    const result = await service.correctScope({
      actor,
      occurredAt: new Date("2026-08-01T01:00:00.000Z"),
      correlationId: "corr-scope-correction-denied",
      expectedVersion: created.value!.version,
      ticketId: created.value!.id,
      customerId: 1,
      projectId: 2,
      reason: "Khach hang da xac nhan du an.",
    });

    expect(result).toEqual(expect.objectContaining({ ok: false, code: "Forbidden" }));
    expect(actionCalls).toEqual(["ticket.status.update"]);
    expect((await store.getById(created.value!.id))?.scopeResolutionState).toBe("OutOfScope");
    expect(sla.calls).not.toContain(`startCorrected:${created.value!.id}:2:15`);
  });

  it("also keeps an Email Ticket unclassified in New", async () => {
    const { service, sla } = createService();
    const result = await service.create({
      actor,
      occurredAt: new Date("2026-08-01T00:00:00.000Z"),
      correlationId: "corr-email-triage",
      subject: "Email request",
      description: "Imported from mailbox",
      source: "Email",
      requesterEmail: "requester@example.com",
      customerId: 1,
      projectId: 2,
      severityId: 3,
      priority: "P1",
      ticketType: "Incident",
    });

    expect(result.ok).toBe(true);
    expect(result.value?.status).toBe("New");
    expect(result.value?.severityId).toBeUndefined();
    expect(result.value?.priority).toBeUndefined();
    expect(result.value?.ticketType).toBeUndefined();
    expect(sla.calls).not.toContain("start:1");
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
    const { service, store } = createService();
    const created = await service.create({
      actor, occurredAt: new Date(), correlationId: "corr-1", subject: "A", description: "B", source: "Manual", requesterEmail: "user1@example.com", requesterName: "User One", customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident",
    });
    await store.update(created.value!.id, {
      status: "Assigned",
      assignedTeamId: 7,
      primaryAssigneeId: "agent@example.com",
    });
    const result = await service.changeStatus({ actor, occurredAt: new Date(), correlationId: "corr-2", ticketId: created.value!.id, status: "InProgress", expectedVersion: "0" });
    expect(result.code).toBe("ConcurrencyConflict");
  });

  it("records assignment history and notification outbox", async () => {
    const { service, notifications, store } = createService();
    const created = await service.create({ actor, occurredAt: new Date(), correlationId: "corr-1", subject: "A", description: "B", source: "Manual", requesterEmail: "user1@example.com", requesterName: "User One", customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident" });
    const triaged = await store.update(created.value!.id, { status: "Triage" });
    const result = await service.assign({ actor, occurredAt: new Date(), correlationId: "corr-2", ticketId: created.value!.id, teamId: 7, assigneeId: "agent@example.com", expectedVersion: triaged.version });
    expect(result.ok).toBe(true);
    expect(result.value?.assignedTeamId).toBe(7);
    expect(notifications.outbox.some((event) => event.type === "Assigned" && event.status === "Sent")).toBe(true);
  });

  it('forwards explicit optional clearing and rejects an explicitly empty Domain before assignment writes', async () => {
    const { service, store, assignmentEligibility } = createService();
    const created = await service.create({ actor, occurredAt: new Date(), correlationId: 'criteria-create', subject: 'A', description: 'B', source: 'Manual', requesterEmail: actor.email, customerId: 1, projectId: 2, severityId: 3, priority: 'P1', ticketType: 'Incident' });
    jest.spyOn(store, 'getById').mockResolvedValue({ ...created.value!, status: 'Triage', domainKey: 'INFRA', specializationKey: 'OLD' });
    const validate = jest.spyOn(assignmentEligibility, 'validate');
    const update = jest.spyOn(store, 'update');
    const command = { actor, occurredAt: new Date(), correlationId: 'criteria-assign', ticketId: created.value!.id, teamId: 7, assigneeId: 'agent@example.com', expectedVersion: created.value!.version, routingDomainKey: 'INFRA', routingSpecializationKey: '', routingTechnologyKey: '' };
    expect((await service.assign(command)).ok).toBe(true);
    expect(validate).toHaveBeenLastCalledWith(expect.objectContaining({ routingDomainKey: 'INFRA', routingSpecializationKey: '', routingTechnologyKey: '' }));
    update.mockClear(); validate.mockClear();
    expect(await service.assign({ ...command, routingDomainKey: '' })).toMatchObject({ ok: false, code: 'ValidationFailed' });
    expect(update).not.toHaveBeenCalled();
    expect(validate).not.toHaveBeenCalled();
  });

  it("reassigns the exact collaborator set and preserves non-assignment roles", async () => {
    const { service, store } = createService();
    const created = await service.create({ actor, occurredAt: new Date(), correlationId: "collab-create", subject: "A", description: "B", source: "Manual", requesterEmail: "user1@example.com", customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident" });
    const triaged = await store.update(created.value!.id, { status: "Triage" });
    const first = await service.assign({ actor, occurredAt: new Date(), correlationId: "collab-first", ticketId: created.value!.id, teamId: 7, assigneeId: "agent@example.com", collaboratorIds: ["old@example.com"], expectedVersion: triaged.version });
    store.participants.push({ ticketId: created.value!.id, login: "approver@example.com", role: "Approver", isActive: true });
    await service.assign({ actor, occurredAt: new Date(), correlationId: "collab-second", ticketId: created.value!.id, teamId: 7, assigneeId: "new@example.com", collaboratorIds: ["new-collaborator@example.com"], expectedVersion: first.value!.version });

    expect(store.participants).toEqual(expect.arrayContaining([
      expect.objectContaining({ login: "old@example.com", role: "Collaborator", isActive: false }),
      expect.objectContaining({ login: "new-collaborator@example.com", role: "Collaborator", isActive: true }),
      expect.objectContaining({ login: "approver@example.com", role: "Approver", isActive: true }),
    ]));
  });

  it("rejects assignment before mutation when the assignee is outside the selected Team", async () => {
    const { service, store, assignmentEligibility } = createService();
    jest.spyOn(assignmentEligibility, "validate").mockResolvedValue({
      allowed: false,
      reason: "Primary assignee is not an active member of the selected Team.",
    });
    const assignPrimaryAssignee = jest.spyOn(store, "assignPrimaryAssignee");
    const update = jest.spyOn(store, "update");
    const created = await service.create({ actor, occurredAt: new Date(), correlationId: "corr-eligibility-create", subject: "A", description: "B", source: "Manual", requesterEmail: actor.email, customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident" });
    const triaged = await store.update(created.value!.id, { status: "Triage" });
    update.mockClear();

    const result = await service.assign({ actor, occurredAt: new Date(), correlationId: "corr-eligibility-assign", ticketId: created.value!.id, teamId: 7, assigneeId: "outsider@example.com", expectedVersion: triaged.version });

    expect(result).toMatchObject({ ok: false, code: "ValidationFailed" });
    expect(assignPrimaryAssignee).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it("fails closed without mutation when assignment eligibility cannot be loaded", async () => {
    const { service, store, assignmentEligibility } = createService();
    jest.spyOn(assignmentEligibility, "validate").mockRejectedValue(new Error("Team directory unavailable"));
    const assignPrimaryAssignee = jest.spyOn(store, "assignPrimaryAssignee");
    const update = jest.spyOn(store, "update");
    const created = await service.create({ actor, occurredAt: new Date(), correlationId: "corr-eligibility-error-create", subject: "A", description: "B", source: "Manual", requesterEmail: actor.email, customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident" });
    const triaged = await store.update(created.value!.id, { status: "Triage" });
    update.mockClear();

    const result = await service.assign({ actor, occurredAt: new Date(), correlationId: "corr-eligibility-error-assign", ticketId: created.value!.id, teamId: 7, assigneeId: "agent@example.com", expectedVersion: triaged.version });

    expect(result).toMatchObject({ ok: false, code: "DependencyUnavailable" });
    expect(assignPrimaryAssignee).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it("uses action-specific RBAC v2 codes across the create, triage, assign, and status flows", async () => {
    const { service, access } = createService();
    const created = await service.create({
      actor, occurredAt: new Date(), correlationId: "corr-rbac-create", subject: "A", description: "B", source: "Manual",
      requesterEmail: "user1@example.com", requesterName: "User One", customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident",
    });
    const triaged = await service.triage({ actor, occurredAt: new Date(), correlationId: "corr-rbac-triage", ticketId: created.value!.id, severityId: 3, priority: "P1", ticketType: "Incident", expectedVersion: created.value!.version });
    const assigned = await service.assign({ actor, occurredAt: new Date(), correlationId: "corr-rbac-assign", ticketId: created.value!.id, teamId: 7, assigneeId: "agent@example.com", expectedVersion: triaged.value?.version });
    await service.changeStatus({ actor, occurredAt: new Date(), correlationId: "corr-rbac-status", ticketId: created.value!.id, status: "InProgress", expectedVersion: assigned.value?.version });

    expect(access.actionCalls).toEqual(expect.arrayContaining([
      "ticket.create",
      "ticket.triage",
      "ticket.assign",
      "ticket.status.update",
    ]));
    expect(access.actionCalls).not.toContain("ticket.reassign");
  });

  it("keeps a triaged Ticket unassigned until the assignment command runs", async () => {
    const { service, routing } = createService();
    const suggestTeam = jest.spyOn(routing, "suggestTeam");
    const created = await service.create({
      actor, occurredAt: new Date(), correlationId: "corr-triage-state", subject: "A", description: "B", source: "Manual",
      requesterEmail: "user1@example.com", requesterName: "User One", customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident",
    });

    const triaged = await service.triage({
      actor, occurredAt: new Date(), correlationId: "corr-triage-state-2", ticketId: created.value!.id,
      severityId: 3, priority: "P1", ticketType: "Incident", expectedVersion: created.value!.version,
    });

    expect(triaged.ok).toBe(true);
    expect(triaged.value?.status).toBe("Triage");
    expect(triaged.value?.assignedTeamId).toBeUndefined();
    expect(triaged.value?.primaryAssigneeId).toBeUndefined();
    expect(suggestTeam).not.toHaveBeenCalled();
  });


  it("returns the assignment prerequisite when InProgress is requested too early", async () => {
    const { service, store } = createService();
    const created = await service.create({
      actor, occurredAt: new Date(), correlationId: "corr-prerequisite", subject: "A", description: "B", source: "Manual",
      requesterEmail: "user1@example.com", requesterName: "User One", customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident",
    });
    const triaged = await service.triage({
      actor, occurredAt: new Date(), correlationId: "corr-prerequisite-2", ticketId: created.value!.id,
      severityId: 3, priority: "P1", ticketType: "Incident", expectedVersion: created.value!.version,
    });
    const incompleteAssignment = await store.update(created.value!.id, {
      status: "Assigned",
      assignedTeamId: 7,
    });

    const result = await service.changeStatus({
      actor, occurredAt: new Date(), correlationId: "corr-prerequisite-3", ticketId: created.value!.id,
      status: "InProgress", expectedVersion: incompleteAssignment.version,
    });

    expect(result.code).toBe("TransitionConflict");
    expect(result.message).toBe("Assigned team and primary assignee are required before InProgress.");
    expect(triaged.value?.status).toBe("Triage");
  });

  it("requires dedicated resolve and cancel commands instead of status.update", async () => {
    const { service, store } = createService();
    const created = await service.create({
      actor, occurredAt: new Date(), correlationId: "corr-dedicated-status", subject: "A", description: "B", source: "Manual",
      requesterEmail: "user1@example.com", requesterName: "User One", customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident",
    });
    const inProgress = await store.update(created.value!.id, {
      status: "InProgress",
      assignedTeamId: 7,
      primaryAssigneeId: "agent@example.com",
    });

    const resolved = await service.changeStatus({
      actor, occurredAt: new Date(), correlationId: "corr-direct-resolve", ticketId: inProgress.id,
      status: "Resolved", expectedVersion: inProgress.version,
    });
    const cancelled = await service.changeStatus({
      actor, occurredAt: new Date(), correlationId: "corr-direct-cancel", ticketId: inProgress.id,
      status: "Cancelled", expectedVersion: inProgress.version,
    });

    expect(resolved).toEqual(expect.objectContaining({
      ok: false,
      code: "ValidationFailed",
      message: "Resolved status must be changed through the resolve command.",
    }));
    expect(cancelled).toEqual(expect.objectContaining({
      ok: false,
      code: "ValidationFailed",
      message: "Cancelled status must be changed through the cancel command.",
    }));
    expect((await store.getById(inProgress.id))?.status).toBe("InProgress");
  });

  it.each(["Closed", "PendingApproval"] as const)("requires a dedicated command instead of status.update for %s to InProgress", async (status) => {
    const { service, store } = createService();
    const created = await service.create({
      actor, occurredAt: new Date(), correlationId: `corr-${status}-create`, subject: "A", description: "B", source: "Manual",
      requesterEmail: actor.email, customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident",
    });
    const current = await store.update(created.value!.id, {
      status,
      assignedTeamId: 7,
      primaryAssigneeId: "agent@example.com",
      approvalStatus: status === "PendingApproval" ? "Pending" : "NotRequired",
    });

    const result = await service.changeStatus({
      actor,
      occurredAt: new Date(),
      correlationId: `corr-${status}-generic-in-progress`,
      ticketId: current.id,
      status: "InProgress",
      expectedVersion: current.version,
    });

    expect(result).toMatchObject({ ok: false, code: "TransitionConflict" });
    expect((await store.getById(current.id))?.status).toBe(status);
  });

  it("rejects triage and assignment outside their workflow states", async () => {
    const { service, store } = createService();
    const created = await service.create({
      actor, occurredAt: new Date(), correlationId: "corr-command-guard-create", subject: "A", description: "B", source: "Manual",
      requesterEmail: actor.email, customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident",
    });
    const closed = await store.update(created.value!.id, { status: "Closed" });

    const triage = await service.triage({
      actor, occurredAt: new Date(), correlationId: "corr-command-guard-triage", ticketId: closed.id,
      severityId: 3, priority: "P1", ticketType: "Incident", expectedVersion: closed.version,
    });
    const assignment = await service.assign({
      actor, occurredAt: new Date(), correlationId: "corr-command-guard-assign", ticketId: closed.id,
      teamId: 7, assigneeId: "agent@example.com", expectedVersion: closed.version,
    });

    expect(triage).toMatchObject({ ok: false, code: "TransitionConflict" });
    expect(assignment).toMatchObject({ ok: false, code: "TransitionConflict" });
    expect((await store.getById(closed.id))?.status).toBe("Closed");
  });

  it("rejects Worklog and milestone outside InProgress", async () => {
    const { service, store, sla } = createService();
    const created = await service.create({
      actor, occurredAt: new Date(), correlationId: "corr-active-command-create", subject: "A", description: "B", source: "Manual",
      requesterEmail: actor.email, customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident",
    });

    const worklog = await service.recordWorklog({
      actor, occurredAt: new Date(), correlationId: "corr-invalid-worklog", ticketId: created.value!.id,
      expectedVersion: created.value!.version, content: "Should not persist", durationMinutes: 5,
    });
    const milestone = await service.recordMilestone({
      actor, occurredAt: new Date(), correlationId: "corr-invalid-milestone", ticketId: created.value!.id,
      expectedVersion: created.value!.version, milestone: "Onsite",
    });

    expect(worklog).toMatchObject({ ok: false, code: "TransitionConflict" });
    expect(milestone).toMatchObject({ ok: false, code: "TransitionConflict" });
    expect(store.activities.some((activity) => activity.type === "Worklog")).toBe(false);
    expect(sla.calls).not.toContain(`milestone:${created.value!.id}:Onsite`);

    const inProgress = await store.update(created.value!.id, {
      status: "InProgress",
      assignedTeamId: 7,
      primaryAssigneeId: "agent@example.com",
    });
    const validWorklog = await service.recordWorklog({
      actor, occurredAt: new Date(), correlationId: "corr-valid-worklog", ticketId: inProgress.id,
      expectedVersion: inProgress.version, content: "Valid worklog", durationMinutes: 5,
    });
    const validMilestone = await service.recordMilestone({
      actor, occurredAt: new Date(), correlationId: "corr-valid-milestone", ticketId: inProgress.id,
      expectedVersion: inProgress.version, milestone: "Onsite",
    });
    expect(validWorklog.ok).toBe(true);
    expect(validMilestone.ok).toBe(true);
  });

  it("does not query SLA while creating a Ticket", async () => {
    const { service, sla, store } = createService();
    sla.validateConfiguration = async () => { throw new Error("SharePoint SLA query failed."); };
    const result = await service.create({ actor, occurredAt: new Date(), correlationId: "corr-preflight", subject: "A", description: "B", source: "Manual", requesterEmail: "user1@example.com", requesterName: "User One", customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident" });
    expect(result.ok).toBe(true);
    expect(result.value?.status).toBe("New");
    expect(result.value?.slaSnapshot).toBeUndefined();
    expect(await store.list()).toHaveLength(1);
  });

  it("checks the resolved create scope before allocating a ticket number", async () => {
    const { service, store, sla, access } = createService();
    const allocator = { allocate: jest.fn(async () => "TSS-202608-0001") } as any;
    const scopedService = new TicketCommandService(
      store,
      {
        canPerform: jest.fn(async (_actor, resource, action) =>
          action !== "ticket.create" || !resource),
      },
      new MockTicketMasterDataGateway(),
      sla as any,
      new MockTicketNotificationGateway(),
      undefined,
      () => new Date("2026-08-01T00:00:00.000Z"),
      undefined,
      undefined,
      allocator,
    );
    const result = await scopedService.create({
      actor, occurredAt: new Date(), correlationId: "scope-denied", subject: "A", description: "B", source: "Manual",
      requesterEmail: "user1@example.com", requesterName: "User One", customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident",
    });

    expect(result.code).toBe("Forbidden");
    expect(allocator.allocate).not.toHaveBeenCalled();
    expect(sla.calls).not.toContain("start:1");
    expect(await store.list()).toHaveLength(0);
    expect(access.actionCalls).toEqual([]);
  });

  it("ignores SLA mapping state until the Ticket is classified", async () => {
    const { service, sla, store } = createService();
    sla.validateConfiguration = async () => ({ state: "NotConfigured" });

    const result = await service.create({ actor, occurredAt: new Date(), correlationId: "corr-not-configured", subject: "A", description: "B", source: "Manual", requesterEmail: "user1@example.com", requesterName: "User One", customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident" });

    expect(result.ok).toBe(true);
    expect(result.value?.status).toBe("New");
    expect(result.value?.slaSnapshot).toBeUndefined();
    expect(result.warning).toBeUndefined();
    expect(sla.calls).not.toContain("start:1");
    expect(await store.list()).toHaveLength(1);
  });

  it("keeps the classified Ticket and returns a warning when SLA start fails during triage", async () => {
    const { service, sla, store } = createService();
    sla.start = async () => { throw new Error("TSS_TicketSLA write failed."); };
    const created = await service.create({ actor, occurredAt: new Date(), correlationId: "corr-compensate", subject: "A", description: "B", source: "Manual", requesterEmail: "user1@example.com", requesterName: "User One", customerId: 1, projectId: 2 });
    const result = await service.triage({ actor, occurredAt: new Date(), correlationId: "corr-compensate-triage", ticketId: created.value!.id, severityId: 3, priority: "P1", ticketType: "Incident", expectedVersion: created.value!.version });
    const tickets = await store.list();
    expect(result.ok).toBe(true);
    expect(result.code).toBe("CompletedWithWarnings");
    expect(result.warning).toContain("SLA");
    expect(tickets).toHaveLength(1);
    expect(tickets[0].status).toBe("Triage");
  });

  it("starts SLA after classification succeeds", async () => {
    const { service, sla } = createService();
    const created = await service.create({ actor, occurredAt: new Date(), correlationId: "corr-sla-start", subject: "A", description: "B", source: "Manual", requesterEmail: "user1@example.com", customerId: 1, projectId: 2 });
    const result = await service.triage({ actor, occurredAt: new Date(), correlationId: "corr-sla-start-triage", ticketId: created.value!.id, severityId: 3, priority: "P1", ticketType: "Incident", expectedVersion: created.value!.version });

    expect(result.ok).toBe(true);
    expect(result.value?.status).toBe("Triage");
    expect(result.value?.slaSnapshot?.state).toBe("OnTrack");
    expect(sla.calls).toContain(`start:${created.value!.id}`);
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

  it("keeps the Ticket unchanged and journals a retry when SLA fails", async () => {
    const store = new MockTicketStore();
    const sla = new MockTicketSlaGateway();
    sla.signalMilestone = async () => { throw new Error("Business calendar unavailable."); };
    const service = new TicketCommandService(
      store,
      new MockTicketAccessGateway(),
      new MockTicketMasterDataGateway(),
      sla,
      new MockTicketNotificationGateway(),
      undefined,
      () => new Date("2026-08-01T00:00:00.000Z"),
      new MockTicketClosureFormGateway(),
      undefined,
    );
    const created = await service.create({
      actor,
      occurredAt: new Date("2026-08-01T00:00:00.000Z"),
      correlationId: "corr-resolve-side-effect",
      subject: "A",
      description: "B",
      source: "Manual",
      requesterEmail: "user1@example.com",
      requesterName: "User One",
      customerId: 1,
      projectId: 2,
      severityId: 3,
      priority: "P1",
      ticketType: "Incident",
    });
    const inProgress = await store.update(created.value!.id, {
      status: "InProgress",
      severityId: 3,
      assignedTeamId: 7,
      primaryAssigneeId: "agent@example.com",
    });
    const result = await service.resolve({
      actor,
      occurredAt: new Date("2026-08-01T01:00:00.000Z"),
      correlationId: "corr-resolve-side-effect-2",
      ticketId: inProgress.id,
      rootCause: "Cause",
      workaround: "Workaround",
      resolution: "Resolution",
      closureFormResponseId: 20,
      expectedVersion: inProgress.version,
    });

    expect(result).toEqual(expect.objectContaining({ ok: false, code: "RetryRequired" }));
    expect((await store.getById(inProgress.id))?.status).toBe("InProgress");
    expect(store.activities.some((item) => item.type === "Status" && item.persistenceState === "Pending")).toBe(true);

    sla.signalMilestone = async () => undefined;
    const reconciled = await service.reconcilePendingSla({
      actor,
      occurredAt: new Date("2026-08-01T01:05:00.000Z"),
      correlationId: "corr-resolve-reconcile",
      ticketId: inProgress.id,
      mode: "UserConfirmed",
    });
    expect(reconciled.ok).toBe(true);
    expect((await store.getById(inProgress.id))?.status).toBe("Resolved");
    expect(store.activities.filter((item) => item.persistenceState === "Pending")).toHaveLength(0);

  });

  it("cancels an untriaged New Ticket without signalling SLA it never started", async () => {
    const { service, sla, store } = createService();
    const signalled: string[] = [];
    sla.signalMilestone = async (_ticketId, milestone) => {
      signalled.push(milestone);
      throw new Error("Ticket has an invalid SeverityId lookup.");
    };
    const created = await service.create({
      actor, occurredAt: new Date(), correlationId: "corr-cancel-new", subject: "A", description: "B", source: "Manual",
      requesterEmail: actor.email, customerId: 1, projectId: 2,
    });
    expect(created.value?.severityId).toBeUndefined();

    const result = await service.cancel({
      actor, occurredAt: new Date(), correlationId: "corr-cancel-new-2", ticketId: created.value!.id,
      reason: "Duplicate", expectedVersion: created.value!.version,
    });

    expect(result).toMatchObject({ ok: true });
    expect(signalled).toEqual([]);
    expect((await store.getById(created.value!.id))?.status).toBe("Cancelled");
    expect(store.activities.filter((item) => item.persistenceState === "Pending")).toHaveLength(0);
  });

  it.each(["Resolved", "Closed", "Cancelled"] as const)("rejects scope correction on %s Tickets", async (status) => {
    const { service, store } = createService();
    const created = await service.create({
      actor, occurredAt: new Date(), correlationId: `corr-correct-${status}-create`,
      subject: "Unknown device", description: "Out of scope", source: "Manual",
      requesterEmail: actor.email, serialNumber: `SN-${status}`, scopeStatus: "OutOfScope",
    });
    const terminal = await store.update(created.value!.id, { status });
    const result = await service.correctScope({
      actor, occurredAt: new Date(), correlationId: `corr-correct-${status}`,
      ticketId: terminal.id, expectedVersion: terminal.version,
      customerId: 1, projectId: 2, reason: "Correct scope",
    });
    expect(result).toMatchObject({ ok: false, code: "TransitionConflict" });
    expect((await store.getById(terminal.id))?.status).toBe(status);
  });

  it("reopens an unassigned cancelled Ticket to New", async () => {
    const { service, store, sla } = createService();
    const created = await service.create({
      actor, occurredAt: new Date(), correlationId: "corr-reopen-new-create", subject: "A", description: "B", source: "Manual",
      requesterEmail: actor.email, customerId: 1, projectId: 2,
    });
    const cancelled = await service.cancel({
      actor, occurredAt: new Date(), correlationId: "corr-reopen-new-cancel", ticketId: created.value!.id,
      reason: "Duplicate", expectedVersion: created.value!.version,
    });
    expect(cancelled.ok).toBe(true);

    const reopenedAt = new Date();
    const reopened = await service.reopen({
      actor, occurredAt: reopenedAt, correlationId: "corr-reopen-new", ticketId: created.value!.id,
      reason: "Needs work", expectedVersion: cancelled.value!.version,
    });
    expect(reopened).toMatchObject({ ok: true, value: { status: "New" } });
    expect((await store.getById(created.value!.id))?.status).toBe("New");
    const startSla = jest.spyOn(sla, "start");
    const triaged = await service.triage({
      actor, occurredAt: new Date(), correlationId: "corr-reopen-new-triage", ticketId: created.value!.id,
      severityId: 3, priority: "P1", ticketType: "Incident", expectedVersion: reopened.value!.version,
    });
    expect(triaged.ok).toBe(true);
    expect(startSla).toHaveBeenCalledWith(expect.objectContaining({ createdAt: reopenedAt }));
  });

  it("clears previous SLA milestone timestamps when reopening a cancelled Ticket", async () => {
    const { service, store } = createService();
    const created = await service.create({
      actor, occurredAt: new Date(), correlationId: "corr-restart-create", subject: "A", description: "B", source: "Manual",
      requesterEmail: actor.email, customerId: 1, projectId: 2,
    });
    const responded = await store.update(created.value!.id, {
      firstResponseAt: new Date("2026-09-01T01:00:00.000Z"),
      onsiteAt: new Date("2026-09-01T02:00:00.000Z"),
    });
    const cancelled = await service.cancel({
      actor, occurredAt: new Date(), correlationId: "corr-restart-cancel", ticketId: responded.id,
      reason: "Duplicate", expectedVersion: responded.version,
    });
    const reopened = await service.reopen({
      actor, occurredAt: new Date(), correlationId: "corr-restart-reopen", ticketId: responded.id,
      reason: "Needs work", expectedVersion: cancelled.value!.version,
    });
    expect(reopened.ok).toBe(true);
    expect(reopened.value?.firstResponseAt).toBeNull();
    expect(reopened.value?.onsiteAt).toBeNull();
  });

  it("clears previous SLA milestone timestamps when reopening a closed Ticket", async () => {
    const { service, store } = createService();
    const created = await service.create({
      actor, occurredAt: new Date(), correlationId: "corr-reopen-closed-create", subject: "A", description: "B", source: "Manual",
      requesterEmail: actor.email, customerId: 1, projectId: 2,
    });
    const closed = await store.update(created.value!.id, {
      status: "Closed",
      severityId: 3,
      assignedTeamId: 7,
      primaryAssigneeId: "agent@example.com",
      firstResponseAt: new Date("2026-09-01T01:00:00.000Z"),
      resolvedAt: new Date("2026-09-01T02:00:00.000Z"),
      closedAt: new Date("2026-09-01T03:00:00.000Z"),
    });
    const reopened = await service.reopen({
      actor, occurredAt: new Date(), correlationId: "corr-reopen-closed", ticketId: closed.id,
      reason: "Needs additional work", expectedVersion: closed.version,
    });
    expect(reopened).toMatchObject({ ok: true, value: { status: "InProgress" } });
    expect(reopened.value?.firstResponseAt).toBeNull();
    expect(reopened.value?.resolvedAt).toBeNull();
    expect(reopened.value?.closedAt).toBeNull();
  });

  it("reconciles a committed Waiting transition without replaying SLA or creating another journal", async () => {
    const { service, sla, store } = createService();
    const created = await service.create({
      actor,
      occurredAt: new Date("2026-08-01T00:00:00.000Z"),
      correlationId: "corr-waiting-idempotent-create",
      subject: "A",
      description: "B",
      source: "Manual",
      requesterEmail: "user1@example.com",
      requesterName: "User One",
      customerId: 1,
      projectId: 2,
      severityId: 3,
      priority: "P1",
      ticketType: "Incident",
    });
    const inProgress = await store.update(created.value!.id, {
      status: "InProgress",
      severityId: 3,
      assignedTeamId: 7,
      primaryAssigneeId: "agent@example.com",
    });
    const markCompleted = store.updateActivityPersistenceState.bind(store);
    let failJournalCompletion = true;
    store.updateActivityPersistenceState = async (activityId, state, expectedVersion) => {
      if (failJournalCompletion) {
        failJournalCompletion = false;
        throw new Error("Activity ETag changed after Ticket update.");
      }
      return markCompleted(activityId, state, expectedVersion);
    };

    const first = await service.changeStatus({
      actor,
      occurredAt: new Date("2026-08-01T01:00:00.000Z"),
      correlationId: "corr-waiting-idempotent",
      ticketId: inProgress.id,
      status: "Waiting",
      waitingReason: "Customer",
      expectedVersion: inProgress.version,
    });

    expect(first).toEqual(expect.objectContaining({ ok: true, code: "CompletedWithWarnings" }));
    expect((await store.getById(inProgress.id))?.status).toBe("Waiting");
    expect(sla.calls.filter((call) => call === `pause:${inProgress.id}:Customer`)).toHaveLength(1);
    expect(store.activities.filter((item) => item.persistenceState === "Pending")).toHaveLength(1);

    const reconciled = await service.reconcilePendingSla({
      actor,
      occurredAt: new Date("2026-08-01T01:05:00.000Z"),
      correlationId: "corr-waiting-reconcile",
      ticketId: inProgress.id,
      mode: "UserConfirmed",
    });

    expect(reconciled).toEqual(expect.objectContaining({ ok: true }));
    expect((await store.getById(inProgress.id))?.status).toBe("Waiting");
    expect((await store.getById(inProgress.id))?.waitingReason).toBe("Customer");
    expect(sla.calls.filter((call) => call === `pause:${inProgress.id}:Customer`)).toHaveLength(1);
    expect(store.activities.filter((item) => item.persistenceState === "Pending")).toHaveLength(0);
    expect(store.activities.filter((item) => item.idempotencyKey.startsWith("ticket-sla:")).map((item) => item.idempotencyKey)).toHaveLength(1);
  });

  it("persists Worklog links and uploads files against the Activity item", async () => {
    const store = new MockTicketStore();
    const activityAttachments: ITicketActivityAttachmentGateway = {
      list: jest.fn().mockResolvedValue([]),
      upload: jest.fn().mockResolvedValue({ fileName: "evidence.pdf", serverRelativeUrl: "/evidence.pdf", absoluteUrl: "https://tenant/evidence.pdf" }),
    };
    const sla = new MockTicketSlaGateway();
    const service = new TicketCommandService(
      store,
      new MockTicketAccessGateway(),
      new MockTicketMasterDataGateway(),
      sla,
      new MockTicketNotificationGateway(),
      new MockTicketRoutingGateway(),
      undefined,
      undefined,
      undefined,
      undefined,
      activityAttachments,
    );
    const created = await service.create({ actor, occurredAt: new Date(), correlationId: "worklog-create", subject: "A", description: "B", source: "Manual", requesterEmail: actor.email, customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident" });
    const inProgress = await store.update(created.value!.id, { status: "InProgress", assignedTeamId: 7, primaryAssigneeId: actor.userId });
    const result = await service.recordWorklog({
      actor,
      occurredAt: new Date(),
      correlationId: "worklog-1",
      idempotencyKey: "worklog-key-1",
      ticketId: created.value!.id,
      expectedVersion: inProgress.version,
      content: "Collected logs",
      durationMinutes: 30,
      links: [{ url: "https://example.test/runbook", label: "Runbook" }],
      attachments: [{ name: "evidence.pdf", file: new ArrayBuffer(1), size: 1, contentType: "application/pdf" }],
    });

    expect(result.ok).toBe(true);
    expect(result.code).toBeUndefined();
    expect(store.activities).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: "Worklog", durationMinutes: 30, linksJson: JSON.stringify([{ url: "https://example.test/runbook", label: "Runbook" }]), persistenceState: "Completed" }),
    ]));
    expect(activityAttachments.upload).toHaveBeenCalledWith(expect.any(Number), "evidence.pdf", expect.any(ArrayBuffer));
  });

  it("keeps the Worklog and returns a warning when an attachment is invalid", async () => {
    const { service, store } = createService();
    const created = await service.create({ actor, occurredAt: new Date(), correlationId: "worklog-invalid-create", subject: "A", description: "B", source: "Manual", requesterEmail: actor.email, customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident" });
    const inProgress = await store.update(created.value!.id, { status: "InProgress", assignedTeamId: 7, primaryAssigneeId: actor.userId });
    const result = await service.recordWorklog({
      actor,
      occurredAt: new Date(),
      correlationId: "worklog-invalid",
      ticketId: created.value!.id,
      expectedVersion: inProgress.version,
      content: "Saved without file",
      durationMinutes: 10,
      attachments: [{ name: "malware.exe", file: new ArrayBuffer(1), size: 1 }],
    });
    expect(result).toEqual(expect.objectContaining({ ok: true, code: "CompletedWithWarnings" }));
    expect(result.warning).toContain("không hợp lệ");
    expect(store.activities).toEqual(expect.arrayContaining([expect.objectContaining({ type: "Worklog", content: "Saved without file" })]));
  });

  it("keeps the Worklog and warns when a link is not http(s)", async () => {
    const { service, store } = createService();
    const created = await service.create({ actor, occurredAt: new Date(), correlationId: "worklog-invalid-link-create", subject: "A", description: "B", source: "Manual", requesterEmail: actor.email, customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident" });
    const inProgress = await store.update(created.value!.id, { status: "InProgress", assignedTeamId: 7, primaryAssigneeId: actor.userId });
    const result = await service.recordWorklog({
      actor,
      occurredAt: new Date(),
      correlationId: "worklog-invalid-link",
      ticketId: created.value!.id,
      expectedVersion: inProgress.version,
      content: "Saved without invalid link",
      durationMinutes: 10,
      links: [{ url: "javascript:alert(1)", label: "unsafe" }],
    });
    expect(result).toEqual(expect.objectContaining({ ok: true, code: "CompletedWithWarnings" }));
    expect(store.activities).toEqual(expect.arrayContaining([expect.objectContaining({ type: "Worklog", linksJson: "[]" })]));
  });

  it("creates an immutable correction and rejects correction without permission", async () => {
    const { service, store, access } = createService();
    const created = await service.create({ actor, occurredAt: new Date(), correlationId: "worklog-correction-create", subject: "A", description: "B", source: "Manual", requesterEmail: actor.email, customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident" });
    const inProgress = await store.update(created.value!.id, { status: "InProgress", assignedTeamId: 7, primaryAssigneeId: actor.userId });
    const worklog = await service.recordWorklog({ actor, occurredAt: new Date(), correlationId: "worklog-original", ticketId: created.value!.id, expectedVersion: inProgress.version, content: "Original", durationMinutes: 60 });
    const source = store.activities.find((item) => item.type === "Worklog");
    expect(source).toBeDefined();

    const deniedAccess = jest.spyOn(access, "canPerform").mockImplementation(async (_actor, _ticket, action) => action !== "ticket.worklog.correct");
    const denied = await service.correctWorklog({ actor, occurredAt: new Date(), correlationId: "correction-denied", ticketId: created.value!.id, sourceActivityId: source!.id, content: "Corrected", durationMinutes: 30, correctionReason: "Typo", });
    expect(denied.code).toBe("Forbidden");
    deniedAccess.mockRestore();

    const corrected = await service.correctWorklog({ actor, occurredAt: new Date(), correlationId: "correction-allowed", ticketId: created.value!.id, sourceActivityId: source!.id, content: "Corrected", durationMinutes: 30, correctionReason: "Typo" });
    expect(corrected.ok).toBe(true);
    const worklogActivities = store.activities.filter((item) => item.type === "Worklog" || item.type === "WorklogCorrection");
    expect(worklogActivities).toHaveLength(2);
    expect(worklogActivities[0].content).toBe("Original");
    expect(worklogActivities[1]).toEqual(expect.objectContaining({ type: "WorklogCorrection", durationMinutes: 30 }));
    expect(JSON.parse(worklogActivities[1].newValueJson || "{}")).toEqual(expect.objectContaining({ correctionOfActivityId: source!.id, correctionReason: "Typo" }));
    expect(worklog.ok).toBe(true);
  });

  it("retries pending Worklog attachments without creating a second Activity", async () => {
    const store = new MockTicketStore();
    const activityAttachments: ITicketActivityAttachmentGateway = {
      list: jest.fn().mockResolvedValue([]),
      upload: jest.fn().mockRejectedValueOnce(new Error("temporary upload failure")).mockResolvedValue({ fileName: "evidence.pdf", serverRelativeUrl: "/evidence.pdf", absoluteUrl: "https://tenant/evidence.pdf" }),
    };
    const service = new TicketCommandService(store, new MockTicketAccessGateway(), new MockTicketMasterDataGateway(), new MockTicketSlaGateway(), new MockTicketNotificationGateway(), new MockTicketRoutingGateway(), undefined, undefined, undefined, undefined, activityAttachments);
    const created = await service.create({ actor, occurredAt: new Date(), correlationId: "retry-create", subject: "A", description: "B", source: "Manual", requesterEmail: actor.email, customerId: 1, projectId: 2, severityId: 3, priority: "P1", ticketType: "Incident" });
    const inProgress = await store.update(created.value!.id, { status: "InProgress", assignedTeamId: 7, primaryAssigneeId: actor.userId });
    const first = await service.recordWorklog({ actor, occurredAt: new Date(), correlationId: "retry-worklog", ticketId: created.value!.id, expectedVersion: inProgress.version, content: "Pending file", durationMinutes: 5, idempotencyKey: "retry-worklog-key", attachments: [{ name: "evidence.pdf", file: new ArrayBuffer(1), size: 1 }] });
    expect(first.code).toBe("CompletedWithWarnings");
    const activityId = store.activities.find((item) => item.type === "Worklog")!.id;
    const retry = await service.retryWorklogAttachments({ actor, occurredAt: new Date(), correlationId: "retry-file", ticketId: created.value!.id, activityId, attachments: [{ name: "evidence.pdf", file: new ArrayBuffer(1), size: 1 }] });
    expect(retry.ok).toBe(true);
    const worklog = store.activities.find((item) => item.id === activityId);
    expect(worklog).toBeDefined();
    expect(store.activities.filter((item) => item.type === "Worklog")).toHaveLength(1);
    expect(worklog!.persistenceState).toBe("Completed");
  });
});


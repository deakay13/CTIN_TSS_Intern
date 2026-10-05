import type {
  IRmaAuthorizationPort,
  IRmaTicketPort,
  IRmaVendorCommunicationPort,
} from "@features/rma/contracts/IRmaIntegrationPorts";
import type { IRmaCase, IRmaCaseCreateRecord } from "@features/rma/domain/RmaTypes";
import { InMemoryRmaCaseRepository, InMemoryRmaEventRepository } from "@features/rma/repositories/mock/InMemoryRmaRepositories";
import type { IRmaPostCommitEffects } from "@features/rma/services/RmaCaseService";
import { RmaWorkflowService } from "@features/rma/services/RmaWorkflowService";

const actor = { email: "engineer@ctin.vn", displayName: "Kỹ sư A", employeeId: 17 };
const baseRecord: IRmaCaseCreateRecord = {
  code: "RMA-20260828-B8C3B732",
  ticketId: 42,
  customerId: 2,
  projectId: 3,
  oldDeviceId: 501,
  oldSerialSnapshot: "OLD-01",
  ownerId: 17,
  vendorId: 7,
  vendorSrNumber: "SR-100",
  rmaCreatedAt: "2026-08-20",
  outcomeType: "Pending",
  status: "Draft",
  activeDeviceKey: "DEVICE:501",
  openOperationKey: "b8c3b732-e93b-4b06-9f6a-92db150c02c5",
  consistencyState: "Consistent",
};

class Authorization implements IRmaAuthorizationPort {
  public denied = new Set<string>();
  public async evaluate(_email: string, action: string): Promise<boolean> { return !this.denied.has(action); }
  public async evaluateMany(_email: string, actions: readonly any[]): Promise<any> {
    return Object.fromEntries(actions.map((action) => [action, !this.denied.has(action)]));
  }
  public async evaluateResources(_email: string, action: string, resources: readonly any[]): Promise<readonly boolean[]> {
    return resources.map(() => !this.denied.has(action));
  }
}

class Tickets implements IRmaTicketPort {
  public readonly snapshot = {
    id: 42, code: "TSS-0042", status: "Waiting", customerId: 2, projectId: 3,
    participantEmails: [] as string[], slaState: "Running",
  };
  public readonly activities: any[] = [];
  public async getById(_ticketId?: number): Promise<any> { return { ...this.snapshot }; }
  public async appendActivity(input: any): Promise<void> { this.activities.push(input); }
}

class Communication implements IRmaVendorCommunicationPort {
  public readonly resolveEvidence = jest.fn().mockResolvedValue([]);
  public async getLinkedThread(): Promise<any> { return { state: "Available" }; }
  public async listEvidenceCandidates(): Promise<any[]> { return []; }
}

class Effects implements IRmaPostCommitEffects {
  public readonly calls: any[] = [];
  public async run(input: any): Promise<void> { this.calls.push(input); }
}

const fixture = async (overrides: Partial<IRmaCaseCreateRecord> = {}) => {
  const cases = new InMemoryRmaCaseRepository();
  const events = new InMemoryRmaEventRepository();
  const auth = new Authorization();
  const tickets = new Tickets();
  const communication = new Communication();
  const effects = new Effects();
  const mdm = {
    getDeviceById: jest.fn(async (id: number) => id === 502 ? {
      id: 502, code: "DEV-502", serialNumber: " new-old-02 ", normalizedSerial: "NEW-OLD-02",
      status: "Operating", projectIds: [3],
    } : undefined),
    getProjectById: jest.fn(async (id: number) => id === 3 ? {
      id: 3, code: "PRJ-3", customerId: 2, deviceIds: [501, 502],
    } : undefined),
    normalizeSerial: (value: string) => value.trim().toUpperCase(),
  };
  const initial = await cases.create({ ...baseRecord, ...overrides });
  const service = new RmaWorkflowService(
    cases,
    events,
    auth,
    tickets,
    communication,
    effects,
    () => new Date("2026-08-28T08:00:00.000Z"),
    mdm,
  );
  return { service, cases, events, auth, tickets, communication, effects, mdm, initial };
};

describe("RmaWorkflowService", () => {
  test("reads the Case and operation Event only once on a normal transition", async () => {
    const { service, cases, events, initial } = await fixture();
    const getCase = jest.spyOn(cases, "getById");
    const getEvent = jest.spyOn(events, "getByOperationKey");

    await service.submitToVendor({
      actor, rmaCaseId: initial.id, expectedVersion: initial.version,
      operationKey: "single-read", occurredAt: "2026-08-21",
    });

    expect(getCase).toHaveBeenCalledTimes(1);
    expect(getEvent).toHaveBeenCalledTimes(1);
  });

  test("requires a meaningful vendor note or verified communication evidence before processing", async () => {
    const shortReasonFixture = await fixture({
      status: "SubmittedToVendor",
      submittedToVendorAt: "2026-08-21",
    });

    await expect(shortReasonFixture.service.startVendorProcessing({
      actor, rmaCaseId: shortReasonFixture.initial.id, expectedVersion: shortReasonFixture.initial.version,
      operationKey: "short-processing", occurredAt: "2026-08-22", reason: "no",
    })).rejects.toMatchObject({ code: "RMA_REQUIRED_FIELD_MISSING" });

    const evidenceFixture = await fixture({
      status: "SubmittedToVendor",
      submittedToVendorAt: "2026-08-21",
    });
    evidenceFixture.communication.resolveEvidence.mockResolvedValue([{
      referenceKey: "vendor-msg-1", source: "TicketCommunication", threadKey: "thread-1",
      messageKey: "message-1", label: "Phản hồi hãng", occurredAt: "2026-08-22T08:00:00.000Z",
    }]);

    await expect(evidenceFixture.service.startVendorProcessing({
      actor, rmaCaseId: evidenceFixture.initial.id, expectedVersion: evidenceFixture.initial.version,
      operationKey: "evidence-processing", occurredAt: "2026-08-22", communicationReferenceKeys: ["vendor-msg-1"],
    })).resolves.toMatchObject({ status: "VendorProcessing" });
  });

  test("executes the Repair branch and emits InstallationVerified plus Closed once", async () => {
    const { service, events, initial } = await fixture();
    const submitted = await service.submitToVendor({
      actor, rmaCaseId: initial.id, expectedVersion: initial.version,
      operationKey: "op-submit", occurredAt: "2026-08-21",
    });
    const processing = await service.startVendorProcessing({
      actor, rmaCaseId: submitted.id, expectedVersion: submitted.version,
      operationKey: "op-processing", occurredAt: "2026-08-22", reason: "Hãng xác nhận tiếp nhận",
    });
    const received = await service.receiveGoodDevice({
      actor, rmaCaseId: processing.id, expectedVersion: processing.version,
      operationKey: "op-received", occurredAt: "2026-08-23", outcomeType: "Repair",
    });
    const closed = await service.completeRepair({
      actor, rmaCaseId: received.id, expectedVersion: received.version,
      operationKey: "op-install", occurredAt: "2026-08-24",
    });

    expect(closed).toMatchObject({
      status: "Closed",
      outcomeType: "Repair",
      customerInstalledAt: "2026-08-24",
      activeDeviceKey: undefined,
    });
    expect((await events.listPage(closed.id)).items.map((event) => event.eventType)).toEqual([
      "SubmittedToVendor", "VendorProcessingStarted", "GoodDeviceReceived", "InstallationVerified", "Closed",
    ]);
    expect(await service.completeRepair({
      actor, rmaCaseId: closed.id, expectedVersion: closed.version,
      operationKey: "op-install", occurredAt: "2026-08-24",
    })).toEqual(closed);
  });

  test("keeps Replacement open after install and closes only after defective return", async () => {
    const { service, cases, initial } = await fixture({
      status: "VendorProcessing",
      outcomeType: "Pending",
      submittedToVendorAt: "2026-08-21",
      vendorProcessingAt: "2026-08-22",
    });
    const received = await service.receiveGoodDevice({
      actor, rmaCaseId: initial.id, expectedVersion: initial.version,
      operationKey: "op-new", occurredAt: "2026-08-23", outcomeType: "Replacement", newSerialCandidate: "new-01",
    });
    const installed = await cases.update(received.id, {
      status: "InstalledAndVerified",
      customerInstalledAt: "2026-08-24",
      newDeviceId: 777,
    }, received.version);
    const defective = await service.receiveDefectiveDevice({
      actor, rmaCaseId: installed.id, expectedVersion: installed.version,
      operationKey: "op-defective", occurredAt: "2026-08-25",
    });
    expect(defective.status).toBe("DefectiveDeviceReceived");
    const closed = await service.returnDefectiveDevice({
      actor, rmaCaseId: defective.id, expectedVersion: defective.version,
      operationKey: "op-return", occurredAt: "2026-08-26",
    });
    expect(closed).toMatchObject({
      status: "Closed",
      defectiveDeviceReturnedAt: "2026-08-26",
      activeDeviceKey: undefined,
    });
  });

  test("rejects future dates, invalid transitions and missing permissions", async () => {
    const { service, auth, initial } = await fixture();
    await expect(service.submitToVendor({
      actor, rmaCaseId: initial.id, expectedVersion: initial.version,
      operationKey: "future", occurredAt: "2026-08-29",
    })).rejects.toMatchObject({ code: "RMA_FUTURE_DATE_NOT_ALLOWED" });

    auth.denied.add("rma.transition");
    await expect(service.submitToVendor({
      actor, rmaCaseId: initial.id, expectedVersion: initial.version,
      operationKey: "denied", occurredAt: "2026-08-21",
    })).rejects.toMatchObject({ code: "RMA_PERMISSION_DENIED" });
  });

  test("resolves Communication evidence immediately before event creation and strips URLs", async () => {
    const { service, communication, events, initial } = await fixture();
    communication.resolveEvidence.mockResolvedValue([{
      referenceKey: "ref-1", source: "TicketCommunication", threadKey: "thread-1",
      messageKey: "message-1", label: "Phản hồi hãng", occurredAt: "2026-08-21T07:00:00.000Z",
      url: "https://must-not-persist.example/file",
    }]);
    const submitted = await service.submitToVendor({
      actor, rmaCaseId: initial.id, expectedVersion: initial.version,
      operationKey: "with-evidence", occurredAt: "2026-08-21", communicationReferenceKeys: ["ref-1"],
    });
    expect(submitted.status).toBe("SubmittedToVendor");
    const event = (await events.listPage(initial.id)).items[0];
    expect(event.evidenceJson).toContain("ref-1");
    expect(event.evidenceJson).not.toContain("must-not-persist");

    const next = await fixture();
    next.communication.resolveEvidence.mockResolvedValue([]);
    await expect(next.service.submitToVendor({
      actor, rmaCaseId: next.initial.id, expectedVersion: next.initial.version,
      operationKey: "bad-evidence", occurredAt: "2026-08-21", communicationReferenceKeys: ["unknown"],
    })).rejects.toMatchObject({ code: "RMA_COMMUNICATION_REFERENCE_INVALID" });
    expect((await next.events.listPage(next.initial.id)).items).toEqual([]);
  });

  test("reject and cancel are terminal, preserve Ticket/SLA snapshots, and reopen reclaims the active key", async () => {
    const rejectedFixture = await fixture({ status: "SubmittedToVendor", submittedToVendorAt: "2026-08-21" });
    const beforeTicket = await rejectedFixture.tickets.getById(42);
    const rejected = await rejectedFixture.service.rejectByVendor({
      actor, rmaCaseId: rejectedFixture.initial.id, expectedVersion: rejectedFixture.initial.version,
      operationKey: "reject", occurredAt: "2026-08-22", reason: "Không đủ điều kiện bảo hành",
    });
    expect(rejected).toMatchObject({ status: "VendorRejected", activeDeviceKey: undefined });
    expect(await rejectedFixture.tickets.getById(42)).toEqual(beforeTicket);
    expect(rejectedFixture.tickets.activities).toEqual([]);

    const reopened = await rejectedFixture.service.reopen({
      actor, rmaCaseId: rejected.id, expectedVersion: rejected.version,
      operationKey: "reopen", occurredAt: "2026-08-23", reason: "Hãng xem xét lại",
      targetStatus: "SubmittedToVendor",
    });
    expect(reopened).toMatchObject({ status: "SubmittedToVendor", activeDeviceKey: "DEVICE:501" });

    const cancelFixture = await fixture();
    const cancelled = await cancelFixture.service.cancel({
      actor, rmaCaseId: cancelFixture.initial.id, expectedVersion: cancelFixture.initial.version,
      operationKey: "cancel", occurredAt: "2026-08-21", reason: "Khách hàng dừng yêu cầu",
    });
    expect(cancelled.status).toBe("Cancelled");
  });

  test("correction requires rma.correct and records before/after without editing completed events", async () => {
    const { service, auth, events, initial } = await fixture();
    auth.denied.add("rma.correct");
    await expect(service.correct({
      actor, rmaCaseId: initial.id, expectedVersion: initial.version,
      operationKey: "correction-denied", reason: "Sửa mã SR", patch: { vendorSrNumber: "SR-200" },
    })).rejects.toMatchObject({ code: "RMA_PERMISSION_DENIED" });
    auth.denied.delete("rma.correct");
    const corrected = await service.correct({
      actor, rmaCaseId: initial.id, expectedVersion: initial.version,
      operationKey: "correction", reason: "Sửa mã SR theo xác nhận", patch: { vendorSrNumber: "SR-200" },
    });
    expect(corrected.vendorSrNumber).toBe("SR-200");
    expect((await events.listPage(initial.id)).items[0]).toMatchObject({ eventType: "Correction", persistenceState: "Completed" });

    await expect(service.correct({
      actor, rmaCaseId: corrected.id, expectedVersion: corrected.version,
      operationKey: "correction-empty", reason: "Không có thay đổi", patch: {},
    })).rejects.toMatchObject({ code: "RMA_INVALID_TRANSITION" });
  });

  test("normalizes a corrected replacement serial and locks it after the new Device exists", async () => {
    const editable = await fixture({ outcomeType: "Replacement", newSerialCandidate: "NEW-01" });
    const corrected = await editable.service.correct({
      actor, rmaCaseId: editable.initial.id, expectedVersion: editable.initial.version,
      operationKey: "correction-new-serial", reason: "Sửa serial theo tem thiết bị",
      patch: { newSerialCandidate: " new-02 " },
    });
    expect(corrected.newSerialCandidate).toBe("NEW-02");

    const finalized = await fixture({
      outcomeType: "Replacement", newSerialCandidate: "NEW-01", newDeviceId: 777,
    });
    await expect(finalized.service.correct({
      actor, rmaCaseId: finalized.initial.id, expectedVersion: finalized.initial.version,
      operationKey: "correction-locked-serial", reason: "Thử đổi serial đã chốt",
      patch: { newSerialCandidate: "NEW-02" },
    })).rejects.toMatchObject({ code: "RMA_INVALID_TRANSITION" });
  });

  test("corrects the old Device only after project and active-key verification", async () => {
    const { service, initial } = await fixture();
    const corrected = await service.correct({
      actor, rmaCaseId: initial.id, expectedVersion: initial.version,
      operationKey: "correction-device", reason: "Chọn nhầm thiết bị khi mở RMA",
      patch: { oldDeviceId: 502 },
    });
    expect(corrected).toMatchObject({
      oldDeviceId: 502,
      oldSerialSnapshot: "NEW-OLD-02",
      activeDeviceKey: "DEVICE:502",
    });
  });

  test("reconciles missing Repair child events after the Case was already closed", async () => {
    const { service, cases, events, initial } = await fixture({
      status: "GoodDeviceReceived",
      outcomeType: "Repair",
      submittedToVendorAt: "2026-08-21",
      vendorProcessingAt: "2026-08-22",
      goodDeviceReceivedAt: "2026-08-23",
    });
    const originalMarkCompleted = events.markCompleted.bind(events);
    const markCompleted = jest.spyOn(events, "markCompleted")
      .mockRejectedValueOnce(new Error("event write interrupted"))
      .mockImplementation((id, version) => originalMarkCompleted(id, version));
    const command = {
      actor, rmaCaseId: initial.id, expectedVersion: initial.version,
      operationKey: "repair-reconcile", occurredAt: "2026-08-24",
    };
    await expect(service.completeRepair(command)).rejects.toThrow("event write interrupted");
    expect((await cases.getById(initial.id))?.status).toBe("Closed");

    const retried = await service.completeRepair(command);
    expect(retried.status).toBe("Closed");
    expect((await events.listPage(initial.id)).items.map((event) => [event.eventType, event.persistenceState]))
      .toEqual([["InstallationVerified", "Completed"], ["Closed", "Completed"]]);
    expect(markCompleted).toHaveBeenCalledTimes(3);
  });

  test("backfills Repair milestones as deterministic sequential actions and retries idempotently", async () => {
    const { service, events, initial } = await fixture();
    const command = {
      actor, rmaCaseId: initial.id, expectedVersion: initial.version,
      operationKey: "repair-backfill", reason: "Nhập dữ liệu hồ sơ giấy đã hoàn tất",
      targetStatus: "Closed" as const,
      outcomeType: "Repair" as const,
      submittedToVendorAt: "2026-08-21",
      vendorProcessingAt: "2026-08-22",
      goodDeviceReceivedAt: "2026-08-23",
      customerInstalledAt: "2026-08-24",
    };
    const closed = await service.backfill(command);
    expect(closed.status).toBe("Closed");
    const firstEvents = (await events.listPage(initial.id)).items;
    expect(firstEvents.map((event) => event.eventType)).toEqual([
      "SubmittedToVendor", "VendorProcessingStarted", "GoodDeviceReceived", "InstallationVerified", "Closed",
    ]);
    expect(firstEvents.every((event) => event.operationKey.indexOf("repair-backfill:BACKFILL:") === 0)).toBe(true);
    await expect(service.backfill(command)).resolves.toMatchObject({ status: "Closed" });
    expect((await events.listPage(initial.id)).items).toHaveLength(5);
  });
});

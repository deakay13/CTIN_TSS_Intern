import type {
  IRmaAuthorizationPort,
  IRmaDeviceSnapshot,
  IRmaMdmPort,
  IRmaProjectSnapshot,
  IRmaTicketPort,
} from "@features/rma/contracts/IRmaIntegrationPorts";
import type { IRmaCaseCreateRecord } from "@features/rma/domain/RmaTypes";
import { InMemoryRmaCaseRepository, InMemoryRmaEventRepository } from "@features/rma/repositories/mock/InMemoryRmaRepositories";
import type { IRmaPostCommitEffects } from "@features/rma/services/RmaCaseService";
import { RmaReplacementCoordinator } from "@features/rma/services/RmaReplacementCoordinator";

const actor = { email: "engineer@ctin.vn", displayName: "Kỹ sư A", employeeId: 17 };
const caseRecord: IRmaCaseCreateRecord = {
  code: "RMA-20260828-B8C3B732",
  ticketId: 42,
  customerId: 2,
  projectId: 3,
  oldDeviceId: 501,
  oldSerialSnapshot: "OLD-01",
  ownerId: 17,
  vendorId: 7,
  vendorRmaNumber: "VRMA-100",
  rmaCreatedAt: "2026-08-20",
  submittedToVendorAt: "2026-08-21",
  vendorProcessingAt: "2026-08-22",
  goodDeviceReceivedAt: "2026-08-23",
  newSerialCandidate: "NEW-01",
  outcomeType: "Replacement",
  status: "GoodDeviceReceived",
  activeDeviceKey: "DEVICE:501",
  openOperationKey: "b8c3b732-e93b-4b06-9f6a-92db150c02c5",
  consistencyState: "Consistent",
};

class Mdm implements IRmaMdmPort {
  public readonly calls: string[] = [];
  public failOnceAt?: string;
  public readonly oldDevice: IRmaDeviceSnapshot = {
    id: 501, code: "DEV-501", name: "Router A", serialNumber: "OLD-01", normalizedSerial: "OLD-01",
    status: "Đang hoạt động", partNumber: "PN-1", installationLocation: "DC-1", vendorId: 7, projectIds: [3],
  };
  public newDevice?: IRmaDeviceSnapshot;
  public project: IRmaProjectSnapshot = { id: 3, code: "PRJ-03", customerId: 2, deviceIds: [501] };
  public lineage?: any;

  private touch(name: string): void {
    this.calls.push(name);
    if (this.failOnceAt === name) { this.failOnceAt = undefined; throw new Error(`fail:${name}`); }
  }
  public async getDeviceById(id: number): Promise<IRmaDeviceSnapshot | undefined> {
    this.touch("getDevice"); return id === 501 ? this.oldDevice : this.newDevice;
  }
  public async getProjectById(): Promise<IRmaProjectSnapshot> { this.touch("getProject"); return this.project; }
  public async listEligibleDevices(): Promise<readonly IRmaDeviceSnapshot[]> { return []; }
  public async searchProjectDevices(): Promise<readonly IRmaDeviceSnapshot[]> { return []; }
  public async listVendors(): Promise<any[]> { return []; }
  public normalizeSerial(value: string): string { this.calls.push("normalizeSerial"); return value.trim().toUpperCase(); }
  public async findByNormalizedSerial(value: string): Promise<IRmaDeviceSnapshot | undefined> {
    this.touch("checkSerial"); return this.newDevice?.normalizedSerial === value ? this.newDevice : undefined;
  }
  public async ensureReplacementDevice(input: any): Promise<any> {
    this.touch("ensureDevice");
    if (!this.newDevice) this.newDevice = {
      id: 777, code: input.deviceCode, name: input.deviceName, serialNumber: input.normalizedSerial,
      normalizedSerial: input.normalizedSerial, status: "Operating", partNumber: input.partNumber,
      installationLocation: input.installationLocation, vendorId: input.vendorId, projectIds: [],
    };
    if (this.newDevice.code !== input.deviceCode || this.newDevice.normalizedSerial !== input.normalizedSerial) {
      throw new Error("incompatible deterministic device");
    }
    return { value: this.newDevice, created: this.calls.filter((item) => item === "ensureDevice").length === 1 };
  }
  public async ensureProjectDeviceMembership(input: any): Promise<any> {
    this.touch("ensureProjectLink");
    const changed = this.project.deviceIds.indexOf(input.deviceId) < 0;
    if (changed) this.project = { ...this.project, deviceIds: this.project.deviceIds.concat(input.deviceId) };
    if (this.newDevice && this.newDevice.projectIds.indexOf(input.projectId) < 0) {
      this.newDevice = { ...this.newDevice, projectIds: this.newDevice.projectIds.concat(input.projectId) };
    }
    return { value: this.project, changed };
  }
  public async ensureOldDeviceReplaced(): Promise<any> {
    this.touch("ensureOldReplaced");
    const changed = this.oldDevice.status !== "Ngưng sử dụng";
    (this.oldDevice as any).status = "Ngưng sử dụng";
    return { value: this.oldDevice, changed };
  }
  public async ensureReplacementLineage(input: any): Promise<any> {
    this.touch("ensureLineage");
    if (!this.lineage) this.lineage = { id: 1, ...input };
    if (this.lineage.newDeviceId !== input.newDeviceId) throw new Error("lineage conflict");
    return { value: this.lineage, created: this.calls.filter((item) => item === "ensureLineage").length === 1 };
  }
  public async resolveSerial(normalizedSerial: string): Promise<any> {
    this.touch("resolveSerial");
    return { normalizedSerial, device: this.newDevice, project: this.project, customerId: this.project.customerId };
  }
}

class Auth implements IRmaAuthorizationPort {
  public async evaluate(): Promise<boolean> { return true; }
  public async evaluateMany(_email: string, actions: readonly any[]): Promise<any> {
    return Object.fromEntries(actions.map((action) => [action, true]));
  }
  public async evaluateResources(_email: string, _action: string, resources: readonly any[]): Promise<readonly boolean[]> {
    return resources.map(() => true);
  }
}

class Tickets implements IRmaTicketPort {
  public readonly original = { id: 42, code: "TSS-0042", status: "Waiting", customerId: 2, projectId: 3, deviceId: 501, serialNumber: "OLD-01", participantEmails: [] as string[] };
  public async getById(): Promise<any> { return { ...this.original }; }
  public async appendActivity(): Promise<void> { /* post-commit adapter owns this */ }
}

class Effects implements IRmaPostCommitEffects {
  public readonly keys = new Set<string>();
  public async run(input: any): Promise<void> { this.keys.add(input.operationKey); }
}

const makeFixture = async () => {
  const cases = new InMemoryRmaCaseRepository();
  const events = new InMemoryRmaEventRepository();
  const mdm = new Mdm();
  const tickets = new Tickets();
  const effects = new Effects();
  const initial = await cases.create(caseRecord);
  const coordinator = new RmaReplacementCoordinator(
    cases, events, mdm, new Auth(), tickets, effects,
    () => new Date("2026-08-28T08:00:00.000Z"),
  );
  return { coordinator, cases, events, mdm, tickets, effects, initial };
};

const command = (version: string) => ({
  actor,
  rmaCaseId: 1,
  expectedVersion: version,
  operationKey: "replacement-root-operation",
  occurredAt: "2026-08-24",
});

describe("RmaReplacementCoordinator", () => {
  test("finalizes one canonical Device, Project link and lineage in deterministic order", async () => {
    const { coordinator, events, mdm, tickets, effects, initial } = await makeFixture();
    const ticketBefore = await tickets.getById();
    const result = await coordinator.finalize(command(initial.version));

    expect(result).toMatchObject({
      status: "InstalledAndVerified", newDeviceId: 777, customerInstalledAt: "2026-08-24",
      consistencyState: "Consistent",
    });
    expect(mdm.project.deviceIds).toEqual([501, 777]);
    expect(mdm.lineage).toMatchObject({
      replacementKey: "RMA:1", rmaCaseId: 1, ticketId: 42,
      oldDeviceId: 501, newDeviceId: 777, ownerId: 17,
      replacementAt: "2026-08-24", receiveDate: "2026-08-23",
      rmaCreatedDate: "2026-08-20", rmaCaseNumber: "VRMA-100", newSerial: "NEW-01",
    });
    expect(mdm.calls).toEqual([
      "getDevice", "getProject", "normalizeSerial", "checkSerial", "ensureDevice",
      "ensureProjectLink", "ensureLineage", "ensureOldReplaced", "resolveSerial",
    ]);
    expect((await events.listPage(1)).items.map((item) => [item.eventType, item.persistenceState])).toEqual([
      ["ReplacementFinalized", "Completed"], ["InstallationVerified", "Completed"],
    ]);
    expect(await events.listPage(1)).toEqual(expect.objectContaining({
      items: expect.arrayContaining([
        expect.objectContaining({
          eventType: "ReplacementFinalized",
          statusBefore: "GoodDeviceReceived",
          statusAfter: "InstalledAndVerified",
        }),
        expect.objectContaining({
          eventType: "InstallationVerified",
          statusBefore: "GoodDeviceReceived",
          statusAfter: "InstalledAndVerified",
        }),
      ]),
    }));
    expect(effects.keys.size).toBe(2);
    expect(await tickets.getById()).toEqual(ticketBefore);
  });

  test("reconciles membership, lineage and old-device status on a completed retry", async () => {
    const { coordinator, cases, mdm, initial } = await makeFixture();
    const completed = await coordinator.finalize(command(initial.version));
    mdm.project = { ...mdm.project, deviceIds: [501] };
    mdm.newDevice = { ...mdm.newDevice as any, projectIds: [] };
    (mdm.oldDevice as any).status = "Đang hoạt động";

    const retried = await coordinator.finalize(command(completed.version));
    expect(retried.status).toBe("InstalledAndVerified");
    expect(mdm.project.deviceIds.filter((id) => id === 777)).toHaveLength(1);
    expect(mdm.newDevice?.projectIds).toEqual([3]);
    expect(mdm.oldDevice.status).toBe("Ngưng sử dụng");
    expect(mdm.lineage).toMatchObject({ replacementKey: "RMA:1", newDeviceId: 777 });
    expect((await cases.getById(initial.id))?.consistencyState).toBe("Consistent");
  });

  test("retries after a partial external side effect without duplicates", async () => {
    const { coordinator, cases, events, mdm, initial } = await makeFixture();
    mdm.failOnceAt = "ensureOldReplaced";
    await expect(coordinator.finalize(command(initial.version))).rejects.toMatchObject({ code: "RMA_OPERATION_FAILED" });
    const failed = await cases.getById(initial.id) as any;
    expect(failed.consistencyState).toBe("Failed");

    const completed = await coordinator.finalize(command(failed.version));
    expect(completed.status).toBe("InstalledAndVerified");
    expect(mdm.project.deviceIds).toEqual([501, 777]);
    expect(mdm.project.deviceIds.filter((id) => id === 777)).toHaveLength(1);
    expect((await events.listPage(1)).items.filter((item) => item.eventType === "ReplacementFinalized")).toHaveLength(1);
  });

  test("reconciles a failed Event after the replacement Case is already consistent", async () => {
    const { coordinator, cases, events, mdm, effects, initial } = await makeFixture();
    const originalMarkCompleted = events.markCompleted.bind(events);
    jest.spyOn(events, "markCompleted")
      .mockRejectedValueOnce(new Error("event completion interrupted"))
      .mockImplementation((id, version) => originalMarkCompleted(id, version));

    await expect(coordinator.finalize(command(initial.version)))
      .rejects.toMatchObject({ code: "RMA_OPERATION_FAILED" });
    expect(await cases.getById(initial.id)).toMatchObject({
      status: "InstalledAndVerified",
      consistencyState: "Consistent",
      newDeviceId: 777,
    });

    const reconciled = await coordinator.finalize(command(initial.version));
    expect(reconciled.status).toBe("InstalledAndVerified");
    expect((await events.listPage(initial.id)).items.map((event) => [event.eventType, event.persistenceState]))
      .toEqual([["ReplacementFinalized", "Completed"], ["InstallationVerified", "Completed"]]);
    expect(mdm.project.deviceIds.filter((id) => id === 777)).toHaveLength(1);
    expect(effects.keys.size).toBe(2);
  });

  test("does not mark the Case consistent when lineage readback does not match", async () => {
    const { coordinator, cases, mdm, initial } = await makeFixture();
    jest.spyOn(mdm, "ensureReplacementLineage").mockResolvedValue({
      value: { id: 1, replacementKey: "RMA:1", rmaCaseId: 1, oldDeviceId: 501, newDeviceId: 999 },
      created: false,
    });

    await expect(coordinator.finalize(command(initial.version))).rejects.toMatchObject({ code: "RMA_OPERATION_FAILED" });
    expect(await cases.getById(initial.id)).toMatchObject({
      status: "GoodDeviceReceived", consistencyState: "Failed", pendingOperationKey: command(initial.version).operationKey,
    });
    expect(mdm.oldDevice.status).toBe("Đang hoạt động");
  });

  test("rejects duplicate serial and a different pending operation", async () => {
    const duplicateFixture = await makeFixture();
    duplicateFixture.mdm.newDevice = {
      id: 900, code: "OTHER", serialNumber: "NEW-01", normalizedSerial: "NEW-01",
      status: "Operating", projectIds: [9],
    };
    await expect(duplicateFixture.coordinator.finalize(command(duplicateFixture.initial.version)))
      .rejects.toMatchObject({ code: "RMA_NEW_SERIAL_DUPLICATE" });

    const pendingFixture = await makeFixture();
    const pending = await pendingFixture.cases.update(1, {
      consistencyState: "Pending", pendingOperationKey: "another-operation",
    }, pendingFixture.initial.version);
    await expect(pendingFixture.coordinator.finalize(command(pending.version)))
      .rejects.toMatchObject({ code: "RMA_OPERATION_PENDING" });
  });
});

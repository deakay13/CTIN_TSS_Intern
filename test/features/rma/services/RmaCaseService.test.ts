import type {
  IRmaAuthorizationPort,
  IRmaDeviceSnapshot,
  IRmaEmployeeDirectoryPort,
  IRmaMdmPort,
  IRmaProjectSnapshot,
  IRmaTicketPort,
  IRmaVendorOption,
} from "@features/rma/contracts/IRmaIntegrationPorts";
import type { IRmaCreateCommand } from "@features/rma/domain/RmaCommands";
import { InMemoryRmaCaseRepository, InMemoryRmaEventRepository } from "@features/rma/repositories/mock/InMemoryRmaRepositories";
import { RmaCaseService, type IRmaPostCommitEffects } from "@features/rma/services/RmaCaseService";

const ticket = {
  id: 42,
  code: "TSS-0042",
  status: "Assigned",
  ticketType: "Incident",
  customerId: 2,
  customerCode: "CUS-02",
  projectId: 3,
  projectCode: "PRJ-03",
  deviceId: 501,
  serialNumber: "OLD-01",
  primaryAssigneeEmail: "engineer@ctin.vn",
  participantEmails: [] as string[],
};

const devices: IRmaDeviceSnapshot[] = [
  { id: 501, code: "DEV-501", serialNumber: "OLD-01", normalizedSerial: "OLD-01", status: "Đang hoạt động", vendorId: 7, projectIds: [3] },
  { id: 502, code: "DEV-502", serialNumber: "OLD-02", normalizedSerial: "OLD-02", status: "Đang hoạt động", vendorId: 8, projectIds: [3] },
  { id: 503, code: "DEV-503", serialNumber: "OLD-03", normalizedSerial: "OLD-03", status: "Thay thế", vendorId: 7, projectIds: [3] },
];

const project: IRmaProjectSnapshot = { id: 3, code: "PRJ-03", customerId: 2, deviceIds: [501, 502, 503] };
const vendors: IRmaVendorOption[] = [
  { id: 7, code: "VEN-07", name: "Cisco", active: true },
  { id: 8, code: "VEN-08", name: "Đối tác B", active: true },
];

class TicketPort implements IRmaTicketPort {
  public readonly activities: any[] = [];
  public async getById(): Promise<any> { return { ...ticket }; }
  public async appendActivity(input: any): Promise<void> { this.activities.push(input); }
}

class MdmPort implements IRmaMdmPort {
  public async getDeviceById(id: number): Promise<IRmaDeviceSnapshot | undefined> { return devices.find((item) => item.id === id); }
  public async getProjectById(): Promise<IRmaProjectSnapshot | undefined> { return project; }
  public async listEligibleDevices(): Promise<readonly IRmaDeviceSnapshot[]> { return devices; }
  public async searchProjectDevices(_projectId: number, keyword: string, limit: number): Promise<readonly IRmaDeviceSnapshot[]> {
    const term = keyword.toLowerCase();
    return devices.filter((device) => [device.code, device.name || "", device.serialNumber]
      .some((value) => value.toLowerCase().startsWith(term))).slice(0, limit);
  }
  public async listVendors(): Promise<readonly IRmaVendorOption[]> { return vendors; }
  public normalizeSerial(value: string): string { return value.trim().toUpperCase(); }
  public async findByNormalizedSerial(): Promise<IRmaDeviceSnapshot | undefined> { return undefined; }
  public async ensureReplacementDevice(): Promise<any> { throw new Error("not used"); }
  public async ensureProjectDeviceMembership(): Promise<any> { throw new Error("not used"); }
  public async ensureOldDeviceReplaced(): Promise<any> { throw new Error("not used"); }
  public async ensureReplacementLineage(): Promise<any> { throw new Error("not used"); }
  public async resolveSerial(): Promise<any> { throw new Error("not used"); }
}

class Employees implements IRmaEmployeeDirectoryPort {
  public async findByEmail(email: string): Promise<any> {
    if (email === "engineer@ctin.vn") return { id: 17, email, displayName: "Kỹ sư A", active: true };
    if (email === "actor@ctin.vn") return { id: 18, email, displayName: "Kỹ sư B", active: true };
    return undefined;
  }
  public async getById(id: number): Promise<any> { return { id, email: `${id}@ctin.vn`, displayName: `Nhân viên ${id}`, active: true }; }
  public async listActive(): Promise<any[]> { return [await this.findByEmail("engineer@ctin.vn"), await this.findByEmail("actor@ctin.vn")]; }
}

class Authorization implements IRmaAuthorizationPort {
  public denied = new Set<string>();
  public readonly resources: any[] = [];
  public async evaluate(_email: string, action: string, resource: any): Promise<boolean> {
    this.resources.push({ action, resource });
    return !this.denied.has(action);
  }
  public async evaluateMany(_email: string, actions: readonly any[]): Promise<any> {
    return Object.fromEntries(actions.map((action) => [action, !this.denied.has(action)]));
  }
  public async evaluateResources(email: string, action: string, resources: readonly any[]): Promise<readonly boolean[]> {
    return Promise.all(resources.map((resource) => this.evaluate(email, action, resource)));
  }
}

class Effects implements IRmaPostCommitEffects {
  public readonly calls: any[] = [];
  public async run(input: any): Promise<void> { this.calls.push(input); }
}

const command: IRmaCreateCommand = {
  actor: { email: "actor@ctin.vn", displayName: "Kỹ sư B" },
  ticketId: 42,
  oldDeviceId: 501,
  ownerId: 17,
  vendorId: 7,
  rmaCreatedAt: "2026-08-28",
  outcomeType: "Pending",
  openOperationKey: "b8c3b732-e93b-4b06-9f6a-92db150c02c5",
  vendorRmaNumber: "RMA-HANG-100",
  vendorSrNumber: "SR-100",
};

const createFixture = () => {
  const cases = new InMemoryRmaCaseRepository();
  const events = new InMemoryRmaEventRepository();
  const auth = new Authorization();
  const effects = new Effects();
  const service = new RmaCaseService(
    cases,
    events,
    new TicketPort(),
    new MdmPort(),
    auth,
    new Employees(),
    effects,
    () => new Date("2026-08-28T08:00:00.000Z"),
  );
  return { service, cases, events, auth, effects };
};

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((settle) => { resolve = settle; });
  return { promise, resolve };
};

describe("RmaCaseService", () => {
  test("builds operational summary from every RMA page after applying read authorization", async () => {
    const { service, cases, auth } = createFixture();
    const getById = jest.spyOn((service as any).tickets, "getById");
    await Promise.all([
      cases.create({
        code: "RMA-SUBMITTED", ticketId: 1, customerId: 2, projectId: 3, oldDeviceId: 501,
        oldSerialSnapshot: "OLD-01", ownerId: 17, vendorId: 7, rmaCreatedAt: "2026-08-01",
        submittedToVendorAt: "2026-08-02", outcomeType: "Pending", status: "SubmittedToVendor",
        activeDeviceKey: "DEVICE:501", openOperationKey: "summary-submitted", consistencyState: "Consistent",
      }),
      cases.create({
        code: "RMA-RECEIVED", ticketId: 2, customerId: 2, projectId: 3, oldDeviceId: 502,
        oldSerialSnapshot: "OLD-02", ownerId: 17, vendorId: 7, rmaCreatedAt: "2026-08-01",
        submittedToVendorAt: "2026-08-02", outcomeType: "Replacement", status: "GoodDeviceReceived",
        activeDeviceKey: "DEVICE:502", openOperationKey: "summary-received", consistencyState: "Consistent",
      }),
      cases.create({
        code: "RMA-CLOSED", ticketId: 3, customerId: 2, projectId: 3, oldDeviceId: 503,
        oldSerialSnapshot: "OLD-03", ownerId: 17, vendorId: 7, rmaCreatedAt: "2026-08-01",
        submittedToVendorAt: "2026-08-02", outcomeType: "Repair", status: "Closed",
        activeDeviceKey: "DEVICE:503", openOperationKey: "summary-closed", consistencyState: "Consistent",
      }),
      cases.create({
        code: "RMA-CLOSED-SAME-TICKET", ticketId: 3, customerId: 2, projectId: 3, oldDeviceId: 503,
        oldSerialSnapshot: "OLD-03", ownerId: 17, vendorId: 7, rmaCreatedAt: "2026-08-01",
        submittedToVendorAt: "2026-08-02", outcomeType: "Repair", status: "Closed",
        openOperationKey: "summary-closed-same-ticket", consistencyState: "Consistent",
      }),
    ]);

    await expect(service.getOperationalSummary(command.actor)).resolves.toEqual({
      total: 4,
      vendorProcessing: 1,
      awaitingInstallation: 1,
      overdue: 2,
    });
    expect(auth.resources).toHaveLength(4);
    expect(getById).toHaveBeenCalledTimes(3);
  });

  test("prepares eligible devices and deterministic defaults", async () => {
    const log = jest.spyOn(console, "log").mockImplementation(() => undefined);
    const { service, cases } = createFixture();
    const occupied = await cases.create({
      code: "RMA-OLD",
      ticketId: 40,
      customerId: 2,
      projectId: 3,
      oldDeviceId: 502,
      oldSerialSnapshot: "OLD-02",
      ownerId: 17,
      vendorId: 8,
      rmaCreatedAt: "2026-08-20",
      outcomeType: "Pending",
      status: "Draft",
      activeDeviceKey: "DEVICE:502",
      openOperationKey: "existing-operation-key",
      consistencyState: "Consistent",
    });
    expect(occupied.id).toBeGreaterThan(0);

    const context = await service.prepareCreate(42, command.actor);
    expect(context).toMatchObject({
      eligible: true,
      source: { customerId: 2, projectId: 3, ticketCode: "TSS-0042" },
      defaults: { oldDeviceId: 501, ownerId: 17, vendorId: 7 },
    });
    expect(context.devices.map((item) => item.id)).toEqual([501]);
    expect(log).toHaveBeenCalledWith("[RMA_ELIGIBLE_DEVICE_SCOPE]", expect.any(String));
    expect(JSON.parse(log.mock.calls[0][1])).toEqual({
      ticketId: 42,
      ticketProjectId: 3,
      projectCode: "PRJ-03",
      projectLinkedDeviceCount: 3,
      candidateDeviceCount: 3,
      operatingDeviceCount: 2,
      activeRmaDeviceCount: 1,
      eligibleDeviceCount: 1,
      blockedDeviceCount: 2,
    });
    log.mockRestore();
  });

  test("loads create-form catalogs in one wave and reuses active Owners for defaults", async () => {
    const fixture = createFixture();
    const mdm = (fixture.service as any).mdm as MdmPort;
    const employees = (fixture.service as any).employees as Employees;
    const deviceStarted = deferred<void>();
    const ownersStarted = deferred<void>();
    const vendorsStarted = deferred<void>();
    const historyStarted = deferred<void>();
    const deviceRelease = deferred<void>();
    const originalListPage = fixture.cases.listPage.bind(fixture.cases);
    jest.spyOn(mdm, "getDeviceById").mockImplementation(async () => {
      deviceStarted.resolve(undefined);
      await deviceRelease.promise;
      return devices[0];
    });
    jest.spyOn(employees, "listActive").mockImplementation(async () => {
      ownersStarted.resolve(undefined);
      return [
        { id: 17, email: "engineer@ctin.vn", displayName: "Kỹ sư A", active: true },
        { id: 18, email: "actor@ctin.vn", displayName: "Kỹ sư B", active: true },
      ];
    });
    jest.spyOn(mdm, "listVendors").mockImplementation(async () => {
      vendorsStarted.resolve(undefined);
      return vendors;
    });
    jest.spyOn(fixture.cases, "listPage").mockImplementation(async (query) => {
      historyStarted.resolve(undefined);
      return originalListPage(query);
    });
    const findByEmail = jest.spyOn(employees, "findByEmail");

    const running = fixture.service.prepareCreate(42, command.actor, "ticket");
    await Promise.all([
      deviceStarted.promise,
      ownersStarted.promise,
      vendorsStarted.promise,
      historyStarted.promise,
    ]);
    expect(findByEmail).not.toHaveBeenCalled();
    deviceRelease.resolve(undefined);

    await expect(running).resolves.toMatchObject({
      eligible: true,
      defaults: { oldDeviceId: 501, ownerId: 17, vendorId: 7 },
    });
    expect(findByEmail).not.toHaveBeenCalled();
  });

  test("prepares only the Ticket Device without loading every Project Device", async () => {
    const fixture = createFixture();
    const mdm = (fixture.service as any).mdm;
    const getDeviceById = jest.spyOn(mdm, "getDeviceById");
    const listEligibleDevices = jest.spyOn(mdm, "listEligibleDevices");

    const result = await fixture.service.prepareCreate(42, command.actor, "ticket");

    expect(getDeviceById).toHaveBeenCalledWith(501);
    expect(listEligibleDevices).not.toHaveBeenCalled();
    expect(result.deviceOptions).toEqual([
      expect.objectContaining({
        device: expect.objectContaining({ id: 501 }),
        isTicketDevice: true,
        eligible: true,
      }),
    ]);
  });

  test("searches only matching Project Devices and evaluates active RMA for those results", async () => {
    const fixture = createFixture();
    const mdm = (fixture.service as any).mdm;
    mdm.searchProjectDevices = jest.fn().mockResolvedValue([devices[0], devices[1]]);
    await fixture.cases.create({
      code: "RMA-OLD", ticketId: 40, customerId: 2, projectId: 3, oldDeviceId: 502,
      oldSerialSnapshot: "OLD-02", ownerId: 17, vendorId: 8, rmaCreatedAt: "2026-08-20",
      outcomeType: "Pending", status: "Draft", activeDeviceKey: "DEVICE:502",
      openOperationKey: "search-existing-operation", consistencyState: "Consistent",
    });

    const result = await fixture.service.searchCreateDevices(42, command.actor, "DEV-5");

    expect(mdm.searchProjectDevices).toHaveBeenCalledWith(3, "DEV-5", 20);
    expect(result).toEqual([
      expect.objectContaining({ device: expect.objectContaining({ id: 501 }), eligible: true }),
      expect.objectContaining({
        device: expect.objectContaining({ id: 502 }),
        eligible: false,
        disabledReason: "ACTIVE_RMA_EXISTS",
      }),
    ]);
  });

  test("does not query Project Devices before the search has two characters", async () => {
    const fixture = createFixture();
    const mdm = (fixture.service as any).mdm;
    mdm.searchProjectDevices = jest.fn();

    await expect(fixture.service.searchCreateDevices(42, command.actor, "D")).resolves.toEqual([]);
    expect(mdm.searchProjectDevices).not.toHaveBeenCalled();
  });

  test("does not let Device search bypass Ticket eligibility", async () => {
    const fixture = createFixture();
    const mdm = (fixture.service as any).mdm;
    mdm.searchProjectDevices = jest.fn();
    jest.spyOn((fixture.service as any).tickets, "getById").mockResolvedValue({ ...ticket, status: "Closed" });

    await expect(fixture.service.searchCreateDevices(42, command.actor, "DEV"))
      .rejects.toMatchObject({ code: "RMA_TICKET_TERMINAL" });
    expect(mdm.searchProjectDevices).not.toHaveBeenCalled();
  });

  test("prepares every Project Device with one deterministic eligibility reason and Ticket history", async () => {
    const fixture = createFixture();
    const mdm = (fixture.service as any).mdm;
    jest.spyOn(mdm, "listEligibleDevices").mockResolvedValue([
      devices[0],
      devices[1],
      devices[2],
      { id: 504, code: "DEV-504", name: "Thiếu serial", serialNumber: " ", normalizedSerial: "", status: "Operating", vendorId: 7, projectIds: [3] },
      { id: 505, code: "DEV-505", name: "Thiếu hãng", serialNumber: "OLD-05", normalizedSerial: "OLD-05", status: "Operating", projectIds: [3] },
      { id: 506, code: "DEV-506", name: "Sai dự án", serialNumber: "OLD-06", normalizedSerial: "OLD-06", status: "Operating", vendorId: 7, projectIds: [9] },
    ]);
    const occupied = await fixture.cases.create({
      code: "RMA-OLD", ticketId: 42, customerId: 2, projectId: 3, oldDeviceId: 502,
      oldSerialSnapshot: "OLD-02", ownerId: 17, vendorId: 8, rmaCreatedAt: "2026-08-20",
      outcomeType: "Pending", status: "Draft", activeDeviceKey: "DEVICE:502",
      openOperationKey: "existing-operation-key", consistencyState: "Consistent",
    });

    const result = await fixture.service.prepareCreate(42, command.actor);

    expect(result.ticketDeviceId).toBe(501);
    expect(result.deviceOptions).toEqual(expect.arrayContaining([
      expect.objectContaining({ device: expect.objectContaining({ id: 501 }), isTicketDevice: true, eligible: true }),
      expect.objectContaining({ device: expect.objectContaining({ id: 502 }), eligible: false, disabledReason: "ACTIVE_RMA_EXISTS", existingRmaCaseId: occupied.id }),
      expect.objectContaining({ device: expect.objectContaining({ id: 503 }), eligible: false, disabledReason: "DEVICE_NOT_OPERATING" }),
      expect.objectContaining({ device: expect.objectContaining({ id: 504 }), eligible: false, disabledReason: "DEVICE_SERIAL_MISSING" }),
      expect.objectContaining({ device: expect.objectContaining({ id: 505 }), eligible: false, disabledReason: "DEVICE_VENDOR_MISSING" }),
      expect.objectContaining({ device: expect.objectContaining({ id: 506 }), eligible: false, disabledReason: "DEVICE_PROJECT_MISMATCH" }),
    ]));
    expect(result.existingTicketRmas).toEqual([
      expect.objectContaining({ id: occupied.id, code: "RMA-OLD", oldDeviceId: 502, oldSerialSnapshot: "OLD-02", status: "Draft" }),
    ]);
    expect(result.devices.map((item) => item.id)).toEqual([501]);
  });

  test("does not silently default to another Device when the Ticket Device is unavailable", async () => {
    const fixture = createFixture();
    await fixture.cases.create({
      code: "RMA-TICKET-DEVICE", ticketId: 40, customerId: 2, projectId: 3, oldDeviceId: 501,
      oldSerialSnapshot: "OLD-01", ownerId: 17, vendorId: 7, rmaCreatedAt: "2026-08-20",
      outcomeType: "Pending", status: "Draft", activeDeviceKey: "DEVICE:501",
      openOperationKey: "occupied-ticket-device", consistencyState: "Consistent",
    });

    const result = await fixture.service.prepareCreate(42, command.actor);

    expect(result).toMatchObject({ eligible: true, ticketDeviceId: 501 });
    expect(result.defaults.oldDeviceId).toBeUndefined();
    expect(result.deviceOptions.find((item) => item.device.id === 501)).toMatchObject({
      eligible: false,
      disabledReason: "ACTIVE_RMA_EXISTS",
    });
  });

  test("returns a specific disabled reason for an ineligible Ticket", async () => {
    const fixture = createFixture();
    jest.spyOn((fixture.service as any).tickets, "getById").mockResolvedValue({ ...ticket, status: "Closed" });
    expect(await fixture.service.prepareCreate(42, command.actor)).toMatchObject({
      eligible: false,
      disabledReason: "RMA_TICKET_TERMINAL",
    });
  });

  test.each(["Software", "Service Request", undefined, "Problem"])("fails closed for RMA preparation when TicketType is %s", async (ticketType) => {
    const fixture = createFixture();
    const tickets = (fixture.service as any).tickets;
    const mdm = (fixture.service as any).mdm;
    const getProjectById = jest.spyOn(mdm, "getProjectById");
    const listEligibleDevices = jest.spyOn(mdm, "listEligibleDevices");
    jest.spyOn(tickets, "getById").mockResolvedValue({ ...ticket, ticketType });

    await expect(fixture.service.prepareCreate(42, command.actor)).resolves.toMatchObject({
      eligible: false,
      disabledReason: "RMA_TICKET_TYPE_NOT_SUPPORTED",
    });
    expect(fixture.auth.resources).toEqual([]);
    expect(getProjectById).not.toHaveBeenCalled();
    expect(listEligibleDevices).not.toHaveBeenCalled();
  });

  test.each(["Software", "Service Request", undefined, "Problem"])("blocks direct RMA creation when TicketType is %s before any Case or Event mutation", async (ticketType) => {
    const fixture = createFixture();
    const tickets = (fixture.service as any).tickets;
    const mdm = (fixture.service as any).mdm;
    const getDeviceById = jest.spyOn(mdm, "getDeviceById");
    jest.spyOn(tickets, "getById").mockResolvedValue({ ...ticket, ticketType });

    await expect(fixture.service.create(command)).rejects.toMatchObject({
      code: "RMA_TICKET_TYPE_NOT_SUPPORTED",
    });
    expect(getDeviceById).not.toHaveBeenCalled();
    expect((await fixture.cases.listPage({})).items).toEqual([]);
  });

  test("requires both vendor reference numbers before creating an RMA", async () => {
    const fixture = createFixture();

    await expect(fixture.service.create({ ...command, vendorRmaNumber: " " })).rejects.toMatchObject({
      code: "RMA_REQUIRED_FIELD_MISSING",
    });
    await expect(fixture.service.create({ ...command, vendorSrNumber: " " })).rejects.toMatchObject({
      code: "RMA_REQUIRED_FIELD_MISSING",
    });
    expect((await fixture.cases.listPage({})).items).toEqual([]);
  });

  test("does not return a prior idempotent RMA when the Ticket type is no longer supported", async () => {
    const fixture = createFixture();
    await fixture.service.create(command);
    jest.spyOn((fixture.service as any).tickets, "getById").mockResolvedValue({ ...ticket, ticketType: "Software" });

    await expect(fixture.service.create(command)).rejects.toMatchObject({
      code: "RMA_TICKET_TYPE_NOT_SUPPORTED",
    });
  });

  test("keeps the active-RMA reason distinct from a missing operating device", async () => {
    const fixture = createFixture();
    jest.spyOn((fixture.service as any).mdm, "listEligibleDevices").mockResolvedValue([
      { ...devices[2], status: "Đã thay thế" },
    ]);

    await expect(fixture.service.prepareCreate(42, command.actor)).resolves.toMatchObject({
      eligible: false,
      disabledReason: "RMA_DEVICE_PROJECT_MISMATCH",
    });
  });

  test("passes customer/project keys to scoped authorization for Ticket and RMA resources", async () => {
    const fixture = createFixture();
    const created = await fixture.service.create(command);
    await fixture.service.listPage({}, command.actor);

    expect(fixture.auth.resources).toEqual(expect.arrayContaining([
      expect.objectContaining({
        action: "rma.create",
        resource: expect.objectContaining({ customerKey: "CUS-02", projectKey: "PRJ-03" }),
      }),
      expect.objectContaining({
        action: "rma.read",
        resource: expect.objectContaining({ customerKey: "CUS-02", projectKey: "PRJ-03" }),
      }),
    ]));
    expect(created.projectCode).toBe("PRJ-03");
  });

  test("creates idempotently with one case/event and safely retries idempotent post-commit effects", async () => {
    const { service, cases, events, effects } = createFixture();
    const first = await service.create(command);
    const second = await service.create(command);

    expect(second.id).toBe(first.id);
    expect((await cases.listPage({})).items).toHaveLength(1);
    expect((await events.listPage(first.id)).items).toHaveLength(1);
    expect(effects.calls).toHaveLength(2);
    expect(new Set(effects.calls.map((call) => call.operationKey))).toEqual(new Set([`RMA:OPEN:${command.openOperationKey}`]));
    expect(first).toMatchObject({ status: "Draft", consistencyState: "Consistent", oldSerialSnapshot: "OLD-01" });
  });

  test("validates Device, Project, Owner and active RMA concurrently", async () => {
    const fixture = createFixture();
    const mdm = (fixture.service as any).mdm as MdmPort;
    const employees = (fixture.service as any).employees as Employees;
    const starts = [deferred<void>(), deferred<void>(), deferred<void>(), deferred<void>()];
    const releases = [deferred<void>(), deferred<void>(), deferred<void>(), deferred<void>()];
    jest.spyOn(mdm, "getDeviceById").mockImplementation(async () => {
      starts[0].resolve(undefined); await releases[0].promise; return devices[0];
    });
    jest.spyOn(mdm, "getProjectById").mockImplementation(async () => {
      starts[1].resolve(undefined); await releases[1].promise; return project;
    });
    jest.spyOn(employees, "getById").mockImplementation(async () => {
      starts[2].resolve(undefined); await releases[2].promise;
      return { id: 17, email: "17@ctin.vn", displayName: "Nhân viên 17", active: true };
    });
    jest.spyOn(fixture.cases, "getActiveByDeviceId").mockImplementation(async () => {
      starts[3].resolve(undefined); await releases[3].promise; return undefined;
    });

    const running = fixture.service.create(command);
    await Promise.all(starts.map((item) => item.promise));
    releases.forEach((item) => item.resolve(undefined));
    await expect(running).resolves.toMatchObject({ oldDeviceId: 501, consistencyState: "Consistent" });
  });

  test("completes the Created Event and marks the RMA Consistent concurrently", async () => {
    const fixture = createFixture();
    const eventStarted = deferred<void>();
    const updateStarted = deferred<void>();
    const eventRelease = deferred<void>();
    const updateRelease = deferred<void>();
    const originalMarkCompleted = fixture.events.markCompleted.bind(fixture.events);
    const originalUpdate = fixture.cases.update.bind(fixture.cases);
    jest.spyOn(fixture.events, "markCompleted").mockImplementation(async (id, version) => {
      eventStarted.resolve(undefined); await eventRelease.promise;
      return originalMarkCompleted(id, version);
    });
    jest.spyOn(fixture.cases, "update").mockImplementation(async (id, patch, version) => {
      updateStarted.resolve(undefined); await updateRelease.promise;
      return originalUpdate(id, patch, version);
    });

    const running = fixture.service.create(command);
    await Promise.all([eventStarted.promise, updateStarted.promise]);
    eventRelease.resolve(undefined);
    updateRelease.resolve(undefined);
    await expect(running).resolves.toMatchObject({ consistencyState: "Consistent" });
  });

  test("stores a normalized new serial candidate when opening a replacement RMA", async () => {
    const { service } = createFixture();

    const created = await service.create({
      ...command,
      outcomeType: "Replacement",
      newSerialCandidate: " new-01 ",
    });
    expect(created).toMatchObject({
      outcomeType: "Replacement",
      newSerialCandidate: "NEW-01",
    });
    expect(created.newDeviceId).toBeUndefined();
  });

  test("rejects concurrent create for the same Device with a safe existing ID", async () => {
    const { service } = createFixture();
    const first = await service.create(command);
    await expect(service.create({
      ...command,
      openOperationKey: "cccccccc-0000-0000-0000-000000000000",
    })).rejects.toMatchObject({
      code: "RMA_ACTIVE_CASE_EXISTS",
      context: { existingRmaCaseId: first.id },
    });
  });

  test("uses separate update and assign permissions and records events", async () => {
    const { service, events, auth } = createFixture();
    const created = await service.create(command);
    const updated = await service.update({
      actor: command.actor,
      rmaCaseId: created.id,
      expectedVersion: created.version,
      operationKey: "update-operation",
      vendorSrNumber: "SR-100",
      notes: "Đã gửi log",
    });
    expect(updated).toMatchObject({ vendorSrNumber: "SR-100", notes: "Đã gửi log" });

    const assigned = await service.assign({
      actor: command.actor,
      rmaCaseId: updated.id,
      ownerId: 18,
      expectedVersion: updated.version,
      operationKey: "assign-operation",
    });
    expect(assigned.ownerId).toBe(18);
    expect((await events.listPage(created.id)).items.map((item) => item.eventType))
      .toEqual(["Created", "Updated", "OwnerChanged"]);

    auth.denied.add("rma.update");
    await expect(service.update({
      actor: command.actor,
      rmaCaseId: assigned.id,
      expectedVersion: assigned.version,
      operationKey: "denied-update",
      notes: "Không được lưu",
    })).rejects.toMatchObject({ code: "RMA_PERMISSION_DENIED" });
  });

  test("completes a pending update Event without repeating the Case mutation", async () => {
    const { service, cases, events, effects } = createFixture();
    const created = await service.create(command);
    const originalMarkCompleted = events.markCompleted.bind(events);
    jest.spyOn(events, "markCompleted")
      .mockRejectedValueOnce(new Error("event completion interrupted"))
      .mockImplementation((id, version) => originalMarkCompleted(id, version));
    const update = {
      actor: command.actor,
      rmaCaseId: created.id,
      expectedVersion: created.version,
      operationKey: "update-reconcile",
      vendorSrNumber: " SR-200 ",
      notes: " Ghi chú đã chuẩn hóa ",
    };
    await expect(service.update(update)).rejects.toThrow("event completion interrupted");
    const updatedOnce = await cases.getById(created.id);
    expect(updatedOnce).toMatchObject({ vendorSrNumber: "SR-200", notes: "Ghi chú đã chuẩn hóa" });

    const reconciled = await service.update(update);
    expect(reconciled.version).toBe(updatedOnce?.version);
    expect((await events.listPage(created.id)).items.filter((event) => event.eventType === "Updated"))
      .toHaveLength(1);
    expect(effects.calls.filter((call) => call.event.eventType === "Updated")).toHaveLength(1);
  });

  test("filters list and detail rows through rma.read", async () => {
    const { service, auth } = createFixture();
    const created = await service.create(command);
    expect((await service.getById(created.id, command.actor)).id).toBe(created.id);
    auth.denied.add("rma.read");
    await expect(service.getById(created.id, command.actor)).rejects.toMatchObject({ code: "RMA_PERMISSION_DENIED" });
    expect((await service.listPage({}, command.actor)).items).toEqual([]);
  });
});

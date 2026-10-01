import type {
  IRmaEmployeeDirectoryPort,
  IRmaNotificationPort,
  IRmaRecipientPort,
  IRmaTicketPort,
} from "@features/rma/contracts/IRmaIntegrationPorts";
import type { IRmaCase, IRmaEvent } from "@features/rma/domain/RmaTypes";
import { RmaPostCommitEffects } from "@features/rma/services/RmaPostCommitEffects";

const rma = {
  id: 31, code: "RMA-31", ticketId: 42, customerId: 2, projectId: 3,
  oldDeviceId: 501, oldSerialSnapshot: "OLD", ownerId: 17,
  ownerEmail: "OWNER@CTIN.VN", vendorId: 7, rmaCreatedAt: "2026-08-20",
  outcomeType: "Pending", status: "Draft", openOperationKey: "open-key",
  consistencyState: "Consistent", version: 'W/"1"', modifiedAt: "2026-08-28T08:00:00Z",
} as IRmaCase;

const event = (eventType: IRmaEvent["eventType"] = "Created"): IRmaEvent => ({
  id: 1, code: `RMA-31-${eventType}`, rmaCaseId: 31, ticketId: 42,
  eventType, statusAfter: "Draft", actorEmailSnapshot: "actor@ctin.vn",
  actorDisplayNameSnapshot: "Kỹ sư A", occurredAt: "2026-08-28T08:00:00Z",
  operationKey: `root:${eventType}`, persistenceState: "Completed", attemptCount: 1, version: 'W/"1"',
});

class Tickets implements IRmaTicketPort {
  public readonly activities: any[] = [];
  public async getById(): Promise<any> { return undefined; }
  public async appendActivity(input: any): Promise<void> { this.activities.push(input); }
}

class Notifications implements IRmaNotificationPort {
  public readonly intents: any[] = [];
  public readonly dispatched: number[][] = [];
  public async enqueue(input: any): Promise<any> {
    this.intents.push(input); return { id: this.intents.length, created: true };
  }
  public async dispatch(ids: readonly number[]): Promise<any> {
    this.dispatched.push([...ids]); return { sent: ids.length, failed: 0 };
  }
}

class Recipients implements IRmaRecipientPort {
  public async resolve(): Promise<any> {
    return {
      ownerEmails: ["owner@ctin.vn"], oldOwnerEmails: ["old@ctin.vn", "OWNER@ctin.vn"],
      actorEmails: ["actor@ctin.vn"], teamLeadEmails: ["lead@ctin.vn", "OWNER@CTIN.VN"],
    };
  }
}

class Employees implements IRmaEmployeeDirectoryPort {
  public async findByEmail(): Promise<any> { return undefined; }
  public async getById(id: number): Promise<any> {
    return id === 9 ? { id, email: "old@ctin.vn", displayName: "Owner cũ", active: true } : undefined;
  }
  public async listActive(): Promise<any[]> { return []; }
}

const fixture = () => {
  const tickets = new Tickets();
  const notifications = new Notifications();
  const effects = new RmaPostCommitEffects(tickets, notifications, new Recipients(), new Employees());
  return { effects, tickets, notifications };
};

const deferred = <T,>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((settle) => { resolve = settle; });
  return { promise, resolve };
};

describe("RmaPostCommitEffects", () => {
  test("writes Ticket Activity and notifies the Created Owner once", async () => {
    const { effects, tickets, notifications } = fixture();
    const result = await effects.run({ rmaCase: rma, event: event(), actor: { email: "actor@ctin.vn", displayName: "A" }, operationKey: "root:Created" });
    expect(tickets.activities).toHaveLength(1);
    expect(notifications.intents).toHaveLength(1);
    expect(notifications.intents[0]).toMatchObject({
      idempotencyKey: "RMA:31:root:Created:NOTIFY:owner@ctin.vn",
      recipientEmails: ["owner@ctin.vn"],
    });
    expect(result.warnings).toEqual([]);
  });

  test("deduplicates old/new Owner and adds scoped Team Leads for VendorRejected", async () => {
    const ownerFixture = fixture();
    await ownerFixture.effects.run({
      rmaCase: rma,
      event: event("OwnerChanged"),
      actor: { email: "actor@ctin.vn", displayName: "A" },
      operationKey: "root:OwnerChanged",
      previousOwnerId: 9,
    });
    expect(ownerFixture.notifications.intents.map((item) => item.recipientEmails[0]).sort())
      .toEqual(["old@ctin.vn", "owner@ctin.vn"]);

    const rejectedFixture = fixture();
    await rejectedFixture.effects.run({
      rmaCase: { ...rma, status: "VendorRejected" },
      event: event("VendorRejected"),
      actor: { email: "actor@ctin.vn", displayName: "A" },
      operationKey: "root:VendorRejected",
    });
    expect(rejectedFixture.notifications.intents.map((item) => item.recipientEmails[0]).sort())
      .toEqual(["lead@ctin.vn", "owner@ctin.vn"]);
  });

  test("runs Ticket Activity and recipient NotificationLogs concurrently, then waits for both branches", async () => {
    const { effects, tickets, notifications } = fixture();
    const activityGate = deferred<void>();
    const firstLogGate = deferred<any>();
    const secondLogGate = deferred<any>();
    const dispatchStarted = deferred<void>();
    const dispatchGate = deferred<void>();
    jest.spyOn(tickets, "appendActivity").mockImplementation(async (input) => {
      tickets.activities.push(input);
      await activityGate.promise;
    });
    jest.spyOn(notifications, "enqueue").mockImplementation((input) => {
      notifications.intents.push(input);
      return notifications.intents.length === 1 ? firstLogGate.promise : secondLogGate.promise;
    });
    jest.spyOn(notifications, "dispatch").mockImplementation(async (ids) => {
      notifications.dispatched.push([...ids]);
      dispatchStarted.resolve(undefined);
      await dispatchGate.promise;
      return { sent: ids.length, failed: 0 };
    });

    let settled = false;
    const running = effects.run({
      rmaCase: rma,
      event: event("OwnerChanged"),
      actor: { email: "actor@ctin.vn", displayName: "A" },
      operationKey: "root:OwnerChanged",
      previousOwnerId: 9,
    }).finally(() => { settled = true; });
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();

    expect(tickets.activities).toHaveLength(1);
    expect(notifications.intents).toHaveLength(2);
    expect(notifications.dispatched).toEqual([]);

    secondLogGate.resolve({ id: 2, created: true });
    firstLogGate.resolve({ id: 1, created: true });
    await dispatchStarted.promise;
    expect(notifications.dispatched).toEqual([[1, 2]]);

    dispatchGate.resolve(undefined);
    await Promise.resolve();
    expect(settled).toBe(false);
    activityGate.resolve(undefined);
    await running;
    expect(settled).toBe(true);
  });

  test("does not duplicate the RMA event type when it is already the resulting status", async () => {
    const { effects, tickets } = fixture();
    await effects.run({
      rmaCase: { ...rma, status: "VendorRejected" },
      event: { ...event("VendorRejected"), statusAfter: "VendorRejected" },
      actor: { email: "actor@ctin.vn", displayName: "A" },
      operationKey: "root:VendorRejected",
    });

    expect(tickets.activities[0].summary).toBe("[RMA] RMA-31 - VendorRejected");
  });

  test("does not publish effects for a non-completed business event", async () => {
    const { effects, tickets, notifications } = fixture();
    const result = await effects.run({
      rmaCase: rma,
      event: { ...event(), persistenceState: "Failed" },
      actor: { email: "actor@ctin.vn", displayName: "A" },
      operationKey: "root:Created",
    });
    expect(tickets.activities).toEqual([]);
    expect(notifications.intents).toEqual([]);
    expect(result.warnings).toContain("RMA_EVENT_NOT_COMPLETED");
  });

  test("returns warnings instead of rolling back when activity or dispatch fails", async () => {
    const { effects, tickets, notifications } = fixture();
    jest.spyOn(tickets, "appendActivity").mockRejectedValueOnce(new Error("ticket down"));
    jest.spyOn(notifications, "dispatch").mockRejectedValueOnce(new Error("mail down"));
    const result = await effects.run({
      rmaCase: rma, event: event("GoodDeviceReceived"),
      actor: { email: "actor@ctin.vn", displayName: "A" }, operationKey: "root:GoodDeviceReceived",
    });
    expect(result.warnings).toEqual(expect.arrayContaining(["RMA_TICKET_ACTIVITY_FAILED", "RMA_NOTIFICATION_DISPATCH_FAILED"]));
    expect(effects.getWarnings(31)).toEqual(expect.arrayContaining(["RMA_TICKET_ACTIVITY_FAILED", "RMA_NOTIFICATION_DISPATCH_FAILED"]));
  });
});

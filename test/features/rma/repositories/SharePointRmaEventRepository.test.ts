import type { IRmaEventCreateRecord } from "@features/rma/domain/RmaTypes";
import { SharePointRmaEventRepository } from "@features/rma/repositories/sharepoint/SharePointRmaEventRepository";
import { InMemoryRmaEventRepository } from "@features/rma/repositories/mock/InMemoryRmaRepositories";

const eventRecord: IRmaEventCreateRecord = {
  code: "RMA-31-Created",
  rmaCaseId: 31,
  ticketId: 42,
  eventType: "Created",
  statusAfter: "Draft",
  actorEmailSnapshot: "engineer@ctin.vn",
  actorDisplayNameSnapshot: "Kỹ sư A",
  occurredAt: "2026-08-28T08:00:00.000Z",
  operationKey: "RMA:OPEN:b8c3b732:Created",
  persistenceState: "Pending",
  attemptCount: 1,
};

const fakeContext = (post = jest.fn()): any => ({
  pageContext: { web: { absoluteUrl: "https://example.sharepoint.com/sites/tss" } },
  spHttpClient: { post, get: jest.fn() },
});

describe("RMA event repositories", () => {
  test("begin is idempotent and Completed events are append-only", async () => {
    const repository = new InMemoryRmaEventRepository();
    const first = await repository.begin(eventRecord);
    const second = await repository.begin(eventRecord);
    expect(first.created).toBe(true);
    expect(second).toEqual({ event: first.event, created: false });

    const completed = await repository.markCompleted(first.event.id, first.event.version);
    expect(completed.persistenceState).toBe("Completed");
    expect(await repository.markCompleted(completed.id, completed.version)).toEqual(completed);
    await expect(repository.markFailed(completed.id, completed.version, "RMA_OPERATION_FAILED"))
      .rejects.toMatchObject({ code: "RMA_OPERATION_FAILED" });
  });

  test("queries OperationKey exactly and maps stale event ETag", async () => {
    const post = jest.fn().mockResolvedValue({ ok: false, status: 412, text: async () => "hidden" });
    const repository = new SharePointRmaEventRepository(fakeContext(post));
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({ items: [], nextLink: undefined });
    await repository.getByOperationKey("root:key");
    expect(getItems).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
      filter: "OperationKey eq 'root:key'",
      top: 2,
    }));

    jest.spyOn(repository, "getItemById").mockResolvedValue({
      Id: 10,
      Title: "Event",
      RmaCaseId: { Id: 31 },
      TicketId: { Id: 42 },
      EventType: "Created",
      ActorEmailSnapshot: "engineer@ctin.vn",
      ActorDisplayNameSnapshot: "Kỹ sư A",
      OccurredAt: "2026-08-28T08:00:00.000Z",
      OperationKey: "root:key",
      PersistenceState: "Pending",
      AttemptCount: 1,
      "@odata.etag": 'W/"1"',
    });
    jest.spyOn(repository, "ensureListItemEntityType").mockResolvedValue("SP.Data.TSS_x005f_RMAEventsListItem");
    await expect(repository.markCompleted(10, 'W/"1"')).rejects.toMatchObject({
      code: "RMA_CONCURRENT_UPDATE",
    });
  });
});

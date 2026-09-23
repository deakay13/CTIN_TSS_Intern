import { RmaDomainError } from "@features/rma/domain/RmaErrors";
import type { IRmaCaseCreateRecord } from "@features/rma/domain/RmaTypes";
import { SharePointRmaCaseRepository } from "@features/rma/repositories/sharepoint/SharePointRmaCaseRepository";
import { InMemoryRmaCaseRepository } from "@features/rma/repositories/mock/InMemoryRmaRepositories";

const createRecord: IRmaCaseCreateRecord = {
  code: "RMA-20260828-B8C3B732",
  ticketId: 42,
  customerId: 2,
  projectId: 3,
  oldDeviceId: 501,
  oldSerialSnapshot: "OLD-01",
  ownerId: 17,
  vendorId: 7,
  rmaCreatedAt: "2026-08-28",
  outcomeType: "Pending",
  status: "Draft",
  activeDeviceKey: "DEVICE:501",
  openOperationKey: "b8c3b732-e93b-4b06-9f6a-92db150c02c5",
  consistencyState: "Pending",
};

const fakeContext = (post = jest.fn()): any => ({
  pageContext: { web: { absoluteUrl: "https://example.sharepoint.com/sites/tss" } },
  spHttpClient: { post, get: jest.fn() },
});

describe("SharePointRmaCaseRepository", () => {
  test("uses the exact active-device key and forwards nextLink cursors", async () => {
    const repository = new SharePointRmaCaseRepository(fakeContext());
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({ items: [], nextLink: undefined });
    await repository.getActiveByDeviceId(501);
    expect(getItems).toHaveBeenCalledWith(expect.any(String), expect.objectContaining({
      filter: "ActiveDeviceKey eq 'DEVICE:501'",
      top: 2,
    }));

    const getByUrl = jest.spyOn(repository, "getItemsByUrl").mockResolvedValue({ items: [], nextLink: "cursor-2" });
    await repository.listPage({ nextLink: "cursor-1", pageSize: 999 });
    expect(getByUrl).toHaveBeenCalledWith("cursor-1");
    expect(getItems).toHaveBeenCalledTimes(1);
  });

  test("keeps active-device lookup batches small enough for SharePoint query-string limits", async () => {
    const info = jest.spyOn(console, "info").mockImplementation(() => undefined);
    const repository = new SharePointRmaCaseRepository(fakeContext());
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({ items: [], nextLink: undefined });

    await repository.getActiveByDeviceIds(Array.from({ length: 25 }, (_, index) => index + 1));

    expect(getItems).toHaveBeenCalledTimes(3);
    getItems.mock.calls.forEach(([, options]) => {
      const filter = options?.filter || "";
      const keyCount = (filter.match(/ActiveDeviceKey eq/g) || []).length;
      expect(keyCount).toBeGreaterThan(0);
      expect(keyCount).toBeLessThanOrEqual(10);
      expect(filter.length).toBeLessThan(500);
    });
    const logs = info.mock.calls.map(([value]) => JSON.parse(String(value)));
    expect(logs).toEqual(expect.arrayContaining([
      expect.objectContaining({
        event: "RMA_CREATE_ACTIVE_CASE_BATCHES_STARTED",
        deviceCount: 25,
        batchCount: 3,
        batchSize: 10,
      }),
      expect.objectContaining({
        event: "RMA_CREATE_ACTIVE_CASE_BATCH_COMPLETED",
        batchIndex: 3,
        batchCount: 3,
        deviceCount: 5,
        durationMs: expect.any(Number),
      }),
      expect.objectContaining({
        event: "RMA_CREATE_ACTIVE_CASE_BATCHES_COMPLETED",
        deviceCount: 25,
        batchCount: 3,
        requestCount: 3,
        durationMs: expect.any(Number),
      }),
    ]));
  });

  test("maps HTTP 412 to the stable concurrency error without exposing the response body", async () => {
    const post = jest.fn().mockResolvedValue({
      ok: false,
      status: 412,
      text: async () => "sensitive SharePoint response",
    });
    const repository = new SharePointRmaCaseRepository(fakeContext(post));
    jest.spyOn(repository, "ensureListItemEntityType").mockResolvedValue("SP.Data.TSS_x005f_RMACasesListItem");

    await expect(repository.update(31, { notes: "Ghi chú" }, 'W/"3"')).rejects.toMatchObject({
      code: "RMA_CONCURRENT_UPDATE",
      context: { rmaCaseId: 31 },
    });
    expect(post.mock.calls[0][2].headers).toEqual(expect.objectContaining({
      "IF-MATCH": 'W/"3"',
      "X-HTTP-Method": "MERGE",
    }));
  });

  test("requires an expected version", async () => {
    const repository = new SharePointRmaCaseRepository(fakeContext());
    await expect(repository.update(31, { notes: "Ghi chú" }, " ")).rejects.toBeInstanceOf(RmaDomainError);
  });

  test("in-memory adapter reconciles create and enforces active-device uniqueness", async () => {
    const repository = new InMemoryRmaCaseRepository();
    const created = await repository.create(createRecord);
    expect(await repository.create(createRecord)).toEqual(created);
    await expect(repository.create({
      ...createRecord,
      code: "RMA-20260828-CCCCCCCC",
      openOperationKey: "cccccccc-0000-0000-0000-000000000000",
    })).rejects.toMatchObject({
      code: "RMA_ACTIVE_CASE_EXISTS",
      context: { existingRmaCaseId: created.id },
    });
    expect((await repository.update(created.id, { notes: "A" }, created.version)).version).not.toBe(created.version);
  });
});

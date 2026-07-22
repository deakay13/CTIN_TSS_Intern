import MockAssetRmaRepository from "@features/supportMock/MockAssetRmaRepository";

describe("MockAssetRmaRepository", () => {
  it("persists an append-only RMA event timeline", async () => {
    const storage = new Map<string, string>();
    const first = new MockAssetRmaRepository(storage, { cases: [], events: [] });
    const rmaCase = await first.create({
      ticketId: 1,
      assetId: 1001,
      originalSerialNumber: "OLD",
      status: "Opened",
      openedAt: new Date("2026-08-01T00:00:00.000Z"),
    });
    await first.append({
      rmaCaseId: rmaCase.id,
      ticketId: rmaCase.ticketId,
      toStatus: "Opened",
      actor: { email: "ops@example.test", displayName: "Ops" },
      occurredAt: new Date("2026-08-01T00:00:00.000Z"),
      changes: {},
    });

    await expect(new MockAssetRmaRepository(storage, { cases: [], events: [] }).getEvents(rmaCase.id))
      .resolves.toMatchObject([{ rmaCaseId: rmaCase.id, toStatus: "Opened" }]);
  });
});

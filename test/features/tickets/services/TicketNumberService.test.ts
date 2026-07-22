import { TicketNumberService, type ITicketNumberRepository } from "@features/tickets";

class FakeTicketNumberRepository implements ITicketNumberRepository {
  public constructor(private readonly occupied: readonly string[]) {}

  public async exists(ticketNumber: string): Promise<boolean> {
    return this.occupied.indexOf(ticketNumber) >= 0;
  }
}

describe("TicketNumberService", () => {
  it("formats a number from an explicit prefix, date, and sequence", async () => {
    const service = new TicketNumberService(new FakeTicketNumberRepository([]));

    await expect(
      service.allocate({
        prefix: "TSS",
        occurredAt: new Date("2026-07-22T00:00:00.000Z"),
        initialSequence: 7,
      }),
    ).resolves.toBe("TSS-20260722-0007");
  });

  it("retries the next sequence when a generated number already exists", async () => {
    const service = new TicketNumberService(
      new FakeTicketNumberRepository(["TSS-20260722-0007"]),
    );

    await expect(
      service.allocate({
        prefix: "TSS",
        occurredAt: new Date("2026-07-22T00:00:00.000Z"),
        initialSequence: 7,
      }),
    ).resolves.toBe("TSS-20260722-0008");
  });
});

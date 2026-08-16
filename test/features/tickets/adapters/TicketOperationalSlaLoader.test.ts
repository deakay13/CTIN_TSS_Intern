import { loadOperationalSla, relationFromSlaError } from "@features/tickets/adapters/TicketOperationalSlaLoader";

describe("TicketOperationalSlaLoader", () => {
  const ticket = { id: 11 } as any;

  it("returns Missing when no Ticket SLA row exists", async () => {
    await expect(loadOperationalSla({ get: jest.fn().mockResolvedValue(undefined) } as any, ticket))
      .resolves.toMatchObject({ state: "Missing" });
  });

  it("classifies invalid SLA relation errors separately from unavailable transport", () => {
    expect(relationFromSlaError(new Error("SLA definition was not found")).state).toBe("Invalid");
    expect(relationFromSlaError(new Error("network timeout")).state).toBe("Unavailable");
  });
});

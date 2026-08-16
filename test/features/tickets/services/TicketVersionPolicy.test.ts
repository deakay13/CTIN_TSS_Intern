import { isExpectedTicketVersion, nextTicketVersion } from "@features/tickets/services/policies/TicketVersionPolicy";

describe("TicketVersionPolicy", () => {
  it("requires an exact expected version and increments the command projection", () => {
    expect(isExpectedTicketVersion({ version: "4" } as any, "4")).toBe(true);
    expect(isExpectedTicketVersion({ version: "4" } as any, undefined)).toBe(false);
    expect(nextTicketVersion({ version: "4" } as any)).toBe("5");
  });
});

import { buildTicketRoutingContext, resolveTicketRoutingRegion } from "@features/tickets/services/policies/TicketRoutingContextPolicy";

describe("TicketRoutingContextPolicy", () => {
  it("keeps the canonical Customer, Project, Region, SLA and Severity routing inputs", () => {
    expect(buildTicketRoutingContext({
      customerKey: " MBF ",
      projectKey: " PRJ-001 ",
      region: " Bắc ",
      slaKey: " SLA-GOLD ",
      severity: " S2 ",
    })).toEqual({
      customerKey: "MBF",
      projectKey: "PRJ-001",
      region: "Bắc",
      slaKey: "SLA-GOLD",
      severity: "S2",
    });
  });

  it("does not send empty routing criteria to ADM", () => {
    expect(buildTicketRoutingContext({ customerKey: " ", region: "" })).toEqual({
      customerKey: undefined,
      projectKey: undefined,
      region: undefined,
      slaKey: undefined,
      severity: undefined,
    });
  });

  it("uses the Project Region before Customer Region, with Customer as fallback", () => {
    expect(resolveTicketRoutingRegion(" Miền Bắc ", "Miền Nam")).toBe("Miền Bắc");
    expect(resolveTicketRoutingRegion(" ", " Miền Nam ")).toBe("Miền Nam");
    expect(resolveTicketRoutingRegion(undefined, undefined)).toBeUndefined();
  });
});

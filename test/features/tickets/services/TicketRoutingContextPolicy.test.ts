import {
  buildTicketRoutingContext,
  resolveTicketRoutingDomainKey,
  resolveTicketRoutingRegion,
} from "@features/tickets/services/policies/TicketRoutingContextPolicy";

describe("TicketRoutingContextPolicy", () => {
  it("keeps the canonical routing inputs including Domain and Specialization", () => {
    expect(buildTicketRoutingContext({
      customerKey: " MBF ",
      projectKey: " PRJ-001 ",
      region: " Bắc ",
      slaKey: " SLA-GOLD ",
      severity: " S2 ",
      domainKey: " INFRA ",
      specializationKey: " SYS-SRV-OS ",
    })).toEqual({
      customerKey: "MBF",
      projectKey: "PRJ-001",
      region: "Bắc",
      slaKey: "SLA-GOLD",
      severity: "S2",
      domainKey: "INFRA",
      specializationKey: "SYS-SRV-OS",
    });
  });

  it("does not send empty routing criteria to ADM", () => {
    expect(buildTicketRoutingContext({ customerKey: " ", region: "" })).toEqual({
      customerKey: undefined,
      projectKey: undefined,
      region: undefined,
      slaKey: undefined,
      severity: undefined,
      domainKey: undefined,
      specializationKey: undefined,
    });
  });

  it("uses the Project Region before Customer Region, with Customer as fallback", () => {
    expect(resolveTicketRoutingRegion(" Miền Bắc ", "Miền Nam")).toBe("Miền Bắc");
    expect(resolveTicketRoutingRegion(" ", " Miền Nam ")).toBe("Miền Nam");
    expect(resolveTicketRoutingRegion(undefined, undefined)).toBeUndefined();
  });

  it("resolves the hidden Domain from the selected Specialization", () => {
    expect(resolveTicketRoutingDomainKey(" sys-srv-os ", {
      specializations: [{
        id: 11,
        value: "SYS-SRV-OS",
        label: "Hệ điều hành máy chủ",
        domainValue: "INFRA",
        domainLabel: "Hạ tầng",
      }],
    })).toBe("INFRA");
    expect(resolveTicketRoutingDomainKey("UNKNOWN", { specializations: [] })).toBeUndefined();
  });
});

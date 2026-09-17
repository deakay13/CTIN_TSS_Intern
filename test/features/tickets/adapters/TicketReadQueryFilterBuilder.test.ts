import { buildTicketBusinessFilter } from "@features/tickets/adapters/sharepointAdapter/TicketReadQueryFilterBuilder";

describe("TicketReadQueryFilterBuilder", () => {
  it("builds status and customer filters correctly", () => {
    const filter = buildTicketBusinessFilter({
      status: ["New", "InProgress"],
      customerId: 5,
    });
    expect(filter).toBe("(Status eq 'New' or Status eq 'InProgress') and CustomerIdId eq 5");
  });

  it("targets RequesterEmail when search term is an email address", () => {
    const filter = buildTicketBusinessFilter({
      search: "engineer@ctin.vn",
    });
    expect(filter).toBe("substringof('engineer@ctin.vn',RequesterEmail)");
  });

  it("targets TicketCode when search term is a ticket code pattern or numeric id", () => {
    const filterTkt = buildTicketBusinessFilter({ search: "TKT-00101" });
    expect(filterTkt).toBe("substringof('TKT-00101',TicketCode)");

    const filterTss = buildTicketBusinessFilter({ search: "tss_123" });
    expect(filterTss).toBe("substringof('tss_123',TicketCode)");

    const filterNum = buildTicketBusinessFilter({ search: "9876" });
    expect(filterNum).toBe("substringof('9876',TicketCode)");
  });

  it("targets TicketCode and Subject for general search terms", () => {
    const filter = buildTicketBusinessFilter({
      search: "abc",
    });
    expect(filter).toBe("(substringof('abc',TicketCode) or substringof('abc',Subject))");
  });

  it("escapes single quotes in search terms safely", () => {
    const filter = buildTicketBusinessFilter({
      search: "O'Brien",
    });
    expect(filter).toBe("(substringof('O''Brien',TicketCode) or substringof('O''Brien',Subject))");
  });
});

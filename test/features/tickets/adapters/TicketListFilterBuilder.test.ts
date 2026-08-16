import { buildTicketListFilter } from "@features/tickets/adapters/sharepointAdapter/TicketListFilterBuilder";

describe("buildTicketListFilter", () => {
  it("uses canonical fields and escapes OData string values", () => {
    expect(buildTicketListFilter({ status: ["New", "InProgress"], customerId: 4, search: "O'Brien" } as any))
      .toBe("(Status eq 'New' or Status eq 'InProgress') and CustomerIdId eq 4 and (substringof('O''Brien',TicketCode) or substringof('O''Brien',Subject) or substringof('O''Brien',RequesterEmail) or substringof('O''Brien',CustomerCode) or substringof('O''Brien',ProjectCode) or substringof('O''Brien',DeviceCode) or substringof('O''Brien',SerialNumber))");
  });
});

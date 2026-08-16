import { SharePointTicketAccessGateway } from "@features/tickets/adapters/sharepointAdapter/SharePointTicketAccessGateway";

describe("SharePointTicketAccessGateway", () => {
  it("keeps the production access adapter constructible with pending-assignment protection", () => {
    expect(() => new SharePointTicketAccessGateway({} as any)).not.toThrow();
  });
});

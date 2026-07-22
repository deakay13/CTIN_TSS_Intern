import {
  getRoutePathFromKey,
  isValidDeepLinkRouteKey,
  parseDeepLinkSubEntityId,
} from "@core/helper/teamsDeepLinkHelper";

describe("teamsDeepLinkHelper", () => {
  it("recognizes TSS routes and resolves a ticket-detail deep link", () => {
    expect(isValidDeepLinkRouteKey("tickets")).toBe(true);
    expect(parseDeepLinkSubEntityId("ticketDetail:42")).toMatchObject({
      routeKey: "ticketDetail",
      itemId: 42,
    });
    expect(getRoutePathFromKey("ticketDetail", { itemId: 42 })).toBe("/tickets/42");
  });

  it("falls back to the ticket queue when detail navigation has no ticket id", () => {
    expect(getRoutePathFromKey("ticketDetail", {})).toBe("/tickets");
  });
});

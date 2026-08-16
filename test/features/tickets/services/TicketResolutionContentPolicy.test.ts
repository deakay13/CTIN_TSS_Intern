import { hasCompleteClosureContent, mergeResolutionContent, toPersistedResolutionChanges } from "@features/tickets/services/policies/TicketResolutionContentPolicy";

describe("TicketResolutionContentPolicy", () => {
  it("merges omitted command fields from the stored Ticket and trims values", () => {
    const ticket = { rootCause: " cause ", workaround: " work ", resolution: " resolve " } as any;
    expect(mergeResolutionContent(ticket, { resolution: " new resolution " })).toEqual({ rootCause: "cause", workaround: "work", resolution: "new resolution" });
  });

  it("requires all three closure fields and persists explicit empty values", () => {
    expect(hasCompleteClosureContent({ rootCause: "a", workaround: "b", resolution: "c" })).toBe(true);
    expect(hasCompleteClosureContent({ rootCause: "a", workaround: " ", resolution: "c" })).toBe(false);
    expect(toPersistedResolutionChanges({ rootCause: undefined, workaround: "b", resolution: "c" })).toEqual({ rootCause: "", workaround: "b", resolution: "c" });
  });
});

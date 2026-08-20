import { operationKey, parsePayload } from "@features/tickets/services/TicketSlaTransitionCoordinator";

describe("TicketSlaTransitionCoordinator journal contract", () => {
  it("creates deterministic operation keys", () => {
    expect(operationKey(3, "Resolve", "corr-1")).toBe("ticket-sla:3:Resolve:corr-1");
  });

  it("rejects malformed or unversioned journal payloads", () => {
    expect(parsePayload("not-json")).toBeUndefined();
    expect(parsePayload(JSON.stringify({ schemaVersion: 2 }))).toBeUndefined();
    expect(parsePayload(JSON.stringify({
      schemaVersion: 1,
      operationType: "Resolve",
      actionCode: "ticket.resolve",
      occurredAt: "2026-08-20T09:00:00.000Z",
      slaEventKey: "ticket-sla:3:Resolve:corr-1",
      changes: { status: "Resolved" },
    }))).toBeDefined();
  });
});

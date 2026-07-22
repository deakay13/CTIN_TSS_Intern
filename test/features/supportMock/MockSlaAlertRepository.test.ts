import { MockSlaAlertRepository } from "@features/supportMock";
import type { ISlaAlert } from "@features/supportSla";

const alert: ISlaAlert = {
  key: "11:response:AtRisk:1",
  ticketId: 11,
  target: "response",
  state: "AtRisk",
  policyVersion: 1,
  occurredAt: new Date("2026-07-22T00:24:00.000Z"),
};

describe("MockSlaAlertRepository", () => {
  it("persists an alert key once across repository instances", async () => {
    const storage = new Map<string, string>();
    const firstRepository = new MockSlaAlertRepository(storage);

    await expect(firstRepository.appendIfAbsent(alert)).resolves.toBe(true);
    await expect(new MockSlaAlertRepository(storage).appendIfAbsent(alert)).resolves.toBe(false);
    await expect(firstRepository.getAll()).resolves.toHaveLength(1);
  });
});

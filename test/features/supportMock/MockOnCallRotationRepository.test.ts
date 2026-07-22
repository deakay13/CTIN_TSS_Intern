import { MockOnCallRotationRepository } from "@features/supportMock";

describe("MockOnCallRotationRepository", () => {
  it("persists a created rotation and finds it as active coverage", async () => {
    const storage = new Map<string, string>();
    const first = new MockOnCallRotationRepository(storage, []);
    const created = await first.create({
      region: "South", startsAt: new Date("2026-08-01T00:00:00.000Z"), endsAt: new Date("2026-08-08T00:00:00.000Z"),
      primary: { email: "south@example.test", displayName: "South engineer" },
    });
    await expect(new MockOnCallRotationRepository(storage, []).findCoverage("South", new Date("2026-08-02T00:00:00.000Z"))).resolves.toEqual([created]);
  });
});

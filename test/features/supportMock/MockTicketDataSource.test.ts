import MockTicketDataSource from "@features/supportMock/MockTicketDataSource";
import type { ISupportAccess } from "@features/supportAccess";

const northAccess: ISupportAccess = {
  email: "operator@ctin.vn",
  displayName: "Operator",
  isActive: true,
  roles: ["OperationsManager"],
  permittedRegions: ["North"],
  permittedSupportProjectIds: [],
  skillIds: [],
};

describe("MockTicketDataSource", () => {
  it("serves JSON-backed tickets by access scope and returns timeline events", async () => {
    const source = new MockTicketDataSource();

    const queue = await source.loadQueue(northAccess);

    expect(queue).toHaveLength(1);
    expect(queue[0].region).toBe("North");
    await expect(source.loadEvents(queue[0].id)).resolves.toHaveLength(1);
  });
});

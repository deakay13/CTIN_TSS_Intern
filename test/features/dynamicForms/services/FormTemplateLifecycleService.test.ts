import {
  createMockFrmRuntime,
  type IMockFrmActor,
} from "@features/supportMock";

const manager: IMockFrmActor = {
  isActive: true,
  roles: ["OperationsManager"],
};

describe("FormTemplateLifecycleService", () => {
  it("publishes a Draft and archives the previous Published version", async () => {
    const { lifecycleService } = createMockFrmRuntime(manager);

    const published = await lifecycleService.publish("CLOSE-DEFAULT", 2);

    expect(published.status).toBe("Published");
    expect((await lifecycleService.get("CLOSE-DEFAULT", 1))?.status)
      .toBe("Archived");
  });
});

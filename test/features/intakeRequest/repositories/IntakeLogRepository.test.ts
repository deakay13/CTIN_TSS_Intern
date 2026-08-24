import IntakeLogRepository from "@features/intakeRequest/repositories/IntakeLogRepository";

describe("IntakeLogRepository", () => {
  it("does not create a duplicate notification log for an existing idempotency key", async () => {
    const repository = new IntakeLogRepository({
      spHttpClient: {},
      pageContext: { user: { email: "tester@ctin.vn" } },
    } as any);
    const getItems = jest.spyOn(repository, "getItems").mockResolvedValue({ items: [{ Id: 31 }] } as any);
    const addItem = jest.spyOn(repository, "addItem").mockResolvedValue({ Id: 32 } as any);

    await repository.addNotificationLog({
      status: "Success",
      intakeId: 4,
      idempotencyKey: "Intake-Update-4",
    });

    expect(getItems).toHaveBeenCalledWith(
      "TSS_NotificationLogs",
      expect.objectContaining({
        filter: "IdempotencyKey eq 'Intake-Update-4'",
        select: ["Id"],
        top: 1,
      }),
    );
    expect(addItem).not.toHaveBeenCalled();
  });
});

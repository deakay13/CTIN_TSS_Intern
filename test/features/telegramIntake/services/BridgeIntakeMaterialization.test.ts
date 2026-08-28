/** @jest-environment node */

import IntakeService from "../../../../src/features/intakeRequest/services/IntakeService";
import type { IIntakeRequest } from "../../../../src/features/intakeRequest/models/IIntakeRequest";

describe("Bridge Intake materialization", () => {
  it("acknowledges with the SharePoint ID instead of the bridge ID", async () => {
    const bridgeItem = {
      id: -7,
      bridgeIntakeId: 7,
      recordOrigin: "bridge",
      sourceMessageId: "telegram:message-7",
    } as unknown as IIntakeRequest;
    const queryRepo = {
      getIntakeById: jest.fn().mockResolvedValue(bridgeItem),
    } as any;
    const commandRepo = {
      ensureSharePointIntake: jest.fn().mockResolvedValue(742),
      updateIntake: jest.fn().mockResolvedValue(undefined),
    } as any;
    const logRepo = { addNotificationLog: jest.fn() } as any;
    const service = new IntakeService(queryRepo, commandRepo, {} as any, logRepo);

    await service.acknowledgeRequest(-7);

    expect(commandRepo.ensureSharePointIntake).toHaveBeenCalledWith(bridgeItem);
    expect(commandRepo.updateIntake).toHaveBeenCalledWith(742, { Status: "Confirmed" });
    expect(commandRepo.updateIntake).not.toHaveBeenCalledWith(7, expect.anything());
    expect(commandRepo.updateIntake).not.toHaveBeenCalledWith(-7, expect.anything());
  });
});

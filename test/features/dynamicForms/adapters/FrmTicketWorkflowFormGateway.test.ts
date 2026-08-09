import { FrmTicketWorkflowFormGateway } from "@features/dynamicForms/adapters/FrmTicketWorkflowFormGateway";
import type { FormResponseService, RuntimeFormService } from "@features/dynamicForms";

describe("FrmTicket workflow form gateway", () => {
  it("pins validation to the requested action instead of reusing Resolve", async () => {
    const runtimeService = {
      resolve: jest.fn().mockResolvedValue({
        template: {
          templateCode: "CLOSE-DEFAULT",
          version: 1,
          name: "Close form",
        },
        fields: [],
      }),
    } as unknown as RuntimeFormService;
    const validateStoredResponse = jest.fn()
      .mockResolvedValueOnce({
        valid: true,
        response: { id: "700", templateCode: "CLOSE-DEFAULT", version: 1 },
      })
      .mockResolvedValueOnce({ valid: false });
    const responseService = {
      validateStoredResponse,
    } as unknown as FormResponseService;
    const gateway = new FrmTicketWorkflowFormGateway(runtimeService, responseService);

    await expect(gateway.validate(71, 700, "Close"))
      .resolves.toMatchObject({ valid: true, responseId: 700 });
    await expect(gateway.validate(71, 700, "Approve"))
      .resolves.toMatchObject({ valid: false });
    expect(validateStoredResponse).toHaveBeenNthCalledWith(1, 71, 700, "Close");
    expect(validateStoredResponse).toHaveBeenNthCalledWith(2, 71, 700, "Approve");
  });
});

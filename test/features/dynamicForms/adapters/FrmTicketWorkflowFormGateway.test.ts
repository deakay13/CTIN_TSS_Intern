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

  it("loads the exact stored snapshot without resolving the current template", async () => {
    const runtimeService = { resolve: jest.fn() } as unknown as RuntimeFormService;
    const listByTicket = jest.fn().mockResolvedValue([
      {
        id: "700",
        ticketId: 71,
        templateCode: "CLOSE-DEFAULT",
        version: 1,
        templateSnapshot: {
          revisionLabel: "24.0",
          fields: [{ fieldCode: "Evidence", label: "Bằng chứng", type: "MultipleLines", required: true }],
        },
        answers: { Evidence: "Snapshot cũ" },
        responseSummary: "Bằng chứng: Snapshot cũ",
        submittedAt: "2026-08-10T00:00:00.000Z",
      },
    ]);
    const responseService = { listByTicket } as unknown as FormResponseService;
    const gateway = new FrmTicketWorkflowFormGateway(runtimeService, responseService);

    await expect(gateway.getResponse(71, 700)).resolves.toMatchObject({
      responseId: 700,
      templateCode: "CLOSE-DEFAULT",
      version: 1,
      fields: [expect.objectContaining({ fieldCode: "Evidence" })],
      answers: { Evidence: "Snapshot cũ" },
    });
    expect(listByTicket).toHaveBeenCalledWith(71);
    expect(runtimeService.resolve).not.toHaveBeenCalled();
  });
});

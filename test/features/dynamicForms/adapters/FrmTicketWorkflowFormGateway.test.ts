import { FrmTicketWorkflowFormGateway } from "@features/dynamicForms/adapters/FrmTicketWorkflowFormGateway";
import type { FormResponseService, RuntimeFormService } from "@features/dynamicForms";

describe("FrmTicket workflow form gateway", () => {
  it("revalidates RBAC, scope and template selection immediately before storing a response", async () => {
    const resolveForSubmission = jest.fn().mockResolvedValue({
      template: { templateCode: "RESOLVE-DEFAULT", version: 1 },
      fields: [],
    });
    const validateAndStore = jest.fn().mockResolvedValue({
      response: {
        id: "701", ticketId: 71, templateCode: "RESOLVE-DEFAULT", version: 1,
        responseSummary: "", answers: {},
      },
      findings: [],
    });
    const gateway = new FrmTicketWorkflowFormGateway(
      { resolveForSubmission } as unknown as RuntimeFormService,
      { validateAndStore } as unknown as FormResponseService,
    );

    await expect(gateway.validateAndStore({
      ticketId: 71,
      action: "Resolve",
      customerKey: "CUS-1",
      projectKey: "PRJ-1",
      ticketTypeKey: "Incident",
      severityCode: "HIGH",
      statusKey: "InProgress",
      templateCode: "RESOLVE-DEFAULT",
      version: 1,
      answers: {},
    })).resolves.toMatchObject({ response: { responseId: 701 }, findings: [] });
    expect(resolveForSubmission).toHaveBeenCalledWith({
      action: "Resolve",
      customerKey: "CUS-1",
      projectKey: "PRJ-1",
      ticketTypeKey: "Incident",
      severityCode: "HIGH",
      statusKey: "InProgress",
    });
    expect(validateAndStore).toHaveBeenCalledTimes(1);
    expect(validateAndStore).toHaveBeenCalledWith(expect.any(Object), {
      RootCause: false,
      Workaround: false,
      Resolution: true,
    });
  });

  it("makes only the final resolution mandatory for Ticket completion actions", async () => {
    const gateway = new FrmTicketWorkflowFormGateway(
      {
        resolve: jest.fn().mockResolvedValue({
          template: { templateCode: "CLOSE-DEFAULT", version: 1, name: "Close form" },
          fields: [
            { fieldCode: "RootCause", label: "Nguyên nhân gốc", type: "MultipleLines", required: true },
            { fieldCode: "Workaround", label: "Giải pháp tạm thời", type: "MultipleLines", required: true },
            { fieldCode: "Resolution", label: "Giải pháp cuối cùng", type: "MultipleLines", required: false },
          ],
        }),
      } as unknown as RuntimeFormService,
      {} as FormResponseService,
    );

    const form = await gateway.resolveForAction({ ticketId: 71, action: "Close" });
    expect(form.fields.map((field) => [field.fieldCode, field.required])).toEqual([
      ["RootCause", false],
      ["Workaround", false],
      ["Resolution", true],
    ]);
  });

  it("does not store a response when the applicable template changed before submit", async () => {
    const validateAndStore = jest.fn();
    const gateway = new FrmTicketWorkflowFormGateway(
      {
        resolveForSubmission: jest.fn().mockResolvedValue({
          template: { templateCode: "RESOLVE-CUSTOMER", version: 2 },
          fields: [],
        }),
      } as unknown as RuntimeFormService,
      { validateAndStore } as unknown as FormResponseService,
    );

    const result = await gateway.validateAndStore({
      ticketId: 71,
      action: "Resolve",
      customerKey: "CUS-1",
      templateCode: "RESOLVE-DEFAULT",
      version: 1,
      answers: {},
    });

    expect(result.response).toBeUndefined();
    expect(result.findings).toEqual([expect.objectContaining({ code: "TEMPLATE_SELECTION_STALE" })]);
    expect(validateAndStore).not.toHaveBeenCalled();
  });

  it("pins validation to the requested action instead of reusing Resolve", async () => {
    const runtimeService = {
      resolveForSubmission: jest.fn().mockResolvedValue({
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

    const closeContext = { ticketId: 71, action: "Close" as const, customerKey: "C1", projectKey: "P1" };
    const approveContext = { ticketId: 71, action: "Approve" as const, customerKey: "C1", projectKey: "P1" };
    await expect(gateway.validate(71, 700, closeContext))
      .resolves.toMatchObject({ valid: true, responseId: 700 });
    await expect(gateway.validate(71, 700, approveContext))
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

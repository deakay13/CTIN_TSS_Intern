import SharePointFormResponseRepository from "@features/dynamicForms/repositories/SharePointFormResponseRepository";
import type { IFormResponse } from "@features/dynamicForms/models/formResponse";

describe("SharePointFormResponseRepository", () => {
  const response: IFormResponse = {
    id: "",
    ticketId: 12,
    templateCode: "CLOSE-DEFAULT",
    version: 1,
    templateSnapshot: { templateCode: "CLOSE-DEFAULT", version: 1, revisionLabel: "1.0", action: "Close", fields: [] },
    answers: {},
    responseSummary: "",
    submittedAt: "2026-08-16T00:00:00.000Z",
  };

  it("does not turn an acknowledged create into a retryable failure when read-back fails", async () => {
    const repository = new SharePointFormResponseRepository({} as any) as any;
    Object.defineProperty(repository, "listTitle", { get: () => "TSS_FormResponses" });
    repository.addItem = jest.fn().mockResolvedValue({ Id: 701 });
    repository.getItemById = jest.fn().mockRejectedValue(new Error("network unavailable"));

    await expect(repository.create(response)).resolves.toMatchObject({ id: "701", ticketId: 12 });
    expect(repository.addItem).toHaveBeenCalledTimes(1);
  });

  it("keeps a present-row mapping failure visible", async () => {
    const repository = new SharePointFormResponseRepository({} as any) as any;
    Object.defineProperty(repository, "listTitle", { get: () => "TSS_FormResponses" });
    repository.addItem = jest.fn().mockResolvedValue({ Id: 701 });
    repository.getItemById = jest.fn().mockResolvedValue({ Id: 701, TicketId: { Id: 12 } });

    await expect(repository.create(response)).rejects.toThrow();
  });
});

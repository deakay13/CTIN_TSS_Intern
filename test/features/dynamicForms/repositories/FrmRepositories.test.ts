import type { WebPartContext } from "@microsoft/sp-webpart-base";
import FrmSharePointRepository from "@features/dynamicForms/repositories/FrmSharePointRepository";
import SharePointFormResponseRepository from "@features/dynamicForms/repositories/SharePointFormResponseRepository";
import type { IFormResponse } from "@features/dynamicForms/models/formResponse";

jest.mock("@microsoft/sp-http", () => {
  const SPHttpClient = jest.fn();
  (SPHttpClient as unknown as { configurations: { v1: object } }).configurations = { v1: {} };
  return { SPHttpClient };
});

class RepositoryHarness extends FrmSharePointRepository {
  public constructor(context: WebPartContext) {
    super(context, "https://tenant.sharepoint.com/sites/tss");
  }

  public buildListItemEndpoint(listTitle: string, itemId: number): string {
    return `https://tenant.sharepoint.com/${listTitle}/${itemId}`;
  }

  public update(expectedEtag?: string): Promise<void> {
    return this.updateItemWithEtag("TSS_FormTemplates", 20, { Title: "Updated" }, expectedEtag);
  }
}

const createHarness = (post: jest.Mock): RepositoryHarness =>
  new RepositoryHarness({ spHttpClient: { post } } as unknown as WebPartContext);

describe("DynamicForms - Repositories Suite", () => {
  describe("FrmSharePointRepository ETag update", () => {
    it("uses the ETag captured when the Draft was read", async () => {
      const post = jest.fn().mockResolvedValue({ ok: true, status: 204 });
      const repository = createHarness(post);
      const getItem = jest.spyOn(repository, "getItemById");

      await repository.update("\"loaded-etag\"");

      expect(getItem).not.toHaveBeenCalled();
      expect(post.mock.calls[0][2].headers["IF-MATCH"]).toBe("\"loaded-etag\"");
    });

    it("maps SharePoint 412 to a reload-required conflict", async () => {
      const post = jest.fn().mockResolvedValue({ ok: false, status: 412 });
      const repository = createHarness(post);

      await expect(repository.update("\"stale-etag\"")).rejects.toThrow("đã được người khác cập nhật");
    });

    it("maps a transport failure to a retryable SharePoint connection error", async () => {
      const post = jest.fn().mockRejectedValue(new Error("socket closed"));
      const repository = createHarness(post);

      await expect(repository.update("\"etag\"")).rejects.toThrow("Không thể kết nối SharePoint");
    });
  });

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
});

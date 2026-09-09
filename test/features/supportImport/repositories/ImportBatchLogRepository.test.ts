import { ImportBatchLogRepository } from "@features/supportImport/repositories/ImportBatchLogRepository";
import type { IImportBatchLogEntry } from "@features/supportImport/models/IImportBatchLog";

const entry: IImportBatchLogEntry = {
  fileName: "DuLieuDuAn_T9.xlsx",
  importedAt: new Date(2026, 8, 4, 14, 23, 5),
  importedByEmail: "minh842657913@gmail.com",
  importedByName: "Nguyễn Văn Minh",
  totalRows: 10000,
  newRows: 200,
  skippedRows: 9800,
  failedRows: 0,
  conflictRows: 3,
  status: "Completed",
};

const jsonResponse = (value: unknown) => ({ ok: true, json: async () => value });

describe("ImportBatchLogRepository", () => {
  it("creates a batch log item with a timestamp-derived code and no attachment when none is given", async () => {
    const post = jest.fn().mockResolvedValueOnce(jsonResponse({ Id: 9 }));
    const repository = new ImportBatchLogRepository({ post } as any, "https://example.test");

    await repository.logBatch(entry);

    expect(post).toHaveBeenCalledTimes(1);
    const [url, , options] = post.mock.calls[0];
    expect(url).toContain("TSS_ImportBatches");
    const body = JSON.parse(options.body);
    expect(body).toMatchObject({
      Title: "IMP-20260904-142305",
      FileName: "DuLieuDuAn_T9.xlsx",
      ImportedByEmail: "minh842657913@gmail.com",
      TotalRows: 10000,
      NewRows: 200,
      SkippedRows: 9800,
      FailedRows: 0,
      ConflictRows: 3,
      Status: "Completed",
    });
  });

  it("uploads an attachment to the created item when one is given", async () => {
    const post = jest.fn()
      .mockResolvedValueOnce(jsonResponse({ Id: 9 }))
      .mockResolvedValueOnce(jsonResponse({}));
    const repository = new ImportBatchLogRepository({ post } as any, "https://example.test");

    await repository.logBatch(entry, [{ fileName: "chi-tiet-loi.csv", content: "Loại,Dòng Excel,Chi tiết" }]);

    expect(post).toHaveBeenCalledTimes(2);
    const [attachmentUrl, , attachmentOptions] = post.mock.calls[1];
    expect(attachmentUrl).toContain("items(9)/AttachmentFiles/add(FileName='chi-tiet-loi.csv')");
    expect(attachmentOptions.body).toBe("Loại,Dòng Excel,Chi tiết");
  });

  it("throws when attachments exist but item creation returns no usable Id", async () => {
    const post = jest.fn().mockResolvedValueOnce(jsonResponse({}));
    const repository = new ImportBatchLogRepository({ post } as any, "https://example.test");

    await expect(repository.logBatch(entry, [{ fileName: "chi-tiet-loi.csv", content: "x" }])).rejects.toThrow("không trả về mã");

    expect(post).toHaveBeenCalledTimes(1);
  });

  it("throws with the SharePoint error body when creating the log item fails", async () => {
    const post = jest.fn().mockResolvedValueOnce({ ok: false, text: async () => "List does not exist" });
    const repository = new ImportBatchLogRepository({ post } as any, "https://example.test");

    await expect(repository.logBatch(entry)).rejects.toThrow("List does not exist");
  });

  it("throws with the SharePoint error body when the attachment upload fails", async () => {
    const post = jest.fn()
      .mockResolvedValueOnce(jsonResponse({ Id: 9 }))
      .mockResolvedValueOnce({ ok: false, text: async () => "Attachment rejected" });
    const repository = new ImportBatchLogRepository({ post } as any, "https://example.test");

    await expect(repository.logBatch(entry, [{ fileName: "x.csv", content: "x" }])).rejects.toThrow("Attachment rejected");
  });

  it("uploads every attachment with its declared content type", async () => {
    const post = jest.fn()
      .mockResolvedValueOnce(jsonResponse({ Id: 9 }))
      .mockResolvedValueOnce(jsonResponse({}))
      .mockResolvedValueOnce(jsonResponse({}));
    const repository = new ImportBatchLogRepository({ post } as any, "https://example.test");

    await repository.logBatch(entry, [
      { fileName: "du-lieu-nhap-v1.json", content: "{}", mimeType: "application/json" },
      { fileName: "chi-tiet-loi.csv", content: "x" },
    ]);

    expect(post).toHaveBeenCalledTimes(3);
    expect(post.mock.calls[1][2].headers).toEqual({ "Content-Type": "application/json" });
    expect(post.mock.calls[2][2].headers).toEqual({ "Content-Type": "text/csv" });
  });
});

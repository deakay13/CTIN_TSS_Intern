import { ProjectImportHistoryRepository } from "@features/supportImport/repositories/ProjectImportHistoryRepository";

const jsonResponse = (value: unknown) => ({ ok: true, status: 200, json: async () => value, text: async () => JSON.stringify(value) });
const historyRow = {
  Id: 7, Title: "IMP-7", FileName: "input.xlsx", ImportedAt: "2026-09-05T00:00:00Z",
  ImportedByName: "Tester", ImportedByEmail: "tester@example.test", TotalRows: 2, NewRows: 1,
  SkippedRows: 1, FailedRows: 0, ConflictRows: 0, Status: "Completed",
  AttachmentFiles: { results: [{ FileName: "du-lieu-nhap-v1.json" }] },
};

describe("ProjectImportHistoryRepository", () => {
  it("reads a bounded page with explicit fields and snapshot attachment metadata", async () => {
    const nextLink = "https://example.test/sites/tss/_api/web/lists/getbytitle('TSS_ImportBatches')/items?$skiptoken=Paged%3dTRUE";
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [historyRow], "@odata.nextLink": nextLink }));
    const repository = new ProjectImportHistoryRepository({ get } as any, "https://example.test/sites/tss");

    const page = await repository.list();

    expect(page.items[0]).toMatchObject({ id: 7, status: "Completed", hasSnapshot: true });
    expect(page.nextLink).toContain("$select=Id,Title,FileName");
    expect(page.nextLink).toContain("$expand=AttachmentFiles");
    expect(page.nextLink).toContain("$orderby=ImportedAt desc");
    expect(page.nextLink).toContain("$top=50");
    expect(page.nextLink).toContain("$skiptoken=Paged%3DTRUE");
    expect(get.mock.calls[0][0]).toContain("$top=50");
    expect(get.mock.calls[0][0]).toContain("$expand=AttachmentFiles");
    expect(get.mock.calls[0][0]).toContain("AttachmentFiles/FileName");
  });

  it.each([
    "https://evil.test/sites/tss/_api/web/lists/getbytitle('TSS_ImportBatches')/items?$skiptoken=x",
    "https://example.test/sites/other/_api/web/lists/getbytitle('TSS_ImportBatches')/items?$skiptoken=x",
    "https://example.test/sites/tss/_api/web/lists/getbytitle('Other')/items?$skiptoken=x",
    "https://example.test/sites/tss/_api/web/lists/getbytitle('TSS_ImportBatches')/items?$top=5000",
    "https://example.test/sites/tss/_api/web/lists/getbytitle('TSS_ImportBatches')/items?$skiptoken=x&$filter=Status%20ne%20'Failed'",
    "https://example.test/sites/tss/_api/web/lists/getbytitle('TSS_ImportBatches')/items?$skiptoken=x&$select=Id",
    "https://example.test/sites/tss/_api/web/lists/getbytitle('TSS_ImportBatches')/items?$skiptoken=x&$expand=Author",
    "https://example.test/sites/tss/_api/web/lists/getbytitle('TSS_ImportBatches')/items?$skiptoken=x&$orderby=Id%20desc",
    "https://example.test/sites/tss/_api/web/lists/getbytitle('TSS_ImportBatches')/items?$skiptoken=x&$skiptoken=y",
  ])("rejects unsafe continuation URLs without sending a request", async nextLink => {
    const get = jest.fn();
    const repository = new ProjectImportHistoryRepository({ get } as any, "https://example.test/sites/tss");
    await expect(repository.list(nextLink)).rejects.toThrow("Liên kết trang");
    expect(get).not.toHaveBeenCalled();
  });

  it("accepts matching server query options but rebuilds the request from fixed options and its paging token", async () => {
    const canonical = "https://example.test/sites/tss/_api/web/lists/getbytitle('TSS_ImportBatches')/items?$select=Id,Title,FileName,ImportedAt,ImportedByName,ImportedByEmail,TotalRows,NewRows,SkippedRows,FailedRows,ConflictRows,Status,AttachmentFiles/FileName&$expand=AttachmentFiles&$orderby=ImportedAt%20desc&$top=50&$skiptoken=Paged%3DTRUE%26p_ID%3D7";
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [] }));
    const repository = new ProjectImportHistoryRepository({ get } as any, "https://example.test/sites/tss");

    await repository.list(canonical);

    expect(get.mock.calls[0][0]).toContain("$select=Id,Title,FileName");
    expect(get.mock.calls[0][0]).toContain("$skiptoken=Paged%3DTRUE%26p_ID%3D7");
  });

  it.each([
    ["TotalRows", undefined], ["NewRows", -1], ["SkippedRows", 1.5], ["FailedRows", "bad"], ["ConflictRows", "0"],
  ])("rejects missing or malformed required counter %s", async (field, value) => {
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [{ ...historyRow, [field]: value }] }));
    const repository = new ProjectImportHistoryRepository({ get } as any, "https://example.test/sites/tss");
    await expect(repository.list()).rejects.toThrow(String(field));
  });

  it("rejects invalid ImportedAt metadata", async () => {
    const get = jest.fn().mockResolvedValue(jsonResponse({ value: [{ ...historyRow, ImportedAt: "2026-02-30T00:00:00Z" }] }));
    const repository = new ProjectImportHistoryRepository({ get } as any, "https://example.test/sites/tss");
    await expect(repository.list()).rejects.toThrow("ImportedAt");
  });

  it("returns null only when the versioned snapshot attachment is missing", async () => {
    const get = jest.fn().mockResolvedValue({ ok: false, status: 404, text: async () => "Not found" });
    const repository = new ProjectImportHistoryRepository({ get } as any, "https://example.test/sites/tss");
    await expect(repository.read(4)).resolves.toBeNull();
  });

  it("propagates access failures and rejects invalid ids before a request", async () => {
    const get = jest.fn().mockResolvedValue({ ok: false, status: 403, text: async () => "Forbidden" });
    const repository = new ProjectImportHistoryRepository({ get } as any, "https://example.test/sites/tss");
    await expect(repository.read(4)).rejects.toThrow("403");
    await expect(repository.read(0)).rejects.toThrow("không hợp lệ");
    expect(get).toHaveBeenCalledTimes(1);
  });

  it("throws when the snapshot attachment contains corrupt JSON", async () => {
    const get = jest.fn().mockResolvedValue({ ok: true, status: 200, text: async () => "{" });
    const repository = new ProjectImportHistoryRepository({ get } as any, "https://example.test/sites/tss");
    await expect(repository.read(4)).rejects.toThrow("JSON hợp lệ");
  });
});

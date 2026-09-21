import { ProjectPoImportRepository } from "@features/supportImport/repositories/ProjectPoImportRepository";

const response = (value: unknown, ok = true) => ({ ok, json: async () => value });
const failedResponse = (status: number, detail: string, retryAfter: string | null = "0") => ({
  ok: false,
  status,
  headers: { get: (name: string) => name === "Retry-After" ? retryAfter : null },
  json: async () => ({}),
  text: async () => detail,
});

describe("ProjectPoImportRepository", () => {
  it("creates a project-scoped PO with normalized key and service dates", async () => {
    const get = jest.fn().mockResolvedValue(response({ value: [] }));
    const post = jest.fn().mockResolvedValue(response({ Id: 7 }));
    const repository = new ProjectPoImportRepository({ get, post } as any, "https://example.test");

    const result = await repository.findOrCreate({ projectId: 10, poCode: "PO1", serviceStartDate: "2025-10-17", serviceEndDate: "2027-10-16" });

    expect(get.mock.calls[0][0]).toContain("$filter=ProjectPOKey eq '10%7Cpo1'");
    expect(JSON.parse(post.mock.calls[0][2].body)).toEqual(expect.objectContaining({
      ProjectIdId: 10, POCode: "PO1", ProjectPOKey: "10|po1",
      ServiceStartDate: "2025-10-17", ServiceEndDate: "2027-10-16", Status: "Active",
    }));
    expect(result).toEqual(expect.objectContaining({ id: 7, created: true }));
  });

  it("treats the same PO code under another project as a different key", async () => {
    const get = jest.fn().mockResolvedValue(response({ value: [] }));
    const post = jest.fn().mockResolvedValueOnce(response({ Id: 7 })).mockResolvedValueOnce(response({ Id: 8 }));
    const repository = new ProjectPoImportRepository({ get, post } as any, "https://example.test");
    await repository.findOrCreate({ projectId: 10, poCode: "PO1", serviceStartDate: "", serviceEndDate: "" });
    await repository.findOrCreate({ projectId: 20, poCode: "PO1", serviceStartDate: "", serviceEndDate: "" });
    expect(get.mock.calls[0][0]).toContain("10%7Cpo1");
    expect(get.mock.calls[1][0]).toContain("20%7Cpo1");
  });

  it("re-reads an item created concurrently after a unique-key failure", async () => {
    const get = jest.fn()
      .mockResolvedValueOnce(response({ value: [] }))
      .mockResolvedValueOnce(response({ value: [{ Id: 7, ServiceStartDate: "2025-10-17", ServiceEndDate: "2027-10-16", Status: "Active" }] }));
    const post = jest.fn().mockResolvedValue(response({}, false));
    const repository = new ProjectPoImportRepository({ get, post } as any, "https://example.test");
    await expect(repository.findOrCreate({ projectId: 10, poCode: "PO1", serviceStartDate: "2025-10-17", serviceEndDate: "2027-10-16" }))
      .resolves.toEqual(expect.objectContaining({ id: 7, created: false }));
    expect(get).toHaveBeenCalledTimes(2);
  });

  it("retries transient SharePoint responses and honors the retry limit", async () => {
    const get = jest.fn()
      .mockResolvedValueOnce(failedResponse(429, "Too many requests"))
      .mockResolvedValueOnce(failedResponse(503, "Server too busy", null))
      .mockResolvedValueOnce(failedResponse(504, "Gateway timeout"))
      .mockResolvedValueOnce(response({ value: [{ Id: 7, Status: "Active" }] }));
    const wait = jest.fn().mockResolvedValue(undefined);
    const repository = new ProjectPoImportRepository(
      { get, post: jest.fn() } as any,
      "https://example.test",
      "TSS_ProjectPOs",
      wait,
    );

    await expect(repository.findOrCreate({ projectId: 10, poCode: "PO1", serviceStartDate: "", serviceEndDate: "" }))
      .resolves.toEqual(expect.objectContaining({ id: 7, created: false }));
    expect(get).toHaveBeenCalledTimes(4);
    expect(wait).toHaveBeenNthCalledWith(1, 0);
    expect(wait).toHaveBeenNthCalledWith(2, 2000);
    expect(wait).toHaveBeenNthCalledWith(3, 0);
  });

  it("retries a temporary network failure when reading a PO", async () => {
    const get = jest.fn()
      .mockRejectedValueOnce(new Error("Failed to fetch"))
      .mockResolvedValueOnce(response({ value: [{ Id: 7, Status: "Active" }] }));
    const wait = jest.fn().mockResolvedValue(undefined);
    const repository = new ProjectPoImportRepository(
      { get, post: jest.fn() } as any,
      "https://example.test",
      "TSS_ProjectPOs",
      wait,
    );

    await expect(repository.findOrCreate({ projectId: 10, poCode: "PO1", serviceStartDate: "", serviceEndDate: "" }))
      .resolves.toEqual(expect.objectContaining({ id: 7 }));
    expect(get).toHaveBeenCalledTimes(2);
    expect(wait).toHaveBeenCalledWith(1000);
  });

  it("does not retry a non-transient response and includes SharePoint details", async () => {
    const get = jest.fn().mockResolvedValue(failedResponse(400, "ProjectPOKey is invalid"));
    const wait = jest.fn().mockResolvedValue(undefined);
    const repository = new ProjectPoImportRepository(
      { get, post: jest.fn() } as any,
      "https://example.test",
      "TSS_ProjectPOs",
      wait,
    );

    await expect(repository.findOrCreate({ projectId: 10, poCode: "PO1", serviceStartDate: "", serviceEndDate: "" }))
      .rejects.toThrow("Không thể đọc danh sách PO dự án (HTTP 400): ProjectPOKey is invalid");
    expect(get).toHaveBeenCalledTimes(1);
    expect(wait).not.toHaveBeenCalled();
  });

  it("includes the final response after transient retries are exhausted", async () => {
    const get = jest.fn().mockResolvedValue(failedResponse(503, "Server too busy"));
    const wait = jest.fn().mockResolvedValue(undefined);
    const repository = new ProjectPoImportRepository(
      { get, post: jest.fn() } as any,
      "https://example.test",
      "TSS_ProjectPOs",
      wait,
    );

    await expect(repository.findOrCreate({ projectId: 10, poCode: "PO1", serviceStartDate: "", serviceEndDate: "" }))
      .rejects.toThrow("Không thể đọc danh sách PO dự án (HTTP 503): Server too busy");
    expect(get).toHaveBeenCalledTimes(4);
    expect(wait).toHaveBeenCalledTimes(3);
  });
});

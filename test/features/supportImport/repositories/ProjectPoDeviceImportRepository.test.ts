import { ProjectPoDeviceImportRepository } from "@features/supportImport/repositories/ProjectPoDeviceImportRepository";

const response = (value: unknown, ok = true) => ({ ok, json: async () => value });

describe("ProjectPoDeviceImportRepository", () => {
  it("recovers only a confirmed unique-key collision and verifies the winning identity", async () => {
    const get = jest.fn().mockResolvedValueOnce(response({ value: [] })).mockResolvedValueOnce(response({ value: [{ Id: 1, ProjectId: { Id: 10 }, DeviceId: { Id: 99 }, ProjectPOId: null }] }));
    const post = jest.fn().mockResolvedValue({ ok: false, status: 400, text: async () => '{"error":{"code":"-2130575169"}}' });
    const repository = new ProjectPoDeviceImportRepository({ get, post } as any, "https://example.test");
    await expect(repository.ensureAssignment({ projectId: 10, deviceId: 99 })).resolves.toEqual({ created: false, updated: false });
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("does not retry an unrelated SharePoint validation error", async () => {
    const get = jest.fn().mockResolvedValue(response({ value: [] }));
    const post = jest.fn().mockResolvedValue({ ok: false, status: 400, text: async () => "Invalid lookup" });
    const repository = new ProjectPoDeviceImportRepository({ get, post } as any, "https://example.test");
    await expect(repository.ensureAssignment({ projectId: 10, deviceId: 99 })).rejects.toThrow("Không thể ghi");
    expect(get).toHaveBeenCalledTimes(1);
  });
  it("updates only nonblank PO period dates using the observed version", async () => {
    const get = jest.fn().mockResolvedValue(response({ value: [{ Id: 1, ProjectId: { Id: 10 }, DeviceId: { Id: 99 }, ProjectPOId: { Id: 7 }, SupportStartAt: "2022-01-01", SupportEndAt: "2024-01-01", "@odata.etag": '"3"' }] }));
    const post = jest.fn().mockResolvedValue(response({}));
    const repository = new ProjectPoDeviceImportRepository({ get, post } as any, "https://example.test");
    await expect(repository.ensureAssignment({ projectId: 10, projectPoId: 7, deviceId: 99, supportStartAt: "2023-01-01", supportEndAt: "" })).resolves.toEqual({ created: false, updated: true });
    expect(JSON.parse(post.mock.calls[0][2].body)).toEqual({ SupportStartAt: "2023-01-01" });
    expect(post.mock.calls[0][2].headers["IF-MATCH"]).toBe('"3"');
  });

  it("rejects an invalid merged period without writing", async () => {
    const get = jest.fn().mockResolvedValue(response({ value: [{ Id: 1, ProjectId: { Id: 10 }, DeviceId: { Id: 99 }, ProjectPOId: { Id: 7 }, SupportEndAt: "2024-01-01", "@odata.etag": '"3"' }] }));
    const post = jest.fn();
    const repository = new ProjectPoDeviceImportRepository({ get, post } as any, "https://example.test");
    await expect(repository.ensureAssignment({ projectId: 10, projectPoId: 7, deviceId: 99, supportStartAt: "2025-01-01" })).rejects.toThrow("không hợp lệ");
    expect(post).not.toHaveBeenCalled();
  });

  it("creates a historical period without a PO and does not duplicate concurrent retries", async () => {
    let saved: Record<string, unknown> | undefined;
    const get = jest.fn().mockImplementation(async () => response({ value: saved ? [{ Id: 1, ProjectId: { Id: 10 }, DeviceId: { Id: 99 }, ProjectPOId: null, ...saved }] : [] }));
    const post = jest.fn().mockImplementation(async (_url, _config, options) => { saved = JSON.parse(options.body); return response({ Id: 1 }); });
    const repository = new ProjectPoDeviceImportRepository({ get, post } as any, "https://example.test");
    const input = { projectId: 10, deviceId: 99, supportStartAt: "2022-05-15", supportEndAt: "2024-05-14" };
    await Promise.all([repository.ensureAssignment(input), repository.ensureAssignment(input)]);
    expect(post).toHaveBeenCalledTimes(1);
    expect(saved).toMatchObject({ ProjectIdId: 10, ProjectPOIdId: null, ProjectPODeviceKey: "legacy|10|99|2022-05-15|2024-05-14", SupportStartAt: "2022-05-15", SupportEndAt: "2024-05-14" });
  });

  it("creates an idempotent PO-device assignment", async () => {
    const get = jest.fn().mockResolvedValueOnce(response({ value: [] })).mockResolvedValueOnce(response({ Id: 7, ProjectId: { Id: 10 } }));
    const post = jest.fn().mockResolvedValue(response({ Id: 1 }));
    const repository = new ProjectPoDeviceImportRepository({ get, post } as any, "https://example.test");
    await expect(repository.ensureAssignment({ projectId: 10, projectPoId: 7, deviceId: 99 })).resolves.toEqual({ created: true });
    expect(JSON.parse(post.mock.calls[0][2].body)).toEqual({ ProjectIdId: 10, ProjectPOIdId: 7, DeviceIdId: 99, ProjectPODeviceKey: "7|99", IsActive: true, SupportStartAt: null, SupportEndAt: null });
  });

  it("skips an existing active assignment", async () => {
    const get = jest.fn().mockResolvedValue(response({ value: [{ Id: 1, ProjectId: { Id: 10 }, DeviceId: { Id: 99 }, ProjectPOId: { Id: 7 }, IsActive: true }] }));
    const post = jest.fn();
    const repository = new ProjectPoDeviceImportRepository({ get, post } as any, "https://example.test");
    await expect(repository.ensureAssignment({ projectId: 10, projectPoId: 7, deviceId: 99 })).resolves.toEqual({ created: false, updated: false });
    expect(post).not.toHaveBeenCalled();
  });

  it("reactivates an inactive matching assignment", async () => {
    const get = jest.fn().mockResolvedValue(response({ value: [{ Id: 1, ProjectId: { Id: 10 }, DeviceId: { Id: 99 }, ProjectPOId: { Id: 7 }, IsActive: false, "@odata.etag": '"1"' }] }));
    const post = jest.fn().mockResolvedValue(response({}));
    const repository = new ProjectPoDeviceImportRepository({ get, post } as any, "https://example.test");
    await repository.ensureAssignment({ projectId: 10, projectPoId: 7, deviceId: 99 });
    expect(post.mock.calls[0][0]).toContain("(1)");
    expect(JSON.parse(post.mock.calls[0][2].body)).toEqual({ IsActive: true });
  });

  it("reads expanded assignments and follows pagination", async () => {
    const get = jest.fn()
      .mockResolvedValueOnce(response({ value: [{ Id: 1, ProjectPOId: { Id: 7, ProjectId: { Id: 10 }, POCode: "PO1" }, DeviceId: { Id: 99 }, IsActive: true }], "@odata.nextLink": "next" }))
      .mockResolvedValueOnce(response({ value: [{ Id: 2, ProjectPOId: { Id: 8, ProjectId: { Id: 10 }, POCode: "PO2" }, DeviceId: { Id: 100 }, IsActive: false }] }));
    const repository = new ProjectPoDeviceImportRepository({ get, post: jest.fn() } as any, "https://example.test");
    const assignments = await repository.getAssignments(10);
    expect(get.mock.calls[0][0]).toContain("$expand=ProjectId,ProjectPOId,DeviceId");
    expect(get.mock.calls[0][0]).not.toContain("ProjectPOId/ProjectId");
    expect(get.mock.calls[1][0]).toBe("next");
    expect(assignments).toHaveLength(2);
  });
});

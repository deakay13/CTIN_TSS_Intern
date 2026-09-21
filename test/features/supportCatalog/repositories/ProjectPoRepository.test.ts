import { ProjectPoRepository } from "@features/supportCatalog/repositories/ProjectPoRepository";

const response = (value: unknown) => ({ ok: true, json: async () => value });

describe("ProjectPoRepository", () => {
  it("reads project POs and explicit device links with expanded child fields", async () => {
    const get = jest.fn()
      .mockResolvedValueOnce(response({ value: [{ Id: 7, ProjectId: { Id: 10 }, POCode: "PO1", Status: "Active" }] }))
      .mockResolvedValueOnce(response({ value: [{ Id: 1, ProjectPOId: { Id: 7, ProjectId: { Id: 10 } }, DeviceId: { Id: 99 }, IsActive: true }] }));
    const repository = new ProjectPoRepository({ get, post: jest.fn() } as any, "https://example.test");
    const result = await repository.listForProject(10);
    expect(get.mock.calls[0][0]).toContain("ProjectId/Id");
    expect(get.mock.calls[0][0]).toContain("$expand=ProjectId");
    expect(get.mock.calls[1][0]).toContain("$expand=ProjectId,ProjectPOId,DeviceId");
    expect(get.mock.calls[1][0]).not.toContain("ProjectPOId/ProjectId");
    expect(result[0]).toEqual(expect.objectContaining({ id: 7, projectId: 10, deviceCount: 1 }));
  });

  it("writes a project-scoped key and explicit assignment", async () => {
    const post = jest.fn().mockResolvedValue(response({ Id: 7 }));
    const repository = new ProjectPoRepository({ get: jest.fn().mockResolvedValue(response({ Id: 7, ProjectId: { Id: 10 } })), post } as any, "https://example.test");
    await repository.save(10, { poCode: "PO1", serviceStartAt: "2025-01-01", serviceEndAt: "2025-12-31", status: "Active" });
    await repository.ensureAssignment(7, 99);
    expect(JSON.parse(post.mock.calls[0][2].body)).toEqual(expect.objectContaining({ ProjectIdId: 10, ProjectPOKey: "10|po1" }));
    expect(JSON.parse(post.mock.calls[1][2].body)).toEqual({ ProjectIdId: 10, ProjectPOIdId: 7, DeviceIdId: 99, ProjectPODeviceKey: "7|99", IsActive: true });
  });
});

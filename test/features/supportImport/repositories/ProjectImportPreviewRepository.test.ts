import { ProjectImportPreviewRepository } from "../../../../src/features/supportImport/repositories/ProjectImportPreviewRepository";

describe("ProjectImportPreviewRepository", () => {
  it("reads bounded pages with expanded lookup fields and maps domain values", async () => {
    const get = jest.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          value: [{
            ProjectCode: "DA-1", ProjectName: "Dự án 1",
            CustomerId: { Id: 2, CustomerCode: "KH-1" },
            POId: [{ Id: 3, POCode: "PO-1" }, { Id: 4, POCode: "PO-2" }],
            ServiceStartDate: "2026-01-01T00:00:00Z", ServiceEndDate: "2026-12-31T00:00:00Z",
            CustomerWarning: "30", DeviceId: [{ Id: 10 }, { Id: 11 }],
          }],
          "@odata.nextLink": "https://tenant.example/next",
        }),
      })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ value: [] }) });
    const repository = new ProjectImportPreviewRepository({ get } as any, "https://tenant.example/site/");

    await expect(repository.getProjects()).resolves.toEqual([expect.objectContaining({
      projectCode: "DA-1", customer: "KH-1", po: "PO-1; PO-2", deviceIds: [10, 11],
    })]);
    expect(get).toHaveBeenCalledTimes(2);
    const firstUrl = get.mock.calls[0][0] as string;
    expect(firstUrl).toContain("$top=500");
    expect(firstUrl).toContain("CustomerId/Id");
    expect(firstUrl).toContain("CustomerId/CustomerCode");
    expect(firstUrl).toContain("POId/Id");
    expect(firstUrl).toContain("POId/POCode");
    expect(firstUrl).toContain("DeviceId/Id");
    expect(firstUrl).toContain("$expand=CustomerId,POId,DeviceId");
  });

  it("raises a visible error for a failed read", async () => {
    const get = jest.fn().mockResolvedValue({ ok: false, status: 403, text: async () => "Forbidden" });
    const repository = new ProjectImportPreviewRepository({ get } as any, "https://tenant.example/site");
    await expect(repository.getProjects()).rejects.toThrow("403");
  });

  it("maps legacy verbose pages and follows d.__next", async () => {
    const get = jest.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ d: { results: [{
        ProjectCode: "DA-LEGACY", CustomerId: { CustomerCode: "KH-L" },
        POId: { POCode: "PO-L" }, DeviceId: { results: [{ Id: 21 }] },
      }], __next: "https://tenant.example/legacy-next" } }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ d: { results: [] } }) });
    const repository = new ProjectImportPreviewRepository({ get } as any, "https://tenant.example/site");

    await expect(repository.getProjects()).resolves.toEqual([expect.objectContaining({
      projectCode: "DA-LEGACY", customer: "KH-L", po: "PO-L", deviceIds: [21],
    })]);
    expect(get.mock.calls[1][0]).toBe("https://tenant.example/legacy-next");
  });

  it("reads PO-device assignments without a nested SharePoint lookup expansion", async () => {
    const get = jest.fn().mockImplementation(async (url: string) => {
      if (url.includes("TSS_ProjectPOs")) {
        return { ok: true, json: async () => ({ value: [{
          Id: 7, ProjectId: { Id: 3 }, POCode: "PO-1", Status: "Active",
        }] }) };
      }
      return { ok: true, json: async () => ({ value: [{
        Id: 12, ProjectId: { Id: 3 }, ProjectPOId: { Id: 7 }, DeviceId: { Id: 99 }, IsActive: true,
      }] }) };
    });
    const repository = new ProjectImportPreviewRepository({ get } as any, "https://tenant.example/site");

    await expect(repository.getProjectPoAssignments()).resolves.toEqual([{
      id: 12, projectId: 3, projectPoId: 7, poCode: "PO-1", deviceId: 99, isActive: true,
      supportStartAt: "", supportEndAt: "", key: "",
    }]);

    const assignmentUrl = get.mock.calls.map(call => call[0] as string).find(url => url.includes("TSS_ProjectPODevices")) || "";
    expect(assignmentUrl).toContain("ProjectPOId/Id");
    expect(assignmentUrl).toContain("$expand=ProjectId,ProjectPOId,DeviceId");
    expect(assignmentUrl).not.toContain("ProjectPOId/ProjectId");
  });
});

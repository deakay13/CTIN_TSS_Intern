import { ProjectDataImportService } from "@features/supportImport/services/ProjectDataImportService";

describe("ProjectDataImportService", () => {
  it("does not send Title when creating a Project", async () => {
    const get = jest.fn().mockResolvedValue({ json: async () => ({ value: [] as unknown[] }) });
    const post = jest.fn().mockResolvedValue({ json: async () => ({ Id: 1 }) });
    const service = new ProjectDataImportService({ get, post } as any, "https://example.test");

    await service.importData([{
      id: "1",
      projectCode: "PRJ-001",
      projectName: "Project One",
      po: "",
      deviceName: "",
      partNumber: "",
      serialNumber: "",
      customer: "",
      startDate: "",
      endDate: "",
      supplier: "",
      startDateSup: "",
      endDateSup: "",
      customerWarning: "",
      vendorWarning: "",
      snWarranty: "",
    }], jest.fn());

    const payload = JSON.parse(post.mock.calls[0][2].body as string);
    expect(payload).toMatchObject({ ProjectCode: "PRJ-001", ProjectName: "Project One" });
    expect(payload).not.toHaveProperty("Title");
  });
});

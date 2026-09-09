import { ProjectImportPreviewService } from "../../../../src/features/supportImport/services/ProjectImportPreviewService";

describe("ProjectImportPreviewService", () => {
  it("uses the audit devices and project repository snapshot", async () => {
    const getProjects = jest.fn().mockResolvedValue([]);
    const service = new ProjectImportPreviewService({ getProjects });
    const records = [{
      sourceRow: 2, projectCode: "DA-1", projectName: "Dự án", po: "", deviceName: "Router",
      partNumber: "PN", serialNumber: "SN", customer: "KH", startDate: "", endDate: "",
      supplier: "V", startDateSup: "", endDateSup: "", customerWarning: "", vendorWarning: "",
      snWarranty: "", updatedDate: "",
    }];
    const rows = await service.preview(records, { devices: [] } as any);
    expect(getProjects).toHaveBeenCalledTimes(1);
    expect(rows[0].status).toBe("new");
  });
});

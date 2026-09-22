import {
  groupProjectPoRows,
  projectPoDeviceKey,
  projectPoKey,
  validateProjectPoGroup,
} from "@features/supportImport/services/ProjectPoImportPolicy";
import type { IParsedProjectRecord } from "@features/supportImport/services/ProjectDataParser";

const record = (overrides: Partial<IParsedProjectRecord> = {}): IParsedProjectRecord => ({
  sourceRow: 2,
  projectCode: "PRJ-01",
  projectName: "Dự án 1",
  po: "PO1",
  deviceName: "Router",
  partNumber: "PN-1",
  serialNumber: "SN-1",
  customer: "KH-1",
  startDate: "2025-10-17",
  endDate: "2027-10-16",
  supplier: "Cisco",
  startDateSup: "",
  endDateSup: "",
  customerWarning: "",
  vendorWarning: "",
  snWarranty: "",
  updatedDate: "",
  ...overrides,
});

describe("ProjectPoImportPolicy", () => {
  it("builds project-scoped normalized keys", () => {
    expect(projectPoKey(10, " PO1 ")).toBe("10|po1");
    expect(projectPoKey(20, "PO1")).toBe("20|po1");
    expect(projectPoDeviceKey(7, 99)).toBe("7|99");
  });

  it("groups nonblank PO rows by project and normalized PO code", () => {
    const groups = groupProjectPoRows([
      record(),
      record({ sourceRow: 3, serialNumber: "SN-2", po: " po1 " }),
      record({ sourceRow: 4, serialNumber: "SN-3", po: "" }),
      record({ sourceRow: 5, projectCode: "PRJ-02", serialNumber: "SN-4" }),
    ]);

    expect(groups).toHaveLength(2);
    expect(groups[0]).toMatchObject({ projectCode: "PRJ-01", poCode: "PO1", sourceRows: [2, 3] });
    expect(groups[1]).toMatchObject({ projectCode: "PRJ-02", poCode: "PO1", sourceRows: [5] });
  });

  it("treats equivalent date-only and DateTime values as the same PO dates", () => {
    const [group] = groupProjectPoRows([
      record(),
      record({ sourceRow: 3, serialNumber: "SN-2", startDate: "2025-10-17T05:00:00Z", endDate: "2027-10-16T05:00:00Z" }),
    ]);

    expect(validateProjectPoGroup(group)).toEqual([]);
  });

  it("reports every source row when one Project-PO has conflicting dates", () => {
    const [group] = groupProjectPoRows([
      record(),
      record({ sourceRow: 3, serialNumber: "SN-2", startDate: "2026-04-01", endDate: "2028-03-31" }),
    ]);

    expect(validateProjectPoGroup(group)).toEqual([
      expect.objectContaining({ code: "ProjectPoDateConflict", sourceRows: [2, 3] }),
    ]);
  });
});

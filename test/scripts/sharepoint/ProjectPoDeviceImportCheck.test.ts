const { buildProjectPoDeviceImportCheck, checkSupportPeriodAssignments } = require("../../../scripts/sharepoint/check-project-po-device-import");

describe("Project PO device import check", () => {
  it("counts devices separately from periods and checks historical keys", () => {
    const result = checkSupportPeriodAssignments([
      { id: 1, projectId: 10, deviceId: 99, supportStartAt: "2022-01-01", key: "legacy|10|99|2022-01-01|none" },
      { id: 2, projectId: 10, deviceId: 99, projectPoId: 7, key: "7|99" },
    ]);
    expect(result).toEqual({ periodCount: 2, uniqueDeviceCount: 1, issues: [] });
    expect(checkSupportPeriodAssignments([{ id: 3, deviceId: 99, key: "wrong" }]).issues).toEqual(expect.arrayContaining([expect.objectContaining({ code: "InvalidIdentity" }), expect.objectContaining({ code: "InvalidPeriodKey" })]));
  });
  const snapshot = {
    projects: [{ id: 10, projectCode: "PRJ-1" }],
    devices: [{ id: 99, serialNumber: "SN-1" }, { id: 100, serialNumber: "SN-2" }],
    projectPos: [{ id: 7, projectId: 10, poCode: "PO1", projectPoKey: "10|po1" }],
    assignments: [{ projectPoId: 7, deviceId: 99, projectPoDeviceKey: "7|99" }],
  };

  it("derives expected POs, assignments and blank-PO devices without writing", () => {
    const result = buildProjectPoDeviceImportCheck(snapshot, [
      { sourceRow: 2, projectCode: "PRJ-1", po: "PO1", serialNumber: "SN-1", startDate: "2025-01-01", endDate: "2025-12-31" },
      { sourceRow: 3, projectCode: "PRJ-1", po: "", serialNumber: "SN-2", startDate: "", endDate: "" },
    ]);
    expect(result.expectedProjectPos).toEqual([expect.objectContaining({ projectPoKey: "10|po1", exists: true })]);
    expect(result.expectedAssignments).toEqual([expect.objectContaining({ deviceId: 99, exists: true })]);
    expect(result.unassignedDevices).toEqual([expect.objectContaining({ deviceId: 100 })]);
    expect(result.conflicts).toEqual([]);
  });

  it("holds a Project-PO whose dates disagree", () => {
    const result = buildProjectPoDeviceImportCheck(snapshot, [
      { sourceRow: 2, projectCode: "PRJ-1", po: "PO2", serialNumber: "SN-1", startDate: "2025-01-01", endDate: "2025-12-31" },
      { sourceRow: 3, projectCode: "PRJ-1", po: "PO2", serialNumber: "SN-2", startDate: "2026-01-01", endDate: "2026-12-31" },
    ]);
    expect(result.conflicts).toEqual([expect.objectContaining({ code: "ProjectPoDateConflict", sourceRows: [2, 3] })]);
    expect(result.expectedProjectPos).toEqual([]);
  });
});

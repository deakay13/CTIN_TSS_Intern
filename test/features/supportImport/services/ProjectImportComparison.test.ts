import type { IParsedProjectRecord } from "../../../../src/features/supportImport/services/ProjectDataParser";
import { buildProjectImportPreview as buildPreview } from "../../../../src/features/supportImport/services/ProjectImportComparison";

// Existing-device cases model an already migrated PO and relation explicitly.
const buildProjectImportPreview: typeof buildPreview = (records, devices, projects, pos, assignments) => buildPreview(
  records, devices, projects.map(p => ({ ...p, id: p.id || 1 })),
  pos || [{ id: 99, projectId: 1, poCode: "PO-1", serviceStartDate: "2026-01-01", serviceEndDate: "2026-12-31", isActive: true }],
  assignments || devices.map(d => ({ id: d.id, projectId: 1, projectPoId: 99, poCode: "PO-1", deviceId: d.id, isActive: true, supportStartAt: d.supportStartAt, supportEndAt: d.supportEndAt })),
);

const record = (changes: Partial<IParsedProjectRecord> = {}): IParsedProjectRecord => ({
  sourceRow: 2, projectCode: "DA-1", projectName: "Dự án 1", po: "PO-1",
  deviceName: "Router", partNumber: "PN-1", serialNumber: "SN-1", customer: "KH-1",
  startDate: "2026-01-01", endDate: "2026-12-31", supplier: "V-1",
  startDateSup: "2026-01-01", endDateSup: "2026-12-31", customerWarning: "30",
  vendorWarning: "15", snWarranty: "36", updatedDate: "2026-09-05", ...changes,
});

const device = (changes: Record<string, unknown> = {}) => ({
  id: 10, deviceCode: "SN-1", serialNumber: "SN-1", deviceName: "Router",
  partNumber: "PN-1", vendorCode: "V-1", supportStartAt: "2026-01-01T00:00:00Z",
  supportEndAt: "2026-12-31T00:00:00Z", ...changes,
});

const project = (changes: Record<string, unknown> = {}) => ({
  projectCode: "DA-1", projectName: "Dự án 1", customer: "KH-1", po: "PO-1",
  startDate: "2026-01-01T00:00:00Z", endDate: "2026-12-31T00:00:00Z",
  customerWarning: "30", deviceIds: [10], ...changes,
});

describe("buildProjectImportPreview", () => {
  it("explains matched, empty, retained, missing and source-only values without changing row classification", () => {
    const row = buildProjectImportPreview([record({ endDateSup: "", startDateSup: "" })],
      [device({ deviceName: "Switch", supportStartAt: "" })], [project()])[0];
    const label = (field: string) => row.details.find(detail => detail.field === field)?.resultLabel;
    expect(row.status).toBe("unchanged");
    expect(label("partNumber")).toBe("Khớp dữ liệu");
    expect(label("startDateSup")).toBe("Cả hai đều trống");
    expect(label("endDateSup")).toBe("Excel trống — giữ dữ liệu SharePoint");
    expect(label("deviceName")).toBe("Khác dữ liệu — giữ giá trị SharePoint");
    expect(label("updatedDate")).toBe("Chỉ có dữ liệu Excel để tham khảo");
    const missing = buildProjectImportPreview([record()], [], [])[0];
    expect(missing.details.find(detail => detail.field === "projectName")?.resultLabel).toBe("Chưa tìm thấy dự án trên SharePoint");
    expect(missing.details.find(detail => detail.field === "po")?.resultLabel).toBe("Tạo PO trong Dự án");
    expect(missing.details.find(detail => detail.field === "deviceName")?.resultLabel).toBe("Chưa tìm thấy thiết bị trên SharePoint");
    expect(buildProjectImportPreview([record()], [device({ deviceName: "" })], [project()])[0].details.find(detail => detail.field === "deviceName")?.resultLabel).toBe("Bổ sung ô trống");
  });

  it("identifies duplicate Excel rows and duplicate SharePoint devices separately", () => {
    const rows = buildProjectImportPreview([record({ sourceRow: 7 }), record({ sourceRow: 24 })],
      [device(), device({ id: 11 })], [project(), project()]);
    expect(rows[0].messages).toEqual(expect.arrayContaining([
      expect.stringContaining("Serial SN-1 khớp 2 thiết bị trên SharePoint (ID: 10, 11)"),
      expect.stringContaining("Mã dự án DA-1 khớp 2 dự án trên SharePoint"),
    ]));
  });

  it("keeps a new serial new even when its source date is old", () => {
    expect(buildProjectImportPreview([record({ serialNumber: "NEW", updatedDate: "2020-01-01" })], [], [project()])[0].status).toBe("new");
  });

  it("identifies an existing device that needs a project link", () => {
    expect(buildProjectImportPreview([record()], [device()], [project({ deviceIds: [] })])[0].status).toBe("link");
  });

  it("fills an empty device field but ignores a populated secondary-device difference", () => {
    expect(buildProjectImportPreview([record()], [device({ deviceName: "" })], [project()])[0].status).toBe("fill");
    expect(buildProjectImportPreview([record()], [device({ deviceName: "Switch" })], [project()])[0].status).toBe("unchanged");
  });

  it("treats UNKNOWN as a replaceable supplier placeholder", () => {
    const replace = buildProjectImportPreview([record({ supplier: "Cisco" })], [device({ vendorCode: "UNKNOWN" })], [project()])[0];
    const preserve = buildProjectImportPreview([record({ supplier: "" })], [device({ vendorCode: "Cisco" })], [project()])[0];
    const fill = buildProjectImportPreview([record({ supplier: "" })], [device({ vendorCode: "" })], [project()])[0];

    expect(replace.status).toBe("fill");
    expect(replace.details.find(detail => detail.field === "supplier")?.resultLabel).toBe("Thay UNKNOWN bằng nhà cung cấp Excel");
    expect(preserve.status).toBe("unchanged");
    expect(preserve.details.find(detail => detail.field === "supplier")?.resultLabel).toBe("Excel trống — giữ dữ liệu SharePoint");
    expect(fill.status).toBe("fill");
    expect(fill.details.find(detail => detail.field === "supplier")?.resultLabel).toBe("Bổ sung UNKNOWN trên SharePoint");
  });

  it("does not flag case-only secondary-device differences", () => {
    expect(buildProjectImportPreview([record()], [device({ deviceName: "ROUTER" })], [project()])[0].status).toBe("unchanged");
  });

  it("surfaces blocking source-policy issues", () => {
    const row = buildProjectImportPreview([
      record({ deviceName: "Thiết bị A" }),
      record({ sourceRow: 3, deviceName: "Thiết bị B" }),
    ], [], [])[0];
    expect(row.status).toBe("invalid");
    expect(row.messages.join(" ")).toContain("Tên thiết bị có các giá trị khác nhau trong Excel");
  });

  it("compares the canonical device value prepared for repeated serials", () => {
    const rows = buildProjectImportPreview([
      record({ deviceName: "", projectCode: "DA-1" }),
      record({ sourceRow: 3, projectCode: "DA-1" }),
    ], [device({ deviceName: "Switch" })], [
      project(),
    ]);
    expect(rows[0].status).toBe("unchanged");
    expect(rows[0].details.find(detail => detail.field === "deviceName")?.incoming).toBe("Router");
  });

  it("treats date-only and DateTime project values as the same group value", () => {
    const rows = buildProjectImportPreview([
      record(),
      record({ sourceRow: 3, serialNumber: "SN-2", startDate: "2026-01-01T12:00:00Z" }),
    ], [device(), device({ id: 11, serialNumber: "SN-2", deviceCode: "SN-2" })], [project({ deviceIds: [10, 11] })]);
    expect(rows.every(row => row.messages.length === 0)).toBe(true);
  });

  it.each([
    ["startDate", "", "2026-01-01", "Ngày bắt đầu", "01/01/2026"],
    ["customerWarning", "", "30", "Cảnh báo khách hàng", "30"],
  ] as const)("flags a blank and populated %s within the same project", (field, blank, populated, label, displayValue) => {
    const rows = buildProjectImportPreview([
      record({ [field]: blank }),
      record({ sourceRow: 3, serialNumber: "SN-2", [field]: populated }),
    ], [device(), device({ id: 11, serialNumber: "SN-2", deviceCode: "SN-2" })], [project({ deviceIds: [10, 11] })]);
    expect(rows.every(row => row.status === "invalid")).toBe(true);
    if (field === "startDate" || field === "endDate") expect(rows[0].messages[0]).toContain("Xung đột ngày của PO");
    else expect(rows[0].messages).toContain(`${label} của dự án DA-1 không thống nhất trong Excel: Trống và ${displayValue}.`);
  });

  it.each([
    ["customer", "kh-1"],
    ["po", "po-1"],
    ["supplier", "v-1"],
  ] as const)("matches lookup code %s without case sensitivity", (field, incoming) => {
    expect(buildProjectImportPreview([record({ [field]: incoming })], [device()], [project()])[0].status).toBe("unchanged");
  });

  it("does not invalidate same-project lookup codes that differ only by case", () => {
    const rows = buildProjectImportPreview([
      record({ customer: "KH-1", po: "PO-1" }),
      record({ sourceRow: 3, serialNumber: "SN-2", customer: "kh-1", po: "po-1" }),
    ], [device(), device({ id: 11, serialNumber: "SN-2", deviceCode: "SN-2" })], [project({ deviceIds: [10, 11] })]);
    expect(rows.every(row => row.messages.length === 0)).toBe(true);
  });

  it("allows different PO values for rows belonging to the same project", () => {
    const rows = buildProjectImportPreview([
      record({ po: "PO-1" }),
      record({ sourceRow: 3, serialNumber: "SN-2", po: "PO-2" }),
    ], [device(), device({ id: 11, serialNumber: "SN-2", deviceCode: "SN-2" })], [project({ deviceIds: [10, 11] })]);

    expect(rows.every(row => row.messages.length === 0)).toBe(true);
    expect(rows.map(row => row.status)).toEqual(["unchanged", "link"]);
    expect(rows[1].details.find(detail => detail.field === "po")?.resultLabel).toBe("Tạo PO trong Dự án");
  });

  it("does not invent current values for source-only metadata", () => {
    const row = buildProjectImportPreview([record()], [device()], [project()])[0];
    expect(row.status).toBe("unchanged");
    expect(row.details.find(detail => detail.field === "updatedDate")).toEqual(expect.objectContaining({ incoming: "2026-09-05", changed: false }));
    expect(row.details.find(detail => detail.field === "updatedDate")?.previous).toBeUndefined();
    expect(row.details.find(detail => detail.field === "vendorWarning")?.previous).toBeUndefined();
    expect(row.details.find(detail => detail.field === "snWarranty")?.previous).toBeUndefined();
  });

  it("preserves explicit blank values in live field details", () => {
    const row = buildProjectImportPreview([record({ deviceName: "" })], [device({ deviceName: "" })], [project()])[0];
    const deviceName = row.details.find(detail => detail.field === "deviceName");
    expect(deviceName).toEqual(expect.objectContaining({ previous: "", incoming: "" }));
    expect(row.details.find(detail => detail.field === "updatedDate")).toEqual(expect.objectContaining({ incoming: "2026-09-05" }));
  });

  it("flags conflicting project values across the project group", () => {
    const rows = buildProjectImportPreview([
      record(), record({ sourceRow: 3, serialNumber: "SN-2", projectName: "Tên khác" }),
    ], [device(), device({ id: 11, serialNumber: "SN-2", deviceCode: "SN-2" })], [project({ deviceIds: [10, 11] })]);
    expect(rows.map(row => row.status)).toEqual(["invalid", "invalid"]);
    expect(rows[0].messages).toContain("Tên dự án của dự án DA-1 không thống nhất trong Excel: Dự án 1 và Tên khác.");
  });

  it("shows both conflicting end dates once in Vietnamese format for every affected project row", () => {
    const rows = buildProjectImportPreview([
      record({ projectCode: "HUMBCBB20070", endDate: "2023-06-15" }),
      record({ projectCode: "HUMBCBB20070", sourceRow: 3, serialNumber: "SN-2", endDate: "2023-06-30" }),
      record({ projectCode: "HUMBCBB20070", sourceRow: 4, serialNumber: "SN-3", endDate: "2023-06-15T12:00:00Z" }),
    ], [], []);
    expect(rows.every(row => row.status === "invalid")).toBe(true);
    rows.forEach(row => expect(row.messages).toEqual([
      "Xung đột ngày của PO: Dự án HUMBCBB20070, PO PO-1 có ngày bắt đầu hoặc ngày kết thúc không thống nhất tại các dòng 2, 3, 4.",
    ]));
  });

  it("flags an impossible provided date while allowing blank legacy dates", () => {
    expect(buildProjectImportPreview([record({ updatedDate: "31/02/2026" })], [], [])[0].status).toBe("invalid");
    expect(buildProjectImportPreview([record({ updatedDate: "", serialNumber: "NEW" })], [], [])[0].status).toBe("new");
  });

  it("shows populated support-date differences as Excel-authoritative updates", () => {
    const row = buildProjectImportPreview(
      [record({ startDateSup: "2022-05-15", endDateSup: "2024-05-14" })],
      [device({ supportStartAt: "2021-05-31", supportEndAt: "2024-05-30" })],
      [project()],
    )[0];

    expect(row.status).toBe("fill");
    expect(row.details.find(detail => detail.field === "startDateSup")?.resultLabel).toBe("Khác dữ liệu — cập nhật SharePoint theo Excel");
    expect(row.details.find(detail => detail.field === "endDateSup")?.resultLabel).toBe("Khác dữ liệu — cập nhật SharePoint theo Excel");
  });

  it("classifies normalized PO-device assignments", () => {
    const projectPos = [
      { id: 101, projectId: 10, poCode: "PO-1", serviceStartDate: "2026-01-01", serviceEndDate: "2026-12-31", isActive: true },
      { id: 102, projectId: 10, poCode: "PO-2", serviceStartDate: "2027-01-01", serviceEndDate: "2027-12-31", isActive: true },
    ];
    const assigned = buildProjectImportPreview([record()], [device()], [project({ id: 10 })], projectPos, [
      { id: 1, projectId: 10, projectPoId: 101, poCode: "PO-1", deviceId: 10, isActive: true },
    ])[0];
    expect(assigned.poAssignment).toBe("assigned");
    expect(assigned.details.find(detail => detail.field === "po")?.resultLabel).toBe("Khớp dữ liệu");

    const conflict = buildProjectImportPreview([record({ po: "PO-2" })], [device()], [project({ id: 10 })], projectPos, [
      { id: 1, projectId: 10, projectPoId: 101, poCode: "PO-1", deviceId: 10, isActive: true },
    ])[0];
    expect(conflict.poAssignment).toBe("unassigned");
    expect(conflict.status).toBe("link");
    expect(conflict.messages).toEqual([]);

    const blank = buildProjectImportPreview([record({ po: "" })], [device()], [project({ id: 10 })], projectPos, [])[0];
    expect(blank.poAssignment).toBe("unassigned");
    expect(blank.details.find(detail => detail.field === "po")?.resultLabel).toBe("Thêm khoảng hỗ trợ lịch sử không có PO");
  });
});

import { buildRmaStatusBarModel } from "@features/rma/domain/RmaStatusBarModel";

describe("RMA status bar model", () => {
  test("projects the Pending branch", () => {
    const model = buildRmaStatusBarModel({
      status: "VendorProcessing",
      outcomeType: "Pending",
      rmaCreatedAt: "2026-08-20",
      submittedToVendorAt: "2026-08-21",
      vendorProcessingAt: "2026-08-22",
    });

    expect(model.steps.map((step) => step.label)).toEqual([
      "Đang tạo", "Đã gửi hãng", "Hãng đang xử lý", "Chờ xác định sửa/đổi",
    ]);
    expect(model.steps.map((step) => step.state)).toEqual(["completed", "completed", "current", "pending"]);
  });

  test("projects Repair milestones and closes after installation verification", () => {
    const model = buildRmaStatusBarModel({
      status: "Closed",
      outcomeType: "Repair",
      rmaCreatedAt: "2026-08-20",
      submittedToVendorAt: "2026-08-21",
      vendorProcessingAt: "2026-08-22",
      goodDeviceReceivedAt: "2026-08-23",
      customerInstalledAt: "2026-08-24",
      closedAt: "2026-08-24T08:00:00.000Z",
    });

    expect(model.steps.map((step) => step.label)).toEqual([
      "Đang tạo", "Đã gửi hãng", "Hãng đang xử lý", "Đã nhận thiết bị sửa",
      "Đã lắp đặt/kiểm tra", "Hoàn tất",
    ]);
    expect(model.steps.every((step) => step.state === "completed")).toBe(true);
  });

  test("keeps Replacement open after install and closes after defective return", () => {
    const installed = buildRmaStatusBarModel({
      status: "InstalledAndVerified",
      outcomeType: "Replacement",
      rmaCreatedAt: "2026-08-20",
      submittedToVendorAt: "2026-08-21",
      vendorProcessingAt: "2026-08-22",
      goodDeviceReceivedAt: "2026-08-23",
      customerInstalledAt: "2026-08-24",
    });
    expect(installed.steps.map((step) => step.state)).toEqual([
      "completed", "completed", "completed", "completed", "current", "pending", "pending",
    ]);

    const closed = buildRmaStatusBarModel({
      ...installed.source,
      status: "Closed",
      defectiveDeviceReceivedAt: "2026-08-25",
      defectiveDeviceReturnedAt: "2026-08-26",
      closedAt: "2026-08-26T08:00:00.000Z",
    });
    expect(closed.steps.every((step) => step.state === "completed")).toBe(true);
  });

  test.each([
    ["VendorRejected", "Hãng từ chối", "Không đủ điều kiện bảo hành"],
    ["Cancelled", "CTIN hủy", "Khách hàng không tiếp tục"],
  ] as const)("renders %s as a terminal branch without completing future milestones", (status, label, reason) => {
    const model = buildRmaStatusBarModel({
      status,
      outcomeType: "Replacement",
      rmaCreatedAt: "2026-08-20",
      submittedToVendorAt: "2026-08-21",
      vendorRejectedReason: status === "VendorRejected" ? reason : undefined,
      cancelledReason: status === "Cancelled" ? reason : undefined,
    });

    expect(model.terminal).toEqual(expect.objectContaining({ label, reason, state: "terminal" }));
    expect(model.steps.some((step) => step.state === "pending")).toBe(true);
  });
});

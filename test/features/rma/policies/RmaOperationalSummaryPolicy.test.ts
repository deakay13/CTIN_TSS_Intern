import type { IRmaCaseListItem, RmaStatus } from "@features/rma/domain/RmaTypes";
import { buildRmaOperationalSummary, getRmaSubmittedDays } from "@features/rma/policies/RmaOperationalSummaryPolicy";

const rmaCase = (status: RmaStatus, submittedToVendorAt?: string): IRmaCaseListItem => ({
  id: 1,
  code: "RMA-001",
  ticketId: 1,
  customerId: 1,
  projectId: 1,
  oldDeviceId: 1,
  oldSerialSnapshot: "OLD-001",
  ownerId: 1,
  vendorId: 1,
  rmaCreatedAt: "2026-08-01",
  submittedToVendorAt,
  outcomeType: "Pending",
  status,
  openOperationKey: "rma-001",
  consistencyState: "Consistent",
  version: "1",
  modifiedAt: "2026-09-01T00:00:00.000Z",
});

describe("RmaOperationalSummaryPolicy", () => {
  test("groups the lifecycle cards and flags only non-terminal cases overdue from vendor submission", () => {
    const now = new Date("2026-09-01T10:00:00.000Z");
    const summary = buildRmaOperationalSummary([
      rmaCase("SubmittedToVendor", "2026-08-17"),
      rmaCase("VendorProcessing", "2026-08-20"),
      rmaCase("GoodDeviceReceived", "2026-08-10"),
      rmaCase("Closed", "2026-08-01"),
    ], now);

    expect(summary).toEqual({
      total: 4,
      vendorProcessing: 2,
      awaitingInstallation: 1,
      overdue: 2,
    });
  });

  test("does not treat a draft or a terminal record as overdue", () => {
    const now = new Date("2026-09-01T10:00:00.000Z");
    expect(getRmaSubmittedDays(rmaCase("Draft"), now)).toBeUndefined();
    expect(getRmaSubmittedDays(rmaCase("Cancelled", "2026-08-01"), now)).toBeUndefined();
  });
});

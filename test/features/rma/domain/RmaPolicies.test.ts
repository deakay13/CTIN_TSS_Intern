import {
  RMA_CONSISTENCY_STATES,
  RMA_OUTCOMES,
  RMA_STATUSES,
} from "@features/rma/domain/RmaTypes";
import {
  buildActiveDeviceKey,
  buildEventOperationKey,
  buildReplacementKey,
  buildRmaCode,
} from "@features/rma/domain/RmaCommands";
import { RmaDomainError } from "@features/rma/domain/RmaErrors";
import {
  RMA_PERMISSION_ACTION_CODES,
  type RmaPermissionActionCode,
} from "@features/rma/domain/RmaPermissions";
import {
  assertRmaTransition,
  getAllowedRmaTransitions,
} from "@features/rma/policies/RmaTransitionPolicy";
import {
  assertRmaMilestones,
  assertRmaBackfill,
} from "@features/rma/policies/RmaMilestonePolicy";
import { evaluateRmaEligibility } from "@features/rma/policies/RmaEligibilityPolicy";
import {
  buildRmaCapabilities,
  isRmaActionAllowed,
} from "@features/rma/policies/RmaPermissionPolicy";

describe("RMA domain policies", () => {
  test("pins the stable domain values", () => {
    expect(RMA_STATUSES).toEqual([
      "Draft", "SubmittedToVendor", "VendorProcessing", "GoodDeviceReceived",
      "InstalledAndVerified", "DefectiveDeviceReceived", "Closed", "VendorRejected", "Cancelled",
    ]);
    expect(RMA_OUTCOMES).toEqual(["Pending", "Repair", "Replacement"]);
    expect(RMA_CONSISTENCY_STATES).toEqual(["Consistent", "Pending", "Failed"]);
    expect(RMA_PERMISSION_ACTION_CODES).toEqual({
      read: "rma.read",
      create: "rma.create",
      update: "rma.update",
      transition: "rma.transition",
      assign: "rma.assign",
      cancel: "rma.cancel",
      reopen: "rma.reopen",
      correct: "rma.correct",
    });
  });

  test.each([
    ["Draft", "Pending", "SubmittedToVendor"],
    ["Draft", "Pending", "Cancelled"],
    ["SubmittedToVendor", "Pending", "VendorProcessing"],
    ["SubmittedToVendor", "Pending", "VendorRejected"],
    ["SubmittedToVendor", "Pending", "Cancelled"],
    ["VendorProcessing", "Repair", "GoodDeviceReceived"],
    ["VendorProcessing", "Replacement", "GoodDeviceReceived"],
    ["VendorProcessing", "Pending", "VendorRejected"],
    ["VendorProcessing", "Pending", "Cancelled"],
    ["GoodDeviceReceived", "Repair", "Closed"],
    ["GoodDeviceReceived", "Replacement", "InstalledAndVerified"],
    ["InstalledAndVerified", "Replacement", "DefectiveDeviceReceived"],
    ["DefectiveDeviceReceived", "Replacement", "Closed"],
  ] as const)("accepts %s/%s → %s", (from, outcome, to) => {
    expect(() => assertRmaTransition({
      from,
      to,
      outcome,
      defectiveDeviceReturnedAt: to === "Closed" && outcome === "Replacement" ? "2026-08-28" : undefined,
    })).not.toThrow();
  });

  test.each([
    ["Draft", "Pending", "Closed"],
    ["SubmittedToVendor", "Pending", "Closed"],
    ["VendorProcessing", "Pending", "Closed"],
    ["GoodDeviceReceived", "Repair", "DefectiveDeviceReceived"],
    ["InstalledAndVerified", "Repair", "DefectiveDeviceReceived"],
    ["DefectiveDeviceReceived", "Replacement", "VendorProcessing"],
    ["Closed", "Repair", "Draft"],
    ["VendorRejected", "Pending", "Draft"],
    ["Cancelled", "Pending", "Draft"],
  ] as const)("rejects %s/%s → %s", (from, outcome, to) => {
    expect(() => assertRmaTransition({ from, to, outcome })).toThrow(
      expect.objectContaining({ code: "RMA_INVALID_TRANSITION" }),
    );
  });

  test("requires the return date before closing a Replacement", () => {
    expect(() => assertRmaTransition({
      from: "DefectiveDeviceReceived",
      to: "Closed",
      outcome: "Replacement",
    })).toThrow(expect.objectContaining({ code: "RMA_REQUIRED_FIELD_MISSING" }));
    expect(getAllowedRmaTransitions("Closed", "Repair")).toEqual([]);
  });

  test("accepts equal-day chronology and blank future milestones", () => {
    expect(() => assertRmaMilestones({
      outcome: "Replacement",
      oldSerial: "OLD-01",
      newSerial: "NEW-01",
      rmaCreatedAt: "2026-08-28",
      submittedToVendorAt: "2026-08-28",
      vendorProcessingAt: "2026-08-28",
      goodDeviceReceivedAt: "2026-08-28",
      customerInstalledAt: "2026-08-28",
      defectiveDeviceReceivedAt: undefined,
      defectiveDeviceReturnedAt: undefined,
    }, "2026-08-28")).not.toThrow();
  });

  test("rejects future and decreasing milestone dates", () => {
    expect(() => assertRmaMilestones({
      outcome: "Pending",
      oldSerial: "OLD",
      rmaCreatedAt: "2026-08-29",
    }, "2026-08-28")).toThrow(expect.objectContaining({ code: "RMA_FUTURE_DATE_NOT_ALLOWED" }));

    expect(() => assertRmaMilestones({
      outcome: "Pending",
      oldSerial: "OLD",
      rmaCreatedAt: "2026-08-28",
      submittedToVendorAt: "2026-08-27",
    }, "2026-08-28")).toThrow(expect.objectContaining({ code: "RMA_INVALID_DATE_ORDER" }));
  });

  test("enforces outcome-specific serial rules", () => {
    expect(() => assertRmaMilestones({
      outcome: "Repair",
      oldSerial: "old-01",
      newSerial: "NEW-01",
      rmaCreatedAt: "2026-08-28",
    }, "2026-08-28")).toThrow(expect.objectContaining({ code: "RMA_REPAIR_NEW_SERIAL_NOT_ALLOWED" }));

    expect(() => assertRmaMilestones({
      outcome: "Replacement",
      oldSerial: "OLD-01",
      newSerial: "   ",
      rmaCreatedAt: "2026-08-28",
      goodDeviceReceivedAt: "2026-08-28",
    }, "2026-08-28")).toThrow(expect.objectContaining({ code: "RMA_REPLACEMENT_NEW_SERIAL_REQUIRED" }));
  });

  test("requires correction permission and reason for backfill beyond Draft", () => {
    expect(() => assertRmaBackfill({ targetStatus: "VendorProcessing", canCorrect: false, reason: "Lịch sử" }))
      .toThrow(expect.objectContaining({ code: "RMA_PERMISSION_DENIED" }));
    expect(() => assertRmaBackfill({ targetStatus: "VendorProcessing", canCorrect: true, reason: " " }))
      .toThrow(expect.objectContaining({ code: "RMA_REQUIRED_FIELD_MISSING" }));
    expect(() => assertRmaBackfill({ targetStatus: "VendorProcessing", canCorrect: true, reason: "Nhập hồ sơ cũ" }))
      .not.toThrow();
  });

  test.each(["Assigned", "InProgress", "Waiting", "Resolved", "PendingApproval"])(
    "allows Ticket status %s when scope and Device are valid",
    (ticketStatus) => {
      expect(evaluateRmaEligibility({
        ticketStatus,
        ticketCustomerId: 1,
        ticketProjectId: 2,
        selectedDeviceId: 3,
        selectedDeviceProjectIds: [2],
        selectedDeviceSerial: "SN-01",
      })).toEqual({ eligible: true });
    },
  );

  test.each([
    ["New", "RMA_TICKET_NOT_IN_PROGRESS"],
    ["Triage", "RMA_TICKET_NOT_IN_PROGRESS"],
    ["Triaged", "RMA_TICKET_NOT_IN_PROGRESS"],
    ["Closed", "RMA_TICKET_TERMINAL"],
    ["Cancelled", "RMA_TICKET_TERMINAL"],
  ])("rejects Ticket status %s", (ticketStatus, code) => {
    expect(evaluateRmaEligibility({
      ticketStatus,
      ticketCustomerId: 1,
      ticketProjectId: 2,
      selectedDeviceId: 3,
      selectedDeviceProjectIds: [2],
      selectedDeviceSerial: "SN-01",
    })).toEqual({ eligible: false, disabledReason: code });
  });

  test("rejects incomplete scope, project mismatch, blank serial and active case", () => {
    const base = {
      ticketStatus: "Assigned",
      ticketCustomerId: 1,
      ticketProjectId: 2,
      selectedDeviceId: 3,
      selectedDeviceProjectIds: [2] as readonly number[],
      selectedDeviceSerial: "SN-01",
    };
    expect(evaluateRmaEligibility({ ...base, ticketCustomerId: undefined })).toEqual({
      eligible: false, disabledReason: "RMA_TICKET_SCOPE_INCOMPLETE",
    });
    expect(evaluateRmaEligibility({ ...base, selectedDeviceProjectIds: [9] })).toEqual({
      eligible: false, disabledReason: "RMA_DEVICE_PROJECT_MISMATCH",
    });
    expect(evaluateRmaEligibility({ ...base, selectedDeviceSerial: " " })).toEqual({
      eligible: false, disabledReason: "RMA_REQUIRED_FIELD_MISSING",
    });
    expect(evaluateRmaEligibility({ ...base, activeRmaCaseId: 91 })).toEqual({
      eligible: false, disabledReason: "RMA_ACTIVE_CASE_EXISTS", existingRmaCaseId: 91,
    });
  });

  test("builds deterministic identities and rejects a weak operation key", () => {
    expect(buildActiveDeviceKey(501)).toBe("DEVICE:501");
    expect(buildReplacementKey(31)).toBe("RMA:31");
    expect(buildEventOperationKey("root-key", "Closed")).toBe("root-key:Closed");
    expect(buildRmaCode("2026-08-28", "b8c3b732-e93b-4b06-9f6a-92db150c02c5"))
      .toBe("RMA-20260828-B8C3B732");
    expect(() => buildRmaCode("2026-08-28", "x-1")).toThrow(RmaDomainError);
  });

  test("denies missing and unknown permission decisions", () => {
    const decisions: Partial<Record<RmaPermissionActionCode, boolean>> = {
      "rma.read": true,
      "rma.update": false,
    };
    expect(isRmaActionAllowed(decisions, "rma.read")).toBe(true);
    expect(isRmaActionAllowed(decisions, "rma.update")).toBe(false);
    expect(isRmaActionAllowed(decisions, "rma.create")).toBe(false);
    expect(isRmaActionAllowed(decisions as Record<string, boolean>, "rma.unknown" as RmaPermissionActionCode))
      .toBe(false);
    expect(buildRmaCapabilities(decisions)).toMatchObject({ canRead: true, canUpdate: false, canCreate: false });
  });
});

/** @jest-environment jsdom */
import * as React from "react";
import { act, create } from "react-test-renderer";

import type { IIntakeRequest } from "@features/intakeRequest/models/IIntakeRequest";
import type {
  IIntakeEmailReviewCommandResult,
  IIntakeEmailReviewRuntime,
} from "@features/intakeRequest/email/contracts/IntakeEmailReviewContracts";
import { useIntakeEmailNeedsReviewVM } from "@features/intakeRequest/email/viewmodels/useIntakeEmailNeedsReviewVM";

const createMockItem = (overrides: Partial<IIntakeRequest> = {}): IIntakeRequest => ({
  id: 100,
  intakeCode: "INT-100",
  requestNumber: "INT-100",
  sourceType: "Email",
  source: "Email",
  status: "NeedsReview",
  subject: "Yêu cầu cần xem xét",
  senderName: "Nguyen Van A",
  senderEmail: "a@ctin.vn",
  bodyOriginal: "Nội dung",
  content: "Nội dung",
  receivedAt: "2026-09-09T00:00:00.000Z",
  mailboxFolder: "Inbox",
  moveStatus: "Pending",
  classificationReason: "INT_EMAIL_REPLY_SIGNAL_NO_MATCH",
  attachments: [],
  alerts: [],
  ...overrides,
});

describe("useIntakeEmailNeedsReviewVM", () => {
  it("validates that LinkExistingTicket requires a positive integer ticket ID", async () => {
    let state!: ReturnType<typeof useIntakeEmailNeedsReviewVM>;
    const item = createMockItem();
    const runtime: IIntakeEmailReviewRuntime = {
      isAvailable: true,
      allowedActions: ["CreateNewTicket", "LinkExistingTicket", "Duplicate", "RejectSpam", "RetryMove"],
      executeReview: jest.fn(),
    };

    const Probe: React.FC = () => {
      state = useIntakeEmailNeedsReviewVM({ item, runtime });
      return null;
    };

    await act(async () => {
      create(<Probe />);
    });

    // Select LinkExistingTicket
    act(() => {
      state.selectAction("LinkExistingTicket");
    });
    expect(state.selectedAction).toBe("LinkExistingTicket");

    // Try with empty ticket ID
    act(() => {
      state.requestConfirm();
    });
    expect(state.validationError).toBe("Vui lòng nhập mã Ticket hợp lệ (số nguyên dương).");
    expect(state.confirmPending).toBe(false);

    // Try with invalid ticket ID (-5)
    act(() => {
      state.setTargetTicketId("-5");
    });
    act(() => {
      state.requestConfirm();
    });
    expect(state.validationError).toBe("Vui lòng nhập mã Ticket hợp lệ (số nguyên dương).");
    expect(state.confirmPending).toBe(false);

    // Try with valid positive integer (205)
    act(() => {
      state.setTargetTicketId("205");
    });
    act(() => {
      state.requestConfirm();
    });
    expect(state.validationError).toBeUndefined();
    expect(state.confirmPending).toBe(true);
  });

  it("validates that Duplicate and RejectSpam require a non-empty reason", async () => {
    let state!: ReturnType<typeof useIntakeEmailNeedsReviewVM>;
    const item = createMockItem();
    const runtime: IIntakeEmailReviewRuntime = {
      isAvailable: true,
      allowedActions: ["CreateNewTicket", "LinkExistingTicket", "Duplicate", "RejectSpam", "RetryMove"],
      executeReview: jest.fn(),
    };

    const Probe: React.FC = () => {
      state = useIntakeEmailNeedsReviewVM({ item, runtime });
      return null;
    };

    await act(async () => {
      create(<Probe />);
    });

    // Duplicate requires reason
    act(() => {
      state.selectAction("Duplicate");
    });
    act(() => {
      state.requestConfirm();
    });
    expect(state.validationError).toBe("Vui lòng nhập lý do đánh dấu trùng lặp.");

    act(() => {
      state.setReason("Đã có ticket #101 xử lý vấn đề này");
    });
    act(() => {
      state.requestConfirm();
    });
    expect(state.validationError).toBeUndefined();
    expect(state.confirmPending).toBe(true);

    // RejectSpam requires reason
    act(() => {
      state.selectAction("RejectSpam");
      state.setReason("");
    });
    act(() => {
      state.requestConfirm();
    });
    expect(state.validationError).toBe("Vui lòng nhập lý do xác nhận spam.");

    act(() => {
      state.setReason("Email quảng cáo không thuộc phạm vi hỗ trợ");
    });
    act(() => {
      state.requestConfirm();
    });
    expect(state.validationError).toBeUndefined();
    expect(state.confirmPending).toBe(true);
  });

  it("validates that RetryMove is only allowed when moveStatus is Failed", async () => {
    let state!: ReturnType<typeof useIntakeEmailNeedsReviewVM>;
    const pendingItem = createMockItem({ moveStatus: "Pending" });
    const runtime: IIntakeEmailReviewRuntime = {
      isAvailable: true,
      allowedActions: ["CreateNewTicket", "LinkExistingTicket", "Duplicate", "RejectSpam", "RetryMove"],
      executeReview: jest.fn(),
    };

    const ProbePending: React.FC = () => {
      state = useIntakeEmailNeedsReviewVM({ item: pendingItem, runtime });
      return null;
    };

    await act(async () => {
      create(<ProbePending />);
    });

    act(() => {
      state.selectAction("RetryMove");
    });
    act(() => {
      state.requestConfirm();
    });
    expect(state.validationError).toContain("Thất bại");
    expect(state.confirmPending).toBe(false);

    // Now test with moveStatus: Failed
    const failedItem = createMockItem({ moveStatus: "Failed" });
    const ProbeFailed: React.FC = () => {
      state = useIntakeEmailNeedsReviewVM({ item: failedItem, runtime });
      return null;
    };

    await act(async () => {
      create(<ProbeFailed />);
    });

    act(() => {
      state.selectAction("RetryMove");
    });
    act(() => {
      state.requestConfirm();
    });
    expect(state.validationError).toBeUndefined();
    expect(state.confirmPending).toBe(true);
  });

  it("preserves draft state when executeAction fails and displays error without claiming success", async () => {
    let state!: ReturnType<typeof useIntakeEmailNeedsReviewVM>;
    const item = createMockItem();
    const executeReview = jest.fn().mockRejectedValue(new Error("Lỗi kết nối Power Automate Flow"));
    const runtime: IIntakeEmailReviewRuntime = {
      isAvailable: true,
      allowedActions: ["CreateNewTicket", "LinkExistingTicket", "Duplicate", "RejectSpam", "RetryMove"],
      executeReview,
    };

    const Probe: React.FC = () => {
      state = useIntakeEmailNeedsReviewVM({ item, runtime });
      return null;
    };

    await act(async () => {
      create(<Probe />);
    });

    act(() => {
      state.selectAction("LinkExistingTicket");
      state.setTargetTicketId("555");
    });
    act(() => {
      state.requestConfirm();
    });

    await act(async () => {
      await state.executeAction();
    });

    expect(executeReview).toHaveBeenCalledWith({
      intakeId: 100,
      action: "LinkExistingTicket",
      targetTicketId: 555,
      reason: undefined,
    });
    // Draft preserved!
    expect(state.selectedAction).toBe("LinkExistingTicket");
    expect(state.targetTicketId).toBe("555");
    expect(state.error).toBe("Lỗi kết nối Power Automate Flow");
    expect(state.successMessage).toBeUndefined();
    expect(state.submitting).toBe(false);
  });

  it("uses onCreateTicketFallback when external review runtime is unavailable", async () => {
    let state!: ReturnType<typeof useIntakeEmailNeedsReviewVM>;
    const item = createMockItem();
    const onCreateTicketFallback = jest.fn();
    const runtime: IIntakeEmailReviewRuntime = {
      isAvailable: false,
      unavailableReason: "Power Automate endpoint chưa cấu hình",
      allowedActions: [],
      executeReview: jest.fn(),
    };

    const Probe: React.FC = () => {
      state = useIntakeEmailNeedsReviewVM({ item, runtime, onCreateTicketFallback });
      return null;
    };

    await act(async () => {
      create(<Probe />);
    });

    expect(state.isRuntimeAvailable).toBe(false);

    // CreateNewTicket should invoke fallback
    act(() => {
      state.selectAction("CreateNewTicket");
    });
    act(() => {
      state.requestConfirm();
    });

    await act(async () => {
      await state.executeAction();
    });

    expect(onCreateTicketFallback).toHaveBeenCalledWith(item);
    expect(runtime.executeReview).not.toHaveBeenCalled();
    expect(state.successMessage).toBeUndefined();

    // Trying an external-only action when runtime is unavailable fails closed
    act(() => {
      state.selectAction("Duplicate");
      state.setReason("Lý do trùng");
    });
    act(() => {
      state.requestConfirm();
    });

    await act(async () => {
      await state.executeAction();
    });

    expect(state.error).toBe("Bạn không có quyền thực hiện thao tác này.");
    expect(state.successMessage).toBeUndefined();
  });

  it("fails closed when runtime allowedActions is missing or empty", async () => {
    let state!: ReturnType<typeof useIntakeEmailNeedsReviewVM>;
    const item = createMockItem({ moveStatus: "Failed" });
    const runtime: IIntakeEmailReviewRuntime = {
      isAvailable: true,
      allowedActions: [], // Empty capabilities!
      executeReview: jest.fn(),
    };

    const Probe: React.FC = () => {
      state = useIntakeEmailNeedsReviewVM({ item, runtime });
      return null;
    };

    await act(async () => {
      create(<Probe />);
    });

    expect(state.canPerformAction("CreateNewTicket")).toBe(false);
    expect(state.canPerformAction("LinkExistingTicket")).toBe(false);
    expect(state.canPerformAction("Duplicate")).toBe(false);
    expect(state.canPerformAction("RejectSpam")).toBe(false);
    expect(state.canPerformAction("RetryMove")).toBe(false);

    // Attempting an action when not allowed
    act(() => {
      state.selectAction("Duplicate");
      state.setReason("Trùng lặp");
    });
    act(() => {
      state.requestConfirm();
    });

    await act(async () => {
      await state.executeAction();
    });

    expect(state.error).toBe("Bạn không có quyền thực hiện thao tác này.");
    expect(runtime.executeReview).not.toHaveBeenCalled();
  });

  it("clears draft and invokes onCompleted on successful execution", async () => {
    let state!: ReturnType<typeof useIntakeEmailNeedsReviewVM>;
    const item = createMockItem();
    const onCompleted = jest.fn();
    const commandResult: IIntakeEmailReviewCommandResult = {
      success: true,
      message: "Đã liên kết Ticket thành công",
    };
    const runtime: IIntakeEmailReviewRuntime = {
      isAvailable: true,
      allowedActions: ["CreateNewTicket", "LinkExistingTicket", "Duplicate", "RejectSpam", "RetryMove"],
      executeReview: jest.fn().mockResolvedValue(commandResult),
    };

    const Probe: React.FC = () => {
      state = useIntakeEmailNeedsReviewVM({ item, runtime, onCompleted });
      return null;
    };

    await act(async () => {
      create(<Probe />);
    });

    act(() => {
      state.selectAction("LinkExistingTicket");
      state.setTargetTicketId("888");
    });
    act(() => {
      state.requestConfirm();
    });

    await act(async () => {
      await state.executeAction();
    });

    expect(onCompleted).toHaveBeenCalledWith(commandResult);
    expect(state.successMessage).toBe("Đã liên kết Ticket thành công");
    expect(state.selectedAction).toBeUndefined();
    expect(state.targetTicketId).toBe("");
  });
});

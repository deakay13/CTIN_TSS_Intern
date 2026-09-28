/** @jest-environment jsdom */
import * as fs from "fs";
import * as path from "path";
import * as React from "react";
import { act, create } from "react-test-renderer";
import { MessageBar, PrimaryButton, DefaultButton } from "@fluentui/react";

import type { IIntakeRequest } from "@features/intakeRequest/models/IIntakeRequest";
import type { IIntakeEmailReviewRuntime } from "@features/intakeRequest/email/contracts/IntakeEmailReviewContracts";
import { IntakeEmailNeedsReviewActionSurface } from "@features/intakeRequest/email/components/IntakeEmailNeedsReviewActionSurface";

let mockSpamReviewEnabled = false;
jest.mock("../../../../src/config/emailPhase2Ui", () => ({
  EMAIL_PHASE_2_UI: { get spamReview() { return mockSpamReviewEnabled; } },
}));

jest.mock("@core/ui/Toast", () => ({
  useToast: () => ({ success: jest.fn(), error: jest.fn() }),
}));

const createMockItem = (overrides: Partial<IIntakeRequest> = {}): IIntakeRequest => ({
  id: 101,
  intakeCode: "INT-101",
  requestNumber: "INT-101",
  sourceType: "Email",
  source: "Email",
  status: "NeedsReview",
  subject: "Yêu cầu cần xem xét",
  senderName: "Nguyen Van A",
  senderEmail: "a@ctin.vn",
  bodyOriginal: "Nội dung",
  content: "Nội dung",
  receivedAt: "2026-09-09T00:00:00.000Z",
  mailboxFolder: "TSS-NeedsReview",
  moveStatus: "Failed",
  classificationReason: "INT_EMAIL_REPLY_SIGNAL_NO_MATCH",
  attachments: [],
  alerts: [],
  ...overrides,
});

describe("IntakeEmailNeedsReviewActionSurface", () => {
  beforeEach(() => { mockSpamReviewEnabled = false; });

  it.each([false, true])("keeps Ticket review and gates spam UI when phase 2 is %s", (enabled) => {
    mockSpamReviewEnabled = enabled;
    const item = createMockItem({
      classificationReason: "INT_EMAIL_REPLY_SIGNAL_NO_MATCH",
      mailboxFolder: "TSS-NeedsReview",
      moveStatus: "Failed",
    });

    let renderer!: ReturnType<typeof create>;
    act(() => {
      renderer = create(
        <IntakeEmailNeedsReviewActionSurface
          item={item}
          runtime={{
            isAvailable: true,
            allowedActions: ["CreateNewTicket", "LinkExistingTicket", "Duplicate", "RejectSpam", "RetryMove"],
            executeReview: jest.fn(),
          }}
        />,
      );
    });

    const textContent = JSON.stringify(renderer.toJSON());

    // Safe classification reason
    expect(textContent).toContain("Có tín hiệu phản hồi nhưng chưa tìm thấy liên kết Ticket đáng tin cậy.");
    expect(textContent).toContain("Tạo Ticket mới");
    expect(textContent).toContain("Gắn Ticket hiện có");
    expect(textContent).toContain("Đánh dấu trùng lặp");
    ["TSS-NeedsReview", "Lỗi chuyển thư", "Xác nhận spam", "Thử lại chuyển thư"].forEach((label) => {
      expect(textContent.includes(label)).toBe(enabled);
    });
    act(() => renderer.unmount());
  });

  it("shows explicit unavailable MessageBar and disables only external-dependent actions when review endpoint is unavailable", () => {
    const item = createMockItem({ moveStatus: "Failed" });
    const unavailableRuntime: IIntakeEmailReviewRuntime = {
      isAvailable: false,
      unavailableReason: "Dịch vụ Power Automate đang bảo trì.",
      allowedActions: [],
      executeReview: jest.fn(),
    };
    const onCreateTicketFallback = jest.fn();

    let renderer!: ReturnType<typeof create>;
    act(() => {
      renderer = create(
        <IntakeEmailNeedsReviewActionSurface
          item={item}
          runtime={unavailableRuntime}
          onCreateTicketFallback={onCreateTicketFallback}
        />,
      );
    });

    const root = renderer.root;

    // Must show explicit unavailable message
    const messageBars = root.findAllByType(MessageBar);
    const unavailableBar = messageBars.find((mb) =>
      String(mb.props.children).includes("Dịch vụ Power Automate đang bảo trì."),
    );
    expect(unavailableBar).toBeDefined();

    // Verify buttons
    const primaryButtons = root.findAllByType(PrimaryButton);
    const createBtn = primaryButtons.find((btn) => btn.props.text === "Tạo Ticket mới");
    // Tạo Ticket mới is enabled because onCreateTicketFallback is provided
    expect(createBtn?.props.disabled).toBe(false);

    const defaultButtons = root.findAllByType(DefaultButton);
    const linkBtn = defaultButtons.find((btn) => btn.props.text === "Gắn Ticket hiện có");
    const dupBtn = defaultButtons.find((btn) => btn.props.text === "Đánh dấu trùng lặp");
    const spamBtn = defaultButtons.find((btn) => btn.props.text === "Xác nhận spam");
    const retryBtn = defaultButtons.find((btn) => btn.props.text === "Thử lại chuyển thư");

    // External-dependent actions must be disabled
    expect(linkBtn?.props.disabled).toBe(true);
    expect(dupBtn?.props.disabled).toBe(true);
    expect(spamBtn).toBeUndefined();
    expect(retryBtn).toBeUndefined();
  });

  it("disables RetryMove when moveStatus is not Failed even if runtime is available", () => {
    mockSpamReviewEnabled = true;
    const item = createMockItem({ moveStatus: "Pending" });
    let renderer!: ReturnType<typeof create>;
    act(() => {
      renderer = create(
        <IntakeEmailNeedsReviewActionSurface
          item={item}
          runtime={{
            isAvailable: true,
            allowedActions: ["CreateNewTicket", "LinkExistingTicket", "Duplicate", "RejectSpam", "RetryMove"],
            executeReview: jest.fn(),
          }}
        />,
      );
    });

    const defaultButtons = renderer.root.findAllByType(DefaultButton);
    const retryBtn = defaultButtons.find((btn) => btn.props.text === "Thử lại chuyển thư");
    expect(retryBtn?.props.disabled).toBe(true);
  });

  it("fails closed and disables all actions when allowedActions is empty/missing", () => {
    const item = createMockItem({ moveStatus: "Failed" });
    const emptyCapabilityRuntime: IIntakeEmailReviewRuntime = {
      isAvailable: true,
      allowedActions: [],
      executeReview: jest.fn(),
    };

    let renderer!: ReturnType<typeof create>;
    act(() => {
      renderer = create(
        <IntakeEmailNeedsReviewActionSurface
          item={item}
          runtime={emptyCapabilityRuntime}
        />,
      );
    });

    const root = renderer.root;
    const primaryButtons = root.findAllByType(PrimaryButton);
    const defaultButtons = root.findAllByType(DefaultButton);

    const createBtn = primaryButtons.find((btn) => btn.props.text === "Tạo Ticket mới");
    const linkBtn = defaultButtons.find((btn) => btn.props.text === "Gắn Ticket hiện có");
    const dupBtn = defaultButtons.find((btn) => btn.props.text === "Đánh dấu trùng lặp");
    const spamBtn = defaultButtons.find((btn) => btn.props.text === "Xác nhận spam");
    const retryBtn = defaultButtons.find((btn) => btn.props.text === "Thử lại chuyển thư");

    expect(createBtn?.props.disabled).toBe(true);
    expect(linkBtn?.props.disabled).toBe(true);
    expect(dupBtn?.props.disabled).toBe(true);
    expect(spamBtn).toBeUndefined();
    expect(retryBtn).toBeUndefined();
  });

  it("declares 3 responsive breakpoint checkpoints in SCSS", () => {
    const scssPath = path.resolve(
      process.cwd(),
      "src/features/intakeRequest/email/components/IntakeEmailNeedsReviewActionSurface.module.scss",
    );
    const css = fs.readFileSync(scssPath, "utf8");
    expect(css).toContain("@media (max-width: 768px)");
    expect(css).toContain("@media (min-width: 769px) and (max-width: 1024px)");
    expect(css).toContain("@media (min-width: 1025px)");
  });
});

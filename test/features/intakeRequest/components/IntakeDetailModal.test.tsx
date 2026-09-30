import * as React from "react";
import { create, act } from "react-test-renderer";
import type { ReactTestInstance } from "react-test-renderer";
import { IntakeDetailModal } from "@features/intakeRequest/components/IntakeDetailModal/IntakeDetailModal";
import { IntakeEmailNeedsReviewActionSurface } from "@features/intakeRequest/email/components/IntakeEmailNeedsReviewActionSurface";
import type { IIntakeMessage, IIntakeRequest } from "@features/intakeRequest/models/IIntakeRequest";

jest.mock("@fluentui/react", () => {
  const ReactRuntime = require("react") as typeof React;
  return {
    Icon: (props: any) => ReactRuntime.createElement("span", null, props.children),
    Modal: (props: any) => (props.isOpen ? ReactRuntime.createElement("div", null, props.children) : null),
    IconButton: (props: any) => ReactRuntime.createElement("button", { onClick: props.onClick }, props.ariaLabel),
    PrimaryButton: (props: any) =>
      ReactRuntime.createElement("button", { onClick: props.onClick, disabled: props.disabled }, props.text || props.children),
    DefaultButton: (props: any) =>
      ReactRuntime.createElement("button", { onClick: props.onClick, disabled: props.disabled }, props.text || props.children),
    MessageBar: (props: any) => ReactRuntime.createElement("div", null, props.children),
    TextField: (props: any) => ReactRuntime.createElement("input", { value: props.value }),
    Spinner: (props: any) => ReactRuntime.createElement("span", null, props.label),
    SpinnerSize: { small: 1 },
    MessageBarType: { info: 0, error: 1, warning: 2, success: 3 },
  };
});

jest.mock("@core/ui/buttons/ActionButton", () => ({
  __esModule: true,
  default: (props: any) => <button type="button" onClick={props.onClick}>{props.label}</button>,
}));

jest.mock("@core/ui/InlineAlert/InlineAlert", () => ({
  __esModule: true,
  default: (props: any) => <span data-testid="inline-alert">{props.message}</span>,
}));

jest.mock("@core/ui/Toast", () => ({
  useToast: () => ({ success: jest.fn(), error: jest.fn() }),
}));

jest.mock("@core/ui/SidePanel/SidePanel", () => ({
  __esModule: true,
  default: (props: any) => <section>{props.children}{props.footer}</section>,
}));

let mockCanImpl = (_action: string) => true;

jest.mock("@features/intakeRequest/components/IntakeAccessContext", () => ({
  useIntakeAccess: () => ({ access: { can: (action: string) => mockCanImpl(action) } }),
}));

const makeItem = (extra: Partial<IIntakeRequest> = {}): IIntakeRequest => ({
  id: 1,
  intakeCode: "INT-1",
  requestNumber: "INT-1",
  sourceType: "Email",
  source: "Email",
  status: "Confirmed",
  subject: "Không truy cập được hệ thống",
  senderName: "Nguyễn Văn A",
  senderEmail: "a@example.com",
  bodyOriginal: "Nội dung yêu cầu",
  content: "Nội dung yêu cầu",
  receivedAt: "2026-08-28T00:00:00.000Z",
  attachments: [],
  alerts: [],
  ...extra,
});

const extractText = (node: ReactTestInstance | string): string => {
  if (typeof node === "string") return node;
  if (!node || !node.children) return "";
  return node.children.map(extractText).join("");
};

const makeMessage = (extra: Partial<IIntakeMessage> = {}): IIntakeMessage => ({
  id: 1,
  intakeId: 1,
  sequenceNo: 1,
  isPrimary: true,
  subject: "S",
  senderEmail: "a@example.com",
  senderName: "A",
  bodyOriginal: "B",
  receivedAt: "2026-09-16T00:00:00.000Z",
  ...extra,
});

const buttonLabels = (item: IIntakeRequest): string[] => {
  const root = create(
    <IntakeDetailModal
      isOpen={true}
      onClose={jest.fn()}
      item={item}
      onCreateTicket={jest.fn()}
      onOpenReject={jest.fn()}
      onOpenEdit={jest.fn()}
      onOpenReply={jest.fn()}
    />,
  ).root;

  return root.findAllByType("button").map((button) => button.children.join(""));
};

describe("IntakeDetailModal", () => {
  beforeEach(() => {
    mockCanImpl = () => true;
  });

  it("shows direct supplement, ticket, and reject actions without an acknowledge action", () => {
    const labels = buttonLabels(makeItem());

    expect(labels).toEqual(expect.arrayContaining(["Bổ sung", "Tạo Ticket", "Từ chối"]));
    expect(labels).not.toContain("Xác nhận");
  });

  it("only shows the email reply action after a ticket exists", () => {
    const labels = buttonLabels(makeItem({ confirmedTicketId: 42 }));

    expect(labels).toEqual(expect.arrayContaining(["Gửi Phản hồi Email"]));
    expect(labels).not.toContain("Bổ sung");
    expect(labels).not.toContain("Tạo Ticket");
    expect(labels).not.toContain("Từ chối");
  });

  it("uses neutral labels for linked system information", () => {
    const root = create(
      <IntakeDetailModal
        isOpen={true}
        onClose={jest.fn()}
        item={makeItem({
          suggestedCustomerId: "VCB",
          suggestedProjectId: "PROJECT-1",
          suggestedDeviceId: "DEVICE-1",
          suggestedSerial: "SERIAL-1",
        })}
      />,
    ).root;

    const text = extractText(root);
    expect(text).toContain("Khách hàng:");
    expect(text).toContain("Dự án:");
    expect(text).toContain("Thiết bị:");
    expect(text).toContain("Số Serial:");
    expect(text).not.toContain("Gợi ý Khách hàng:");
    expect(text).not.toContain("Gợi ý Dự án:");
    expect(text).not.toContain("Gợi ý Thiết bị:");
    expect(text).not.toContain("Gợi ý Số Serial:");
  });

  it("shows the sender, original To, and original Cc separately", () => {
    const root = create(
      <IntakeDetailModal
        isOpen={true}
        onClose={jest.fn()}
        item={makeItem({
          emailToRecipients: ["service@ctin.vn", "copy@ctin.vn"],
          emailCcRecipients: ["a@example.com", "copy@ctin.vn"],
        })}
      />,
    ).root;

    const text = extractText(root);
    expect(text).toContain("Người gửi:");
    expect(text).toContain("Nguyễn Văn A (a@example.com)");
    expect(text).toContain("To:");
    expect(text).toContain("service@ctin.vn; copy@ctin.vn");
    expect(text).not.toContain("Từ:");
    expect(text).toContain("Cc:");
    expect(text).toContain("a@example.com; copy@ctin.vn");
  });

  it("shows the original intake code for a duplicate without requiring a converted ticket", () => {
    const root = create(
      <IntakeDetailModal
        isOpen={true}
        onClose={jest.fn()}
        item={makeItem({
          status: "Duplicate",
          duplicateOfIntakeId: 2,
          duplicateOfIntakeCode: "INT-2026-170",
          rejectionReason: "Yêu cầu bị gửi trùng lặp",
        })}
      />,
    ).root;

    expect(root.findByProps({ "data-testid": "inline-alert" }).children.join("")).toContain("Yêu cầu gốc [INT-2026-170]");
  });

  it("includes the master intake subject and sender in the duplicate banner when available", () => {
    const master = makeItem({
      id: 2,
      intakeCode: "INT-2026-170",
      subject: "Mất kết nối Internet chi nhánh",
      senderName: "Nguyễn Văn B",
    });
    const duplicateItem = makeItem({
      id: 3,
      intakeCode: "INT-2026-173",
      status: "Duplicate",
      duplicateOfIntakeId: 2,
      duplicateOfIntakeCode: "INT-2026-170",
      rejectionReason: "CungKhachHang",
    });

    const root = create(
      <IntakeDetailModal
        isOpen={true}
        onClose={jest.fn()}
        item={duplicateItem}
        allRequests={[master, duplicateItem]}
      />,
    ).root;

    const alertText = root.findByProps({ "data-testid": "inline-alert" }).children.join("");
    expect(alertText).toContain("Yêu cầu gốc [INT-2026-170]");
    expect(alertText).toContain('— "Mất kết nối Internet chi nhánh"');
    expect(alertText).toContain("(Nguyễn Văn B)");
    expect(alertText).toContain("Yêu cầu bị gửi trùng lặp từ cùng một khách hàng");
  });

  it("renders IntakeEmailNeedsReviewActionSurface and suppresses standard footer actions for NeedsReview items", () => {
    const needsReviewItem = makeItem({
      status: "NeedsReview",
      mailboxFolder: "TSS-NeedsReview",
      classificationReason: "INT_EMAIL_REPLY_SIGNAL_NO_MATCH",
      moveStatus: "Failed",
    });

    const root = create(
      <IntakeDetailModal
        isOpen={true}
        onClose={jest.fn()}
        item={needsReviewItem}
        onCreateTicket={jest.fn()}
        onOpenReject={jest.fn()}
        onOpenEdit={jest.fn()}
      />,
    ).root;

    // Standard footer action buttons ("Bổ sung", "Từ chối") should NOT be present
    const actionButtons = root.findAll((node) => node.props && node.props["data-testid"] === "needs-review-action-surface");
    expect(actionButtons.length).toBe(1);

    // Standard convert/reject buttons should not be in the footer
    const labels = root.findAllByType("button").map((b) => b.children.join(""));
    expect(labels).not.toContain("Bổ sung");
    expect(labels).not.toContain("Từ chối");
  });

  it("does not render IntakeEmailNeedsReviewActionSurface for standard Confirmed items", () => {
    const confirmedItem = makeItem({ status: "Confirmed" });

    const root = create(
      <IntakeDetailModal
        isOpen={true}
        onClose={jest.fn()}
        item={confirmedItem}
        onCreateTicket={jest.fn()}
        onOpenReject={jest.fn()}
        onOpenEdit={jest.fn()}
      />,
    ).root;

    const actionSurfaces = root.findAll((node) => node.props && node.props["data-testid"] === "needs-review-action-surface");
    expect(actionSurfaces.length).toBe(0);
  });

  it("proves a NeedsReview user without intake.convert cannot invoke or see an enabled create action", () => {
    mockCanImpl = (action: string) => action !== "intake.convert";
    const onCreateTicket = jest.fn();

    const needsReviewItem = makeItem({
      status: "NeedsReview",
      mailboxFolder: "TSS-NeedsReview",
      classificationReason: "INT_EMAIL_REPLY_SIGNAL_NO_MATCH",
      moveStatus: "Failed",
    });

    const root = create(
      <IntakeDetailModal
        isOpen={true}
        onClose={jest.fn()}
        item={needsReviewItem}
        onCreateTicket={onCreateTicket}
      />,
    ).root;

    // Find the "Tạo Ticket mới" button inside the NeedsReview surface
    const surface = root.findByProps({ "data-testid": "needs-review-action-surface" });
    expect(surface).toBeDefined();
    expect(root.findByType(IntakeEmailNeedsReviewActionSurface).props.onCreateTicketFallback).toBeUndefined();

    const buttons = root.findAllByType("button");
    const createBtn = buttons.find((b) => b.children.join("") === "Tạo Ticket mới");
    expect(createBtn).toBeDefined();
    expect(createBtn?.props.disabled).toBe(true);

    expect(onCreateTicket).not.toHaveBeenCalled();
  });

  describe("email history section", () => {
    it("does not render the history toggle when there is no reply history", () => {
      const root = create(
        <IntakeDetailModal isOpen={true} onClose={jest.fn()} item={makeItem({ messages: [makeMessage()] })} />,
      ).root;

      expect(extractText(root)).not.toContain("Lịch sử email");
    });

    it("shows a collapsed history toggle and reveals prior replies only after being clicked", () => {
      const item = makeItem({
        messages: [
          makeMessage({ id: 1, sequenceNo: 1, isPrimary: true, bodyOriginal: "Email đầu tiên" }),
          makeMessage({ id: 2, sequenceNo: 2, isPrimary: false, bodyOriginal: "Nội dung email phản hồi cũ", senderName: "Người trả lời" }),
        ],
      });

      let renderer: ReturnType<typeof create>;
      act(() => {
        renderer = create(<IntakeDetailModal isOpen={true} onClose={jest.fn()} item={item} />);
      });

      expect(extractText(renderer!.root)).toContain("Lịch sử email (1 phản hồi trước đó)");
      expect(extractText(renderer!.root)).not.toContain("Nội dung email phản hồi cũ");

      const toggle = renderer!.root.findAllByType("button").find((b) => extractText(b).includes("Lịch sử email"));
      expect(toggle).toBeDefined();

      act(() => {
        toggle!.props.onClick();
      });

      expect(extractText(renderer!.root)).toContain("Nội dung email phản hồi cũ");
      expect(extractText(renderer!.root)).toContain("Người trả lời");
    });

    it("only lists non-primary messages as history, ordered by sequenceNo", () => {
      const item = makeItem({
        messages: [
          makeMessage({ id: 1, sequenceNo: 1, isPrimary: true, bodyOriginal: "Email đầu tiên" }),
          makeMessage({ id: 3, sequenceNo: 3, isPrimary: false, bodyOriginal: "Reply thứ hai" }),
          makeMessage({ id: 2, sequenceNo: 2, isPrimary: false, bodyOriginal: "Reply thứ nhất" }),
        ],
      });

      let renderer: ReturnType<typeof create>;
      act(() => {
        renderer = create(<IntakeDetailModal isOpen={true} onClose={jest.fn()} item={item} />);
      });
      const toggle = renderer!.root.findAllByType("button").find((b) => extractText(b).includes("Lịch sử email"));
      act(() => {
        toggle!.props.onClick();
      });

      const text = extractText(renderer!.root);
      expect(text).not.toContain("Email đầu tiên");
      expect(text.indexOf("Reply thứ nhất")).toBeLessThan(text.indexOf("Reply thứ hai"));
    });
  });
});

/**
 * @jest-environment jsdom
 */
import * as React from "react";
import { create } from "react-test-renderer";
import { IntakeCardItem } from "@features/intakeRequest/components/IntakeList/IntakeTable";
import type { IIntakeRequest } from "@features/intakeRequest/models/IIntakeRequest";

jest.mock("@fluentui/react", () => ({
  Icon: (props: any) => <span className={`mock-icon ${props.iconName}`} />,
  DefaultButton: (props: any) => <button {...props}>{props.children}</button>,
  PrimaryButton: (props: any) => <button {...props}>{props.children}</button>,
}));

jest.mock("@core/ui/buttons/ViewButton", () => {
  return {
    __esModule: true,
    default: function MockViewButton(props: any) {
      return <button onClick={props.onClick} className="mock-view-btn">{props.label}</button>;
    }
  };
});

describe("IntakeCardItem", () => {
  const mockOnOpenDetail = jest.fn();

  const mockItem = {
    id: 99,
    requestNumber: "INT-099",
    source: "Email",
    subject: "System Down",
    content: "The system is not working",
    senderName: "Bob",
    senderEmail: "bob@domain.com",
    senderPhone: "123",
    receivedAt: "2026-08-12T00:00:00Z",
    status: "New",
    suggestedCustomerId: 1,
    suggestedProjectId: "PRJ-99",
    suggestedDeviceId: 5,
    suggestedSerial: "SN-999",
    sourceMessageId: "<abc@mail>",
    note: "Check this ASAP",
    level: "High",
    alerts: ["High priority ticket"],
    attachments: [] as any[],
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("should render card content correctly", () => {
    const root = create(
      <IntakeCardItem item={mockItem as any} onOpenDetail={mockOnOpenDetail} />
    ).root;

    const subject = root.findByProps({ className: "subject" });
    expect(subject.props.children).toBe("System Down");

    const senderInfo = root.findByProps({ className: "senderInfo" });

    const spans = senderInfo.findAllByType("span");
    // spans[0] is the mock Icon which is a span, spans[1] is the text span
    const senderTextSpan = spans[1];
    const textContent = JSON.stringify(senderTextSpan.props.children);
    expect(textContent).toContain("Bob");
    expect(textContent).toContain("bob@domain.com");
    expect(textContent).toContain("123");
  });

  it("should render CSS classes for meta chips", () => {
    const root = create(
      <IntakeCardItem item={mockItem as any} onOpenDetail={mockOnOpenDetail} />
    ).root;

    const chipCustomer = root.findByProps({ title: "Khách hàng gợi ý" });
    expect(chipCustomer).toBeTruthy();
    expect(chipCustomer.props.children[1]).toContain("KH:");
    expect(chipCustomer.props.children[2]).toBe(1);

    const chipProject = root.findByProps({ title: "Dự án gợi ý" });
    expect(chipProject).toBeTruthy();
    expect(chipProject.props.children[1]).toContain("Dự án:");
    expect(chipProject.props.children[2]).toBe("PRJ-99");
  });

  it("groups the card identity and linked-system metadata for triage", () => {
    const root = create(
      <IntakeCardItem item={mockItem as any} onOpenDetail={mockOnOpenDetail} />
    ).root;

    expect(() => root.findByProps({ "aria-label": "Mã phiếu INT-099" })).toThrow();
    expect(root.findByProps({ className: "headerBadges" })).toBeTruthy();
    expect(root.findByProps({ className: "linkedInfo" })).toBeTruthy();
    expect(root.findByProps({ className: "metaSectionLabel" }).children.join("")).toBe("Liên kết hệ thống");
  });

  it("keeps workflow and attention statuses in one horizontal row", () => {
    const root = create(
      <IntakeCardItem
        item={{ ...mockItem, confirmedTicketId: 7, isReplied: false } as any}
        onOpenDetail={mockOnOpenDetail}
      />
    ).root;

    const statusStack = root.findByProps({ className: "headerBadges" });
    expect(statusStack.findAllByType("div")).toHaveLength(2);
    expect(statusStack.findAllByProps({ role: "status" })).toHaveLength(2);
  });

  it("does not show email exclusion matches on the card", () => {
    const root = create(
      <IntakeCardItem
        item={{
          ...mockItem,
          emailExclusionMatch: {
            intakeId: 99,
            ruleId: 7,
            matchType: "Email",
            value: "test@example.com",
            label: "Khớp email: test@example.com",
          },
        } as any}
        onOpenDetail={mockOnOpenDetail}
      />
    ).root;

    const renderedText = root.findAllByType("span").map((span) => span.children.join(" ")).join(" ");
    expect(renderedText).not.toContain("Khớp email");
  });

  it("should render noteBox CSS class and content", () => {
    const root = create(
      <IntakeCardItem item={mockItem as any} onOpenDetail={mockOnOpenDetail} />
    ).root;

    const noteBox = root.findByProps({ className: "noteBox" });
    expect(noteBox).toBeTruthy();
    // It should render the strong text and note
    const childrenStr = noteBox.children.map(c => typeof c === "string" ? c : (c as any).children?.[0]).join("");
    expect(childrenStr).toContain("Check this ASAP");
  });

  it("should trigger onOpenDetail when View button is clicked", () => {
    const root = create(
      <IntakeCardItem item={mockItem as any} onOpenDetail={mockOnOpenDetail} />
    ).root;

    const btn = root.findByProps({ className: "mock-view-btn" });
    btn.props.onClick();

    expect(mockOnOpenDetail).toHaveBeenCalledWith(mockItem);
  });

  it("shows a clear reason for an email waiting for manual review", () => {
    const root = create(
      <IntakeCardItem
        item={{
          ...mockItem,
          status: "NeedsReview",
          classificationReason: "INT_EMAIL_REPLY_SIGNAL_NO_MATCH",
        } as any}
        onOpenDetail={mockOnOpenDetail}
      />
    ).root;

    const reason = "Có tín hiệu phản hồi nhưng chưa tìm thấy liên kết Ticket đáng tin cậy.";
    expect(root.findByProps({ title: `Lý do: ${reason}` })).toBeTruthy();
    expect(root.findByProps({
      "aria-label": `Lý do chờ xem xét: ${reason}`,
    })).toBeTruthy();
  });
});

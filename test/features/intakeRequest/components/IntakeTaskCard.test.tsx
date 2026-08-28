/**
 * @jest-environment jsdom
 */
import * as React from "react";
import { create, act } from "react-test-renderer";
import { IntakeTaskCard } from "@features/intakeRequest/components/IntakeTaskCard/IntakeTaskCard";
import type { IIntakeNotificationItem } from "@features/intakeRequest/models/IIntakeRequest";

jest.mock("@fluentui/react/lib/Icon", () => ({
  Icon: (props: any) => <span className={`mock-icon ${props.iconName}`} />,
}));

const getChildrenText = (children: any): string => {
  if (!children) return "";
  if (typeof children === "string" || typeof children === "number") return String(children);
  if (Array.isArray(children)) return children.map(getChildrenText).join(" ");
  if (children.props?.children) return getChildrenText(children.props.children);
  return "";
};

describe("IntakeTaskCard", () => {
  const sampleItem: IIntakeNotificationItem = {
    id: "urgent-1",
    intakeId: 1,
    intakeCode: "TEST0005",
    source: "Hotline",
    subject: "Lỗi kết nối trạm BTS",
    receivedAt: "2026-08-24T00:00:00Z",
    type: "urgent",
    description: "Yêu cầu đã xác nhận tự động, cần xử lý khẩn cấp.",
    rawItem: { id: 1, intakeCode: "TEST0005", status: "New" } as any,
  };

  it("renders intake code, subject, and description", () => {
    const root = create(<IntakeTaskCard item={sampleItem} />);
    const spans = root.root.findAllByType("span");
    const allText = spans.map((s) => getChildrenText(s.props.children)).join(" ");

    expect(allText).toContain("TEST0005");
    expect(allText).toContain("Yêu cầu đã xác nhận tự động, cần xử lý khẩn cấp.");
  });

  it("calls onOpenDetail when clicking detail action button", () => {
    const handleDetail = jest.fn();
    const root = create(<IntakeTaskCard item={sampleItem} onOpenDetail={handleDetail} />);
    const buttons = root.root.findAllByType("button");
    const detailBtn = buttons.find((b) => getChildrenText(b.props.children).includes("Chi tiết"));
    expect(detailBtn).toBeTruthy();

    act(() => {
      detailBtn!.props.onClick();
    });

    expect(handleDetail).toHaveBeenCalledWith(sampleItem.rawItem);
  });

  it("calls onOpenReply when clicking reply action on unreplied item", () => {
    const handleReply = jest.fn();
    const unrepliedItem: IIntakeNotificationItem = {
      ...sampleItem,
      type: "unreplied",
      description: "Chưa gửi email phản hồi",
    };
    const root = create(<IntakeTaskCard item={unrepliedItem} onOpenReply={handleReply} />);
    const buttons = root.root.findAllByType("button");
    const replyBtn = buttons.find((b) => getChildrenText(b.props.children).includes("Phản hồi ngay"));
    expect(replyBtn).toBeTruthy();

    act(() => {
      replyBtn!.props.onClick();
    });

    expect(handleReply).toHaveBeenCalledWith(unrepliedItem.rawItem);
  });

  it("calls onOpenEdit when clicking edit action on incomplete item", () => {
    const handleEdit = jest.fn();
    const incompleteItem: IIntakeNotificationItem = {
      ...sampleItem,
      type: "incomplete",
      description: "Thiếu thông tin",
    };
    const root = create(<IntakeTaskCard item={incompleteItem} onOpenEdit={handleEdit} />);
    const buttons = root.root.findAllByType("button");
    const editBtn = buttons.find((b) => getChildrenText(b.props.children).includes("Bổ sung"));
    expect(editBtn).toBeTruthy();

    act(() => {
      editBtn!.props.onClick();
    });

    expect(handleEdit).toHaveBeenCalledWith(incompleteItem.rawItem);
  });
});

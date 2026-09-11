import * as React from "react";
import { create } from "react-test-renderer";

import { TicketDetailSummary } from "@features/tickets/components/TicketDetailSummary/TicketDetailSummary";
import type { ITicket } from "@features/tickets/models/ITicket";

jest.mock("@fluentui/react/lib/Icon", () => ({
  Icon: () => null,
}));

const createTicket = (ticketType?: string): ITicket => ({
  id: 1,
  ticketNumber: "TSS-202608-0006",
  source: "Hotline",
  status: "New",
  summary: "TEST0002",
  requesterEmail: "minhnv@ctin.vn",
  ticketType,
});

const renderTicketTypeValue = (ticketType?: string): string => {
  const renderer = create(<TicketDetailSummary ticket={createTicket(ticketType)} />);
  const label = renderer.root.findAllByType("dt")
    .find((node) => node.children.join("") === "Loại yêu cầu");

  if (!label) throw new Error("Không tìm thấy trường Loại yêu cầu.");
  return label.parent?.findByType("dd").children.join("") || "";
};

const renderHeaderStatus = (status: string): string => {
  const renderer = create(
    <TicketDetailSummary ticket={{ ...createTicket(), status: status as ITicket["status"] }} />,
  );
  return renderer.root.findByProps({ className: "status" }).children
    .filter((child): child is string => typeof child === "string")
    .join("");
};

describe("TicketDetailSummary", () => {
  it.each([
    ["Incident", "Sự cố"],
    ["Software", "Phần mềm"],
    ["Service Request", "Dịch vụ"],
  ])("hiển thị loại yêu cầu %s bằng tên tiếng Việt thống nhất", (ticketType, expected) => {
    expect(renderTicketTypeValue(ticketType)).toBe(expected);
  });

  it("hiển thị trạng thái chưa phân loại khi ticket chưa có loại yêu cầu", () => {
    expect(renderTicketTypeValue()).toBe("Chưa phân loại");
  });

  it("hiển thị nhãn severity thay cho ID và giữ đúng format người gửi, mô tả", () => {
    const renderer = create(<TicketDetailSummary ticket={{
      ...createTicket(),
      requesterName: "Nguyễn Văn B",
      severityId: 26,
      severityCode: "SVRT-04",
      description: "Dear CTIN,&#160;Hiện đang lỗi&#58; card<br/>Best Regards",
    }} />);
    const severityLabel = renderer.root.findAllByType("dt")
      .find((node) => node.children.join("") === "Mức độ nghiêm trọng");
    const requesterLabel = renderer.root.findAllByType("dt")
      .find((node) => node.children.join("") === "Người yêu cầu");
    const description = renderer.root.findByProps({ className: "descriptionText" });

    expect(severityLabel?.parent?.findByType("dd").children.join("")).toBe("Nghiêm trọng");
    expect(requesterLabel?.parent?.findByType("dd").children.join("")).toBe("Nguyễn Văn B (minhnv@ctin.vn)");
    expect(description.children.join("")).toBe("Dear CTIN, Hiện đang lỗi: card\nBest Regards");
    expect(JSON.stringify(renderer.toJSON())).not.toContain("Mức 26");
  });

  it("chuẩn hóa severity của SN ngoài phạm vi thành Out of scope", () => {
    const renderer = create(<TicketDetailSummary ticket={{
      ...createTicket(),
      scopeResolutionState: "OutOfScope",
      severityId: 15,
      severityCode: "SVRT-04",
    }} />);
    const severityLabel = renderer.root.findAllByType("dt")
      .find((node) => node.children.join("") === "Mức độ nghiêm trọng");

    expect(severityLabel?.parent?.findByType("dd").children.join("")).toBe("Out of scope");
  });

  it.each([
    ["New", "Mới"],
    ["PendingCustomer", "Chờ khách hàng"],
  ])("hiển thị trạng thái %s bằng tên tiếng Việt thống nhất", (status, expected) => {
    expect(renderHeaderStatus(status)).toBe(expected);
  });

  it("hiển thị trạng thái mốc SLA bằng nhãn tiếng Việt chuẩn", () => {
    const dueAt = new Date("2026-08-24T08:00:00.000Z");
    const renderer = create(<TicketDetailSummary ticket={{
      ...createTicket(),
      firstResponseAt: new Date("2026-08-24T09:00:00.000Z"),
      slaSnapshot: {
        state: "OnTrack",
        responseDueAt: dueAt,
        onsiteDueAt: dueAt,
      },
    }} />);
    const content = JSON.stringify(renderer.toJSON());

    expect(content).toContain("Đã quá hạn");
    expect(content).toContain("Đang đúng hạn");
    expect(content).toContain("Không áp dụng");
    expect(content).not.toContain("Breached");
    expect(content).not.toContain("OnTrack");
    expect(renderer.root.findAllByType("th").map((header) => header.children.join("")))
      .toContain("Mốc thời gian");
  });

  it("hiển thị chỉ những người phối hợp đang hoạt động", () => {
    const renderer = create(<TicketDetailSummary ticket={{
      ...createTicket(),
      assigneeEmail: "agent@ctin.vn",
      participants: [
        { id: 1, email: "agent@ctin.vn", role: "Assignee", isActive: true },
        { id: 2, email: "support.active@ctin.vn", role: "Collaborator", isActive: true },
        { id: 3, email: "support.inactive@ctin.vn", role: "Collaborator", isActive: false },
        { id: 4, email: "approver@ctin.vn", role: "Approver", isActive: true },
      ],
    }} />);
    const label = renderer.root.findAllByType("dt")
      .find((node) => node.children.join("") === "Người phối hợp");
    const value = label?.parent?.findByType("dd").children.join("") || "";

    expect(value).toBe("support.active@ctin.vn");
  });
});

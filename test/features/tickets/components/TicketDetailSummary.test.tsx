import * as React from "react";
import { create } from "react-test-renderer";

import { TicketDetailSummary } from "@features/tickets/components/TicketDetailSummary/TicketDetailSummary";
import type { ITicket } from "@features/tickets/models/ITicket";

jest.mock("@fluentui/react/lib/Icon", () => ({
  Icon: ({ iconName }: { iconName?: string }) => <span data-icon={iconName} />,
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
  afterEach(() => jest.restoreAllMocks());

  it("does not render the ticket summary under the ticket number", () => {
    const renderer = create(
      <TicketDetailSummary ticket={{ ...createTicket(), summary: "SUMMARY-REMOVED" }} />,
    );

    expect(JSON.stringify(renderer.toJSON())).not.toContain("SUMMARY-REMOVED");
  });

  it("hiển thị tên và số sê-ri từ snapshot của phiếu", () => {
    const renderer = create(<TicketDetailSummary ticket={{
      ...createTicket(),
      customerSnapshot: { id: 1, name: "Khách hàng CTIN" },
      projectSnapshot: { id: 2, name: "Dự án hỗ trợ" },
      deviceSnapshot: { id: 3, name: "Bộ định tuyến", serialNumber: "SN-001" },
    }} />);
    const values = renderer.root.findAllByType("dd").map((node) => node.children.join(""));

    expect(values).toContain("Khách hàng CTIN");
    expect(values).toContain("Dự án hỗ trợ");
    expect(values).toContain("Bộ định tuyến");
    expect(values).toContain("SN-001");
  });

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

  it("hiển thị Level của severity cho Ticket ngoài phạm vi", () => {
    const renderer = create(<TicketDetailSummary ticket={{
      ...createTicket(),
      scopeResolutionState: "OutOfScope",
      severityId: 15,
      severityCode: "SVRT-04",
      severityLevel: "15",
    }} />);
    const severityLabel = renderer.root.findAllByType("dt")
      .find((node) => node.children.join("") === "Mức độ nghiêm trọng");

    expect(severityLabel?.parent?.findByType("dd").children.join("")).toBe("15");
  });

  it("hiển thị Level thay cho mã severity nội bộ", () => {
    const renderer = create(<TicketDetailSummary ticket={{
      ...createTicket(),
      severityCode: "SVRT-15",
      severityLevel: "15",
    }} />);
    const severityLabel = renderer.root.findAllByType("dt")
      .find((node) => node.children.join("") === "Mức độ nghiêm trọng");

    expect(severityLabel?.parent?.findByType("dd").children.join("")).toBe("15");
  });

  it.each([
    ["New", "Mới"],
    ["PendingCustomer", "Chờ khách hàng"],
  ])("hiển thị trạng thái %s bằng tên tiếng Việt thống nhất", (status, expected) => {
    expect(renderHeaderStatus(status)).toBe(expected);
  });

  it("hiển thị trạng thái mốc SLA bằng nhãn tiếng Việt chuẩn", () => {
    jest.spyOn(Date, "now").mockReturnValue(new Date("2026-08-24T09:30:00.000Z").getTime());
    const dueAt = new Date("2026-08-24T08:00:00.000Z");
    const renderer = create(<TicketDetailSummary ticket={{
      ...createTicket(),
      firstResponseAt: new Date("2026-08-24T09:00:00.000Z"),
      slaSnapshot: {
        state: "OnTrack",
        responseDueAt: dueAt,
        onsiteDueAt: new Date("2026-08-24T10:00:00.000Z"),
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
    const responseRow = renderer.root.findAllByType("tr")
      .find((row) => row.findAllByType("td")[0]?.children.join("") === "Tiếp nhận ban đầu");
    expect(responseRow?.findAllByType("td")[1].children.join(""))
      .toBe(dueAt.toLocaleString("vi-VN"));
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

  it("gắn đúng các biểu tượng hợp lệ cho từng mục thông tin tóm tắt", () => {
    const renderer = create(<TicketDetailSummary ticket={createTicket()} />);
    const items = renderer.root.findAllByProps({ className: "item" });

    const iconMap: Record<string, string | undefined> = {};
    items.forEach((item) => {
      const dt = item.findByType("dt").children.join("");
      const icon = item.findByType("span").props["data-icon"] as string | undefined;
      iconMap[dt] = icon;
    });

    expect(iconMap["Khách hàng"]).toBe("CityNext");
    expect(iconMap["Tên thiết bị"]).toBe("Devices3");
    expect(iconMap["Số serial"]).toBe("NumberField");
    expect(iconMap["Độ ưu tiên"]).toBe("Flag");
    expect(iconMap["Danh mục hỗ trợ"]).toBe("FolderOpen");
    expect(iconMap["Người xử lý"]).toBe("UserFollowed");
    expect(iconMap["Người yêu cầu"]).toBe("Contact");
    expect(iconMap["Dự án HTKT"]).toBe("ProjectDocument");
    expect(iconMap["Loại yêu cầu"]).toBe("Tag");
    expect(iconMap["Mức độ nghiêm trọng"]).toBe("Warning");
    expect(iconMap["Kênh tiếp nhận"]).toBe("Inbox");
    expect(iconMap["Người phối hợp"]).toBe("People");
    expect(iconMap["SLA"]).toBe("Clock");
  });
});

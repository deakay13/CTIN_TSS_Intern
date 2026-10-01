/** @jest-environment jsdom */
import * as fs from "fs";
import * as path from "path";
import * as React from "react";
import { create } from "react-test-renderer";

import { RmaStatusBar } from "@features/rma/components/RmaStatusBar";

describe("RMA list and detail workspace", () => {
  test("list exposes the required operational columns, mobile cards and page scroll table", () => {
    const source = fs.readFileSync(path.resolve(process.cwd(), "src/features/rma/components/RmaListPageContent.tsx"), "utf8");
    [
      'title: "ID"', 'title: "RMA/SR"', "Ticket", "Khách hàng / Dự án", "Người phụ trách", "Tên thiết bị",
      "Serial cũ", "Serial mới", "Kết quả", "Trạng thái", "Bước tiếp theo", "Số ngày mở", "Cập nhật",
    ].forEach((label) => expect(source).toContain(label));
    expect(source).not.toContain('title: "SR / RMA hãng"');
    expect(source).toContain("Chọn tất cả hồ sơ RMA đủ điều kiện trên trang");
    expect(source).toContain("Xác nhận gửi hãng");
    expect(source).toContain('scrollMode="page"');
    expect(source).toContain("mobileCards");
    expect(source).not.toContain("visibleCount}");
    expect(source).not.toContain("Đang lọc lịch sử RMA theo thiết bị");
  });

  test("detail includes all cards and non-leaking Communication states", () => {
    const source = fs.readFileSync(path.resolve(process.cwd(), "src/features/rma/components/RmaDetailPageContent.tsx"), "utf8");
    [
      "Thông tin hãng", "Ticket & SLA (chỉ đọc)", "Thiết bị", "Các mốc nghiệp vụ",
      "Ghi chú & bằng chứng", "Dòng thời gian", "Trao đổi với hãng",
    ].forEach((label) => expect(source).toContain(label));
    expect(source).toContain('communicationState === "loading"');
    expect(source).toContain('communicationState === "empty"');
    expect(source).toContain('communicationState === "forbidden"');
    expect(source).toContain('communicationState === "unavailable"');
    expect(source).toContain('communicationState === "available"');
    expect(source).not.toContain("emailContent");
    expect(source).not.toContain(".eml");
    expect(source).not.toContain("dangerouslySetInnerHTML");
    expect(source).toContain('data-testid="rma-sync-button"');
    expect(source).toContain("Thử đồng bộ RMA");
    expect(source).toContain("RMA_EVENT_LABELS");
  });

  test("correction form exposes the replacement fields before vendor RMA/SR", () => {
    const source = fs.readFileSync(path.resolve(process.cwd(), "src/features/rma/components/RmaActionDialogs.tsx"), "utf8");
    expect(source).toContain('label="SN mới"');
    expect(source).toContain('label="Tên thiết bị mới"');
    expect(source).toContain("!props.rmaCase.newDeviceId");
    expect(source.indexOf('label="SN mới"')).toBeLessThan(source.indexOf('label="Mã SR"'));
    expect(source.indexOf('label="Tên thiết bị mới"')).toBeLessThan(source.indexOf('label="Mã RMA"'));
  });

  test("repair status bar keeps installation verification before Closed", () => {
    const renderer = create(<RmaStatusBar source={{
      status: "GoodDeviceReceived", outcomeType: "Repair", rmaCreatedAt: "2026-08-20",
      submittedToVendorAt: "2026-08-21", vendorProcessingAt: "2026-08-22", goodDeviceReceivedAt: "2026-08-25",
    }} />);
    const text = renderer.root.findAllByType("span").map((node) => node.children.join("")).join("|");
    expect(text.indexOf("Đã lắp đặt/kiểm tra")).toBeLessThan(text.indexOf("Hoàn tất"));
  });
});


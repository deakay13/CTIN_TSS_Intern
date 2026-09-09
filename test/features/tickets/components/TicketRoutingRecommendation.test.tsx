import * as React from "react";
import { act, create } from "react-test-renderer";
import {
  TicketRoutingRecommendation,
  type ITicketRoutingRecommendationProps,
} from "@features/tickets/components/TicketForm/TicketRoutingRecommendation";
import type { ITicketRoutingPresentation } from "@features/tickets/viewmodels/ticketRoutingRecommendationPresentation";

jest.mock("@core/ui/buttons", () => ({
  ActionButton: (props: { label: string; onClick?: () => void }) =>
    React.createElement("button", { onClick: props.onClick, "data-action-label": props.label }, props.label),
}));

jest.mock("@fluentui/react", () => ({
  Icon: (props: { iconName?: string }) => React.createElement("i", { "data-icon-name": props.iconName }),
}));

describe("TicketRoutingRecommendation", () => {
  it("renders out-of-scope state with informative text and no disclosure", () => {
    const presentation: ITicketRoutingPresentation = {
      state: "out-of-scope",
      title: "Nhóm hỗ trợ đề xuất (ADM)",
      statusBadgeText: "Ngoài phạm vi",
      statusVariant: "neutral",
      explanation: "Phiếu ngoài phạm vi (chưa gắn Dự án), hệ thống không chạy điều phối tự động lúc tạo. Việc phân bổ nhóm sẽ thực hiện sau.",
      candidates: [],
      hasDisclosure: false,
      canRetry: false,
    };

    const renderer = create(React.createElement(TicketRoutingRecommendation, { presentation }));
    const json = JSON.stringify(renderer.toJSON());

    expect(json).toContain("Nhóm hỗ trợ đề xuất (ADM)");
    expect(json).toContain("Ngoài phạm vi");
    expect(json).toContain("Phiếu ngoài phạm vi (chưa gắn Dự án)");
    expect(renderer.root.findAllByType("details")).toHaveLength(0);
  });

  it("renders missing-input state naming the missing required fields", () => {
    const presentation: ITicketRoutingPresentation = {
      state: "missing-input",
      title: "Nhóm hỗ trợ đề xuất (ADM)",
      statusBadgeText: "Chưa đủ dữ liệu điều phối",
      statusVariant: "neutral",
      missingFields: ["Dự án", "Mức độ nghiêm trọng"],
      explanation: "Vui lòng chọn: Dự án, Mức độ nghiêm trọng để hệ thống xác định nhóm hỗ trợ đề xuất.",
      candidates: [],
      hasDisclosure: false,
      canRetry: false,
    };

    const renderer = create(React.createElement(TicketRoutingRecommendation, { presentation }));
    const json = JSON.stringify(renderer.toJSON());

    expect(json).toContain("Chưa đủ dữ liệu điều phối");
    expect(json).toContain("Vui lòng chọn: Dự án, Mức độ nghiêm trọng");
    expect(renderer.root.findAllByType("details")).toHaveLength(0);
  });

  it("renders loading state", () => {
    const presentation: ITicketRoutingPresentation = {
      state: "loading",
      title: "Nhóm hỗ trợ đề xuất (ADM)",
      statusBadgeText: "Đang tính gợi ý ADM...",
      statusVariant: "info",
      explanation: "Hệ thống đang đối chiếu quy tắc tiếp nhận để tìm nhóm hỗ trợ phù hợp.",
      candidates: [],
      hasDisclosure: false,
      canRetry: false,
    };

    const renderer = create(React.createElement(TicketRoutingRecommendation, { presentation }));
    const json = JSON.stringify(renderer.toJSON());

    expect(json).toContain("Đang tính gợi ý ADM...");
    expect(json).toContain("Hệ thống đang đối chiếu quy tắc tiếp nhận");
  });

  it("renders missing-connection state", () => {
    const presentation: ITicketRoutingPresentation = {
      state: "missing-connection",
      title: "Nhóm hỗ trợ đề xuất (ADM)",
      statusBadgeText: "Chưa kết nối điều phối",
      statusVariant: "warning",
      explanation: "Chưa thể gợi ý nhóm tự động. Điều phối viên có thể phân bổ sau khi phiếu được tạo.",
      candidates: [],
      hasDisclosure: false,
      canRetry: false,
    };

    const renderer = create(React.createElement(TicketRoutingRecommendation, { presentation }));
    const json = JSON.stringify(renderer.toJSON());

    expect(json).toContain("Chưa kết nối điều phối");
    expect(json).toContain("Chưa thể gợi ý nhóm tự động. Điều phối viên có thể phân bổ sau khi phiếu được tạo.");
  });

  it("renders error state with retry action button and triggers callback on click", () => {
    const onRetry = jest.fn();
    const presentation: ITicketRoutingPresentation = {
      state: "error",
      title: "Nhóm hỗ trợ đề xuất (ADM)",
      statusBadgeText: "Lỗi tra cứu gợi ý",
      statusVariant: "error",
      explanation: "Không thể lấy gợi ý ADM: Lỗi máy chủ phản hồi 500",
      candidates: [],
      hasDisclosure: false,
      canRetry: true,
    };

    const renderer = create(
      React.createElement(TicketRoutingRecommendation, {
        presentation,
        onRetryRouting: onRetry,
      }),
    );
    const json = JSON.stringify(renderer.toJSON());

    expect(json).toContain("Lỗi tra cứu gợi ý");
    expect(json).toContain("Không thể lấy gợi ý ADM: Lỗi máy chủ phản hồi 500");

    const retryButton = renderer.root.findByProps({ "data-action-label": "Thử lại gợi ý" });
    expect(retryButton).toBeDefined();

    act(() => {
      retryButton.props.onClick();
    });

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it("renders no-match state", () => {
    const presentation: ITicketRoutingPresentation = {
      state: "no-match",
      title: "Nhóm hỗ trợ đề xuất (ADM)",
      statusBadgeText: "Không có nhóm phù hợp",
      statusVariant: "warning",
      explanation: "Không tìm thấy nhóm hỗ trợ nào phù hợp với phạm vi tiếp nhận của phiếu. Cần điều phối thủ công sau khi tạo phiếu.",
      candidates: [],
      hasDisclosure: false,
      canRetry: false,
    };

    const renderer = create(React.createElement(TicketRoutingRecommendation, { presentation }));
    const json = JSON.stringify(renderer.toJSON());

    expect(json).toContain("Không có nhóm phù hợp");
    expect(json).toContain("Không tìm thấy nhóm hỗ trợ nào phù hợp");
  });

  it("renders manual state with real conflict reason and candidate team", () => {
    const presentation: ITicketRoutingPresentation = {
      state: "manual",
      title: "Nhóm hỗ trợ đề xuất (ADM)",
      statusBadgeText: "Đội Mặc Định (TEAM-DEF)",
      statusVariant: "warning",
      explanation: "Không có tiêu chí cụ thể khớp. Đề xuất Đội Mặc Định để quản trị viên điều phối thủ công.",
      preliminaryNotice: "Đề xuất dựa trên quy tắc phạm vi tiếp nhận (ADM) và chưa kiểm tra chuyên môn nhân sự. Điều phối viên cần xác nhận nhóm và chọn người xử lý chính để hoàn tất phân công.",
      candidates: [
        {
          teamId: 99,
          teamCode: "TEAM-DEF",
          teamName: "Đội Mặc Định",
          highestPriority: 99,
          totalScore: 0,
          matchReasons: ["Quy tắc điều hướng mặc định (dự phòng)"],
          isRecommended: true,
        },
      ],
      hasDisclosure: true,
      canRetry: false,
    };

    const renderer = create(React.createElement(TicketRoutingRecommendation, { presentation }));
    const json = JSON.stringify(renderer.toJSON());

    expect(json).toContain("Đội Mặc Định (TEAM-DEF)");
    expect(json).toContain("Không có tiêu chí cụ thể khớp. Đề xuất Đội Mặc Định để quản trị viên điều phối thủ công.");
    expect(json).toContain("Đề xuất dựa trên quy tắc phạm vi tiếp nhận (ADM) và chưa kiểm tra chuyên môn nhân sự");

    const details = renderer.root.findByType("details");
    expect(details).toBeDefined();
    expect(renderer.root.findAllByProps({ "data-testid": "recommended-marker" })).toHaveLength(1);
  });

  it("renders suggested state with preliminary notice, collapsed disclosure, and recommended marker", () => {
    const presentation: ITicketRoutingPresentation = {
      state: "suggested",
      title: "Nhóm hỗ trợ đề xuất (ADM)",
      statusBadgeText: "Đội Mạng IP (TEAM-IP)",
      statusVariant: "success",
      explanation: "Nhóm hỗ trợ được đề xuất tự động theo quy tắc tiếp nhận.",
      preliminaryNotice: "Đề xuất dựa trên quy tắc phạm vi tiếp nhận (ADM) và chưa kiểm tra chuyên môn nhân sự. Điều phối viên cần xác nhận nhóm và chọn người xử lý chính để hoàn tất phân công.",
      candidates: [
        {
          teamId: 10,
          teamCode: "TEAM-IP",
          teamName: "Đội Mạng IP",
          highestPriority: 10,
          totalScore: 90,
          matchReasons: ["Khớp Dự án: PRJ-01", "Khớp Khách hàng: VNPT"],
          isRecommended: true,
        },
        {
          teamId: 11,
          teamCode: "TEAM-SYS",
          teamName: "Đội Hệ thống",
          highestPriority: 20,
          totalScore: 40,
          matchReasons: ["Khớp Khu vực: MIEN-BAC"],
          isRecommended: false,
        },
      ],
      hasDisclosure: true,
      canRetry: false,
    };

    const renderer = create(React.createElement(TicketRoutingRecommendation, { presentation }));
    const json = JSON.stringify(renderer.toJSON());

    // Check header and status
    expect(json).toContain("Đội Mạng IP (TEAM-IP)");

    // Check requirement 1: clear statement about preliminary nature & no capability check
    expect(json).toContain("Đề xuất dựa trên quy tắc phạm vi tiếp nhận (ADM) và chưa kiểm tra chuyên môn nhân sự");
    expect(json).toContain("Điều phối viên cần xác nhận nhóm và chọn người xử lý chính để hoàn tất phân công");
    expect(json).not.toContain("Có nhân sự đáp ứng chuyên môn");

    // Check requirement 2: initially collapsed disclosure
    const details = renderer.root.findByType("details");
    expect(details).toBeDefined();
    expect(details.props.open).toBeUndefined(); // collapsed by default

    const summary = renderer.root.findByType("summary");
    expect(summary.props.children).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: "span", props: { children: "Xem cách hệ thống chọn nhóm" } }),
      ]),
    );

    // Explanation of priority vs score (exact wording)
    expect(json).toContain("Số ưu tiên nhỏ hơn được xét trước; điểm là tham khảo và không quyết định thứ hạng độc lập.");

    // Check candidate titles are rendered as single unsplit text nodes
    const strongElements = renderer.root.findAllByType("strong");
    const strongTexts = strongElements.map((el) => el.props.children);
    expect(strongTexts).toContain("Đội Mạng IP (TEAM-IP)");
    expect(strongTexts).toContain("Đội Hệ thống (TEAM-SYS)");

    expect(json).toContain("Điểm tham khảo:");
    expect(json).toContain("Ưu tiên:");

    // Recommended marker only on suggested team
    const markers = renderer.root.findAllByProps({ "data-testid": "recommended-marker" });
    expect(markers).toHaveLength(1);
    expect(markers[0].props.children).toBe("Đề xuất");
  });

  it("renders conflict state showing candidate teams without a recommended winner", () => {
    const presentation: ITicketRoutingPresentation = {
      state: "conflict",
      title: "Nhóm hỗ trợ đề xuất (ADM)",
      statusBadgeText: "Phát hiện xung đột nhóm",
      statusVariant: "warning",
      explanation: "Phát hiện mâu thuẫn đồng hạng: Đội Alpha và Đội Beta có cùng độ ưu tiên (10). Vui lòng điều phối thủ công.",
      preliminaryNotice: "Đề xuất dựa trên quy tắc phạm vi tiếp nhận (ADM) và chưa kiểm tra chuyên môn nhân sự. Điều phối viên cần xác nhận nhóm và chọn người xử lý chính để hoàn tất phân công.",
      candidates: [
        {
          teamId: 1,
          teamCode: "ALPHA",
          teamName: "Đội Alpha",
          highestPriority: 10,
          totalScore: 80,
          matchReasons: ["Khớp Dự án"],
          isRecommended: false,
        },
        {
          teamId: 2,
          teamCode: "BETA",
          teamName: "Đội Beta",
          highestPriority: 10,
          totalScore: 80,
          matchReasons: ["Khớp Dự án"],
          isRecommended: false,
        },
      ],
      hasDisclosure: true,
      canRetry: false,
    };

    const renderer = create(React.createElement(TicketRoutingRecommendation, { presentation }));
    const json = JSON.stringify(renderer.toJSON());

    expect(json).toContain("Phát hiện xung đột nhóm");
    expect(json).toContain("Phát hiện mâu thuẫn đồng hạng");

    // In conflict, no recommended marker must be rendered
    const markers = renderer.root.findAllByProps({ "data-testid": "recommended-marker" });
    expect(markers).toHaveLength(0);

    // Both candidates displayed as unsplit titles
    const strongElements = renderer.root.findAllByType("strong");
    const strongTexts = strongElements.map((el) => el.props.children);
    expect(strongTexts).toContain("Đội Alpha (ALPHA)");
    expect(strongTexts).toContain("Đội Beta (BETA)");
  });
});

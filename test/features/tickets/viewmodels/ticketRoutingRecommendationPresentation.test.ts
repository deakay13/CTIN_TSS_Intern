import {
  deriveTicketRoutingPresentation,
} from "@features/tickets/viewmodels/ticketRoutingRecommendationPresentation";

describe("ticketRoutingRecommendationPresentation", () => {
  it("derives out-of-scope state when ticket scope is OutOfScope", () => {
    const result = deriveTicketRoutingPresentation({
      scopeResolutionState: "OutOfScope",
      hasCustomerSelection: true,
      customerCode: "CUST-01",
    });

    expect(result.state).toBe("out-of-scope");
    expect(result.statusBadgeText).toBe("Ngoài phạm vi");
    expect(result.statusVariant).toBe("neutral");
    expect(result.explanation).toContain("ngoài phạm vi (chưa gắn Dự án)");
    expect(result.explanation).toContain("không chạy điều phối tự động lúc tạo");
    expect(result.candidates).toHaveLength(0);
    expect(result.hasDisclosure).toBe(false);
    expect(result.canRetry).toBe(false);
  });

  it("derives error state with retry when routingError occurs", () => {
    const result = deriveTicketRoutingPresentation({
      routingError: "Mất kết nối máy chủ ADM",
      hasCustomerSelection: true,
      customerCode: "CUST-01",
      hasProjectSelection: true,
      projectCode: "PRJ-01",
      hasSeveritySelection: true,
      severityCode: "SEV-HIGH",
      slaPolicyCode: "SLA-GOLD",
    });

    expect(result.state).toBe("error");
    expect(result.statusBadgeText).toBe("Lỗi tra cứu gợi ý");
    expect(result.statusVariant).toBe("error");
    expect(result.explanation).toContain("Không thể lấy gợi ý ADM: Mất kết nối máy chủ ADM");
    expect(result.canRetry).toBe(true);
    expect(result.hasDisclosure).toBe(false);
  });

  it("derives loading state when isResolvingRouting is true", () => {
    const result = deriveTicketRoutingPresentation({
      isResolvingRouting: true,
      hasCustomerSelection: true,
      customerCode: "CUST-01",
      hasProjectSelection: true,
      projectCode: "PRJ-01",
      hasSeveritySelection: true,
      severityCode: "SEV-HIGH",
      slaPolicyCode: "SLA-GOLD",
    });

    expect(result.state).toBe("loading");
    expect(result.statusBadgeText).toBe("Đang tính gợi ý ADM...");
    expect(result.statusVariant).toBe("info");
    expect(result.explanation).toContain("Hệ thống đang đối chiếu quy tắc tiếp nhận");
    expect(result.hasDisclosure).toBe(false);
  });

  it("derives missing-connection state when routing resolver is not available", () => {
    const result = deriveTicketRoutingPresentation({
      hasRoutingResolver: false,
      hasCustomerSelection: true,
      customerCode: "CUST-01",
      hasProjectSelection: true,
      projectCode: "PRJ-01",
      hasSeveritySelection: true,
      severityCode: "SEV-HIGH",
      slaPolicyCode: "SLA-STD",
    });

    expect(result.state).toBe("missing-connection");
    expect(result.statusBadgeText).toBe("Chưa kết nối điều phối");
    expect(result.statusVariant).toBe("warning");
    expect(result.explanation).toContain("Chưa thể gợi ý nhóm tự động. Điều phối viên có thể phân bổ sau khi phiếu được tạo.");
    expect(result.hasDisclosure).toBe(false);
  });

  it("derives missing-input state and names the missing required form fields", () => {
    const result = deriveTicketRoutingPresentation({
      hasCustomerSelection: true,
      customerCode: "CUST-01",
      hasProjectSelection: false,
      hasSeveritySelection: false,
    });

    expect(result.state).toBe("missing-input");
    expect(result.statusBadgeText).toBe("Chưa đủ dữ liệu điều phối");
    expect(result.statusVariant).toBe("neutral");
    expect(result.missingFields).toEqual(["Dự án", "Mức độ nghiêm trọng"]);
    expect(result.explanation).toContain("Vui lòng chọn: Dự án, Mức độ nghiêm trọng");
    expect(result.candidates).toHaveLength(0);
    expect(result.hasDisclosure).toBe(false);
  });

  it("derives missing-input with catalog explanation when fields are selected but lack catalog codes", () => {
    const result = deriveTicketRoutingPresentation({
      hasCustomerSelection: true,
      customerCode: "CUST-01",
      hasProjectSelection: true,
      projectCode: undefined, // selected but no code in catalog
      hasSeveritySelection: true,
      severityCode: "SEV-01",
    });

    expect(result.state).toBe("missing-input");
    expect(result.statusBadgeText).toBe("Thiếu mã danh mục điều phối");
    expect(result.statusVariant).toBe("warning");
    expect(result.missingFields).toEqual(["Dự án"]);
    expect(result.explanation).toContain("Dữ liệu danh mục chưa có mã điều phối cho: Dự án");
    expect(result.candidates).toHaveLength(0);
  });

  it("derives loading state when SLA is resolving automatically", () => {
    const result = deriveTicketRoutingPresentation({
      hasCustomerSelection: true,
      customerCode: "CUST-01",
      hasProjectSelection: true,
      projectCode: "PRJ-01",
      hasSeveritySelection: true,
      severityCode: "SEV-01",
      isResolvingSla: true,
    });

    expect(result.state).toBe("loading");
    expect(result.statusBadgeText).toBe("Đang kiểm tra SLA...");
    expect(result.explanation).toContain("Đang kiểm tra SLA đã phát hành");
  });

  it("derives error state when SLA resolution encounters an error", () => {
    const result = deriveTicketRoutingPresentation({
      hasCustomerSelection: true,
      customerCode: "CUST-01",
      hasProjectSelection: true,
      projectCode: "PRJ-01",
      hasSeveritySelection: true,
      severityCode: "SEV-01",
      slaResolutionError: "Mất kết nối SharePoint SLA List",
    });

    expect(result.state).toBe("error");
    expect(result.statusBadgeText).toBe("Lỗi cấu hình SLA");
    expect(result.explanation).toContain("Không thể xác định SLA: Mất kết nối SharePoint SLA List");
  });

  it("derives neutral loading state when prerequisites are ready but routingRecommendation has not completed", () => {
    const result = deriveTicketRoutingPresentation({
      hasCustomerSelection: true,
      customerCode: "CUST-01",
      hasProjectSelection: true,
      projectCode: "PRJ-01",
      hasSeveritySelection: true,
      severityCode: "SEV-01",
      slaPolicyCode: "SLA-GOLD",
      // routingRecommendation not yet provided
    });

    expect(result.state).toBe("loading");
    expect(result.statusBadgeText).toBe("Đang tính gợi ý ADM...");
    expect(result.statusVariant).toBe("info");
  });

  it("derives no-match state when routing completes with no matching teams", () => {
    const result = deriveTicketRoutingPresentation({
      hasCustomerSelection: true,
      customerCode: "CUST-01",
      hasProjectSelection: true,
      projectCode: "PRJ-01",
      hasSeveritySelection: true,
      severityCode: "SEV-01",
      slaPolicyCode: "SLA-STD",
      routingRecommendation: {
        rankedTeams: [],
        isConflict: false,
        requiresManualDispatch: false,
      },
    });

    expect(result.state).toBe("no-match");
    expect(result.statusBadgeText).toBe("Không có nhóm phù hợp");
    expect(result.statusVariant).toBe("warning");
    expect(result.explanation).toContain("Không tìm thấy nhóm hỗ trợ nào phù hợp với phạm vi tiếp nhận");
    expect(result.candidates).toHaveLength(0);
    expect(result.hasDisclosure).toBe(false);
  });

  it("derives manual state retaining actual ADM conflictReason and suggested team", () => {
    const defaultTeam = {
      teamId: 7,
      teamCode: "TEAM-DEF",
      teamName: "Đội mặc định",
      totalScore: 0,
      highestPriority: 99,
      matchReasons: ["Quy tắc điều hướng mặc định (dự phòng)"],
    };

    const result = deriveTicketRoutingPresentation({
      hasCustomerSelection: true,
      customerCode: "CUST-01",
      hasProjectSelection: true,
      projectCode: "PRJ-01",
      hasSeveritySelection: true,
      severityCode: "SEV-01",
      slaPolicyCode: "SLA-STD",
      routingRecommendation: {
        suggestedTeam: defaultTeam,
        rankedTeams: [defaultTeam],
        isConflict: false,
        requiresManualDispatch: true,
        conflictReason: "Không có tiêu chí cụ thể khớp. Đề xuất Đội mặc định để điều phối thủ công.",
      },
    });

    expect(result.state).toBe("manual");
    expect(result.statusBadgeText).toBe("Đội mặc định (TEAM-DEF)");
    expect(result.statusVariant).toBe("warning");
    expect(result.explanation).toBe("Không có tiêu chí cụ thể khớp. Đề xuất Đội mặc định để điều phối thủ công.");
    expect(result.preliminaryNotice).toContain("chưa kiểm tra chuyên môn nhân sự");
    expect(result.preliminaryNotice).toContain("quy tắc phạm vi tiếp nhận (ADM)");
    expect(result.hasDisclosure).toBe(true);
    expect(result.candidates).toHaveLength(1);
    expect(result.candidates[0].isRecommended).toBe(true);
  });

  it("derives manual state without fabricated success when no suggestedTeam exists", () => {
    const result = deriveTicketRoutingPresentation({
      hasCustomerSelection: true,
      customerCode: "CUST-01",
      hasProjectSelection: true,
      projectCode: "PRJ-01",
      hasSeveritySelection: true,
      severityCode: "SEV-01",
      slaPolicyCode: "SLA-STD",
      routingRecommendation: {
        rankedTeams: [
          { teamId: 1, teamCode: "T1", teamName: "Nhóm 1", totalScore: 50, highestPriority: 10, matchReasons: [] },
        ],
        isConflict: false,
        requiresManualDispatch: true,
        conflictReason: "Yêu cầu quản trị viên chỉ định thủ công.",
      },
    });

    expect(result.state).toBe("manual");
    expect(result.statusBadgeText).toBe("Cần điều phối thủ công");
    expect(result.statusVariant).toBe("warning");
    expect(result.explanation).toBe("Yêu cầu quản trị viên chỉ định thủ công.");
  });

  it("derives conflict state preserving order without inventing a winner", () => {
    const teamA = {
      teamId: 1,
      teamCode: "TEAM-A",
      teamName: "Đội Alpha",
      totalScore: 80,
      highestPriority: 10,
      matchReasons: ["Khớp Dự án: PRJ-01"],
    };
    const teamB = {
      teamId: 2,
      teamCode: "TEAM-B",
      teamName: "Đội Beta",
      totalScore: 80,
      highestPriority: 10,
      matchReasons: ["Khớp Dự án: PRJ-01"],
    };

    const result = deriveTicketRoutingPresentation({
      hasCustomerSelection: true,
      customerCode: "CUST-01",
      hasProjectSelection: true,
      projectCode: "PRJ-01",
      hasSeveritySelection: true,
      severityCode: "SEV-01",
      slaPolicyCode: "SLA-STD",
      routingRecommendation: {
        rankedTeams: [teamA, teamB],
        isConflict: true,
        requiresManualDispatch: true,
        conflictReason: "Phát hiện mâu thuẫn đồng hạng giữa Đội Alpha và Đội Beta.",
      },
    });

    expect(result.state).toBe("conflict");
    expect(result.statusBadgeText).toBe("Phát hiện xung đột nhóm");
    expect(result.statusVariant).toBe("warning");
    expect(result.explanation).toBe("Phát hiện mâu thuẫn đồng hạng giữa Đội Alpha và Đội Beta.");
    expect(result.preliminaryNotice).toContain("chưa kiểm tra chuyên môn nhân sự");
    expect(result.hasDisclosure).toBe(true);
    expect(result.candidates).toHaveLength(2);
    // Order preserved exactly
    expect(result.candidates[0].teamCode).toBe("TEAM-A");
    expect(result.candidates[1].teamCode).toBe("TEAM-B");
    // In conflict, neither is marked recommended (no winner invented)
    expect(result.candidates[0].isRecommended).toBe(false);
    expect(result.candidates[1].isRecommended).toBe(false);
  });

  it("derives suggested state and limits candidates to at most 3 in ADM order", () => {
    const teams = [
      { teamId: 1, teamCode: "T1", teamName: "Nhóm Một", totalScore: 100, highestPriority: 5, matchReasons: ["Khớp Dự án"] },
      { teamId: 2, teamCode: "T2", teamName: "Nhóm Hai", totalScore: 80, highestPriority: 10, matchReasons: ["Khớp Khách hàng"] },
      { teamId: 3, teamCode: "T3", teamName: "Nhóm Ba", totalScore: 60, highestPriority: 20, matchReasons: ["Khớp Khu vực"] },
      { teamId: 4, teamCode: "T4", teamName: "Nhóm Bốn", totalScore: 40, highestPriority: 30, matchReasons: ["Khớp Mức độ"] },
      { teamId: 5, teamCode: "T5", teamName: "Nhóm Năm", totalScore: 20, highestPriority: 40, matchReasons: ["Khớp SLA"] },
    ];

    const result = deriveTicketRoutingPresentation({
      hasCustomerSelection: true,
      customerCode: "CUST-01",
      hasProjectSelection: true,
      projectCode: "PRJ-01",
      hasSeveritySelection: true,
      severityCode: "SEV-01",
      slaPolicyCode: "SLA-STD",
      routingRecommendation: {
        suggestedTeam: teams[0],
        rankedTeams: teams,
        isConflict: false,
        requiresManualDispatch: false,
      },
    });

    expect(result.state).toBe("suggested");
    expect(result.statusBadgeText).toBe("Nhóm Một (T1)");
    expect(result.statusVariant).toBe("success");
    expect(result.preliminaryNotice).toContain("chưa kiểm tra chuyên môn nhân sự");
    expect(result.candidates).toHaveLength(3);
    expect(result.candidates[0].teamCode).toBe("T1");
    expect(result.candidates[1].teamCode).toBe("T2");
    expect(result.candidates[2].teamCode).toBe("T3");
    expect(result.candidates[0].isRecommended).toBe(true);
    expect(result.candidates[1].isRecommended).toBe(false);
    expect(result.candidates[2].isRecommended).toBe(false);
  });

  it("derives neutral manual state when rankedTeams is nonempty but suggestedTeam is absent without flags", () => {
    const teams = [
      { teamId: 1, teamCode: "T1", teamName: "Nhóm Một", totalScore: 50, highestPriority: 10, matchReasons: ["Khớp Dự án"] },
    ];

    const result = deriveTicketRoutingPresentation({
      hasCustomerSelection: true,
      customerCode: "CUST-01",
      hasProjectSelection: true,
      projectCode: "PRJ-01",
      hasSeveritySelection: true,
      severityCode: "SEV-01",
      slaPolicyCode: "SLA-STD",
      routingRecommendation: {
        suggestedTeam: undefined,
        rankedTeams: teams,
        isConflict: false,
        requiresManualDispatch: false,
      },
    });

    expect(result.state).toBe("manual");
    expect(result.statusBadgeText).toBe("Cần điều phối thủ công");
    expect(result.statusVariant).toBe("warning");
    expect(result.explanation).toContain("Chưa xác định được nhóm đề xuất cụ thể");
    expect(result.candidates).toHaveLength(1);
    expect(result.candidates[0].isRecommended).toBe(false);
  });

  it("avoids double punctuation when slaResolutionError ends with a period", () => {
    const result = deriveTicketRoutingPresentation({
      hasCustomerSelection: true,
      customerCode: "CUST-01",
      hasProjectSelection: true,
      projectCode: "PRJ-01",
      hasSeveritySelection: true,
      severityCode: "SEV-01",
      slaResolutionError: "Mất kết nối cấu hình SLA.",
    });

    expect(result.explanation).not.toContain("..");
    expect(result.explanation).toContain("Không thể xác định SLA: Mất kết nối cấu hình SLA. Cần có cấu hình SLA hợp lệ");
  });
});

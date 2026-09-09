import type {
  ITicketRoutingRecommendation,
} from "../contracts/ITicketDependencyGateways";
import type { TicketScopeResolutionState, TicketScopeStatus } from "../contracts/ITicketContracts";

export type TicketRoutingStatusState =
  | "out-of-scope"
  | "missing-input"
  | "loading"
  | "missing-connection"
  | "error"
  | "conflict"
  | "no-match"
  | "manual"
  | "suggested";

export interface ITicketRoutingCandidateViewModel {
  readonly teamId: number;
  readonly teamCode?: string;
  readonly teamName?: string;
  readonly highestPriority: number;
  readonly totalScore: number;
  readonly matchReasons: readonly string[];
  readonly isRecommended: boolean;
}

export interface ITicketRoutingPresentation {
  readonly state: TicketRoutingStatusState;
  readonly title: string;
  readonly statusBadgeText: string;
  readonly statusVariant: "neutral" | "success" | "warning" | "error" | "info";
  readonly explanation: string;
  readonly preliminaryNotice?: string;
  readonly missingFields?: readonly string[];
  readonly candidates: readonly ITicketRoutingCandidateViewModel[];
  readonly hasDisclosure: boolean;
  readonly canRetry: boolean;
}

export interface IDeriveTicketRoutingPresentationInput {
  readonly scopeResolutionState?: TicketScopeResolutionState;
  readonly scopeStatus?: TicketScopeStatus;
  readonly hasRoutingResolver?: boolean;
  readonly hasCustomerSelection?: boolean;
  readonly customerCode?: string;
  readonly hasProjectSelection?: boolean;
  readonly projectCode?: string;
  readonly hasSeveritySelection?: boolean;
  readonly severityCode?: string;
  readonly isResolvingSla?: boolean;
  readonly slaResolutionError?: string;
  readonly slaNotConfigured?: boolean;
  readonly slaPolicyCode?: string;
  readonly isResolvingRouting?: boolean;
  readonly routingError?: string;
  readonly routingRecommendation?: ITicketRoutingRecommendation;
}

const PRELIMINARY_NOTICE_TEXT =
  "Đề xuất dựa trên quy tắc phạm vi tiếp nhận (ADM) và chưa kiểm tra chuyên môn nhân sự. Điều phối viên cần xác nhận nhóm và chọn người xử lý chính để hoàn tất phân công.";

const ROUTING_TITLE = "Nhóm hỗ trợ đề xuất (ADM)";

export function deriveTicketRoutingPresentation(
  input: IDeriveTicketRoutingPresentationInput,
): ITicketRoutingPresentation {
  const isOutOfScope =
    input.scopeResolutionState === "OutOfScope" || input.scopeStatus === "OutOfScope";

  if (isOutOfScope) {
    return {
      state: "out-of-scope",
      title: ROUTING_TITLE,
      statusBadgeText: "Ngoài phạm vi",
      statusVariant: "neutral",
      explanation:
        "Phiếu ngoài phạm vi (chưa gắn Dự án), hệ thống không chạy điều phối tự động lúc tạo. Việc phân bổ nhóm sẽ thực hiện sau.",
      candidates: [],
      hasDisclosure: false,
      canRetry: false,
    };
  }

  if (input.hasRoutingResolver === false) {
    return {
      state: "missing-connection",
      title: ROUTING_TITLE,
      statusBadgeText: "Chưa kết nối điều phối",
      statusVariant: "warning",
      explanation:
        "Chưa thể gợi ý nhóm tự động. Điều phối viên có thể phân bổ sau khi phiếu được tạo.",
      candidates: [],
      hasDisclosure: false,
      canRetry: false,
    };
  }

  if (input.routingError) {
    return {
      state: "error",
      title: ROUTING_TITLE,
      statusBadgeText: "Lỗi tra cứu gợi ý",
      statusVariant: "error",
      explanation: `Không thể lấy gợi ý ADM: ${input.routingError}`,
      candidates: [],
      hasDisclosure: false,
      canRetry: true,
    };
  }

  if (input.isResolvingRouting) {
    return {
      state: "loading",
      title: ROUTING_TITLE,
      statusBadgeText: "Đang tính gợi ý ADM...",
      statusVariant: "info",
      explanation: "Hệ thống đang đối chiếu quy tắc tiếp nhận để tìm nhóm hỗ trợ phù hợp.",
      candidates: [],
      hasDisclosure: false,
      canRetry: false,
    };
  }

  // Determine field selections
  const hasCust = Boolean(input.hasCustomerSelection);
  const hasProj = Boolean(input.hasProjectSelection);
  const hasSev = Boolean(input.hasSeveritySelection);

  const missingSelections: string[] = [];
  if (!hasCust) missingSelections.push("Khách hàng");
  if (!hasProj) missingSelections.push("Dự án");
  if (!hasSev) missingSelections.push("Mức độ nghiêm trọng");

  if (missingSelections.length > 0) {
    return {
      state: "missing-input",
      title: ROUTING_TITLE,
      statusBadgeText: "Chưa đủ dữ liệu điều phối",
      statusVariant: "neutral",
      missingFields: missingSelections,
      explanation: `Vui lòng chọn: ${missingSelections.join(", ")} để hệ thống xác định nhóm hỗ trợ đề xuất.`,
      candidates: [],
      hasDisclosure: false,
      canRetry: false,
    };
  }

  // If user selected fields, verify catalog codes are present
  const missingCatalogCodes: string[] = [];
  if (hasCust && !input.customerCode) missingCatalogCodes.push("Khách hàng");
  if (hasProj && !input.projectCode) missingCatalogCodes.push("Dự án");
  if (hasSev && !input.severityCode) missingCatalogCodes.push("Mức độ nghiêm trọng");

  if (missingCatalogCodes.length > 0) {
    return {
      state: "missing-input",
      title: ROUTING_TITLE,
      statusBadgeText: "Thiếu mã danh mục điều phối",
      statusVariant: "warning",
      missingFields: missingCatalogCodes,
      explanation: `Dữ liệu danh mục chưa có mã điều phối cho: ${missingCatalogCodes.join(", ")}. Không thể tự động xác định nhóm hỗ trợ.`,
      candidates: [],
      hasDisclosure: false,
      canRetry: false,
    };
  }

  // Account for SLA states
  if (input.isResolvingSla) {
    return {
      state: "loading",
      title: ROUTING_TITLE,
      statusBadgeText: "Đang kiểm tra SLA...",
      statusVariant: "info",
      explanation: "Đang kiểm tra SLA đã phát hành để xác định quy tắc điều phối nhóm.",
      candidates: [],
      hasDisclosure: false,
      canRetry: false,
    };
  }

  if (input.slaResolutionError) {
    const cleanError = input.slaResolutionError.replace(/\.+$/, "");
    return {
      state: "error",
      title: ROUTING_TITLE,
      statusBadgeText: "Lỗi cấu hình SLA",
      statusVariant: "error",
      explanation: `Không thể xác định SLA: ${cleanError}. Cần có cấu hình SLA hợp lệ để tính gợi ý nhóm hỗ trợ.`,
      candidates: [],
      hasDisclosure: false,
      canRetry: false,
    };
  }

  if (input.slaNotConfigured) {
    return {
      state: "missing-input",
      title: ROUTING_TITLE,
      statusBadgeText: "Chưa cấu hình SLA",
      statusVariant: "warning",
      explanation: "Dự án chưa cấu hình SLA đã phát hành cho mức độ nghiêm trọng đã chọn. Không thể tính gợi ý nhóm hỗ trợ.",
      candidates: [],
      hasDisclosure: false,
      canRetry: false,
    };
  }

  if (!input.slaPolicyCode) {
    return {
      state: "loading",
      title: ROUTING_TITLE,
      statusBadgeText: "Đang chờ thông tin SLA...",
      statusVariant: "info",
      explanation: "Đang chờ thông tin SLA đã phát hành để xác định nhóm hỗ trợ đề xuất.",
      candidates: [],
      hasDisclosure: false,
      canRetry: false,
    };
  }

  // Completed result check
  const rec = input.routingRecommendation;
  if (!rec) {
    return {
      state: "loading",
      title: ROUTING_TITLE,
      statusBadgeText: "Đang tính gợi ý ADM...",
      statusVariant: "info",
      explanation: "Hệ thống đang đối chiếu quy tắc tiếp nhận để tìm nhóm hỗ trợ phù hợp.",
      candidates: [],
      hasDisclosure: false,
      canRetry: false,
    };
  }

  const rawRanked = rec.rankedTeams || [];
  const top3 = rawRanked.slice(0, 3);
  const isConflict = Boolean(rec.isConflict);
  const suggested = rec.suggestedTeam;

  const candidates: ITicketRoutingCandidateViewModel[] = top3.map((team) => ({
    teamId: team.teamId,
    teamCode: team.teamCode,
    teamName: team.teamName,
    highestPriority: team.highestPriority,
    totalScore: team.totalScore,
    matchReasons: team.matchReasons || [],
    isRecommended:
      !isConflict &&
      Boolean(suggested) &&
      team.teamId === suggested?.teamId,
  }));

  if (isConflict) {
    return {
      state: "conflict",
      title: ROUTING_TITLE,
      statusBadgeText: "Phát hiện xung đột nhóm",
      statusVariant: "warning",
      explanation:
        rec.conflictReason ||
        "Phát hiện mâu thuẫn đồng hạng giữa các nhóm hỗ trợ có cùng độ ưu tiên. Vui lòng điều phối thủ công sau khi tạo phiếu.",
      preliminaryNotice: PRELIMINARY_NOTICE_TEXT,
      candidates,
      hasDisclosure: candidates.length > 0,
      canRetry: false,
    };
  }

  if (!suggested && candidates.length === 0) {
    return {
      state: "no-match",
      title: ROUTING_TITLE,
      statusBadgeText: "Không có nhóm phù hợp",
      statusVariant: "warning",
      explanation:
        rec.conflictReason ||
        "Không tìm thấy nhóm hỗ trợ nào phù hợp với phạm vi tiếp nhận của phiếu. Cần điều phối thủ công sau khi tạo phiếu.",
      candidates: [],
      hasDisclosure: false,
      canRetry: false,
    };
  }

  if (!suggested) {
    return {
      state: "manual",
      title: ROUTING_TITLE,
      statusBadgeText: "Cần điều phối thủ công",
      statusVariant: "warning",
      explanation:
        rec.conflictReason ||
        "Chưa xác định được nhóm đề xuất cụ thể từ danh sách phù hợp. Điều phối viên sẽ phân công nhóm xử lý sau khi tạo phiếu.",
      preliminaryNotice: PRELIMINARY_NOTICE_TEXT,
      candidates,
      hasDisclosure: candidates.length > 0,
      canRetry: false,
    };
  }

  if (rec.requiresManualDispatch) {
    const badgeText =
      suggested.teamName && suggested.teamCode
        ? `${suggested.teamName} (${suggested.teamCode})`
        : (suggested.teamName || suggested.teamCode || "Cần điều phối thủ công");

    return {
      state: "manual",
      title: ROUTING_TITLE,
      statusBadgeText: badgeText,
      statusVariant: "warning",
      explanation:
        rec.conflictReason ||
        "Quy tắc yêu cầu điều phối thủ công. Điều phối viên sẽ phân công nhóm xử lý sau khi tạo phiếu.",
      preliminaryNotice: PRELIMINARY_NOTICE_TEXT,
      candidates,
      hasDisclosure: candidates.length > 0,
      canRetry: false,
    };
  }

  const suggestedBadgeText =
    suggested.teamName && suggested.teamCode
      ? `${suggested.teamName} (${suggested.teamCode})`
      : (suggested.teamName || suggested.teamCode || "Nhóm đề xuất");

  return {
    state: "suggested",
    title: ROUTING_TITLE,
    statusBadgeText: suggestedBadgeText,
    statusVariant: "success",
    explanation: "Nhóm hỗ trợ được đề xuất tự động theo quy tắc tiếp nhận.",
    preliminaryNotice: PRELIMINARY_NOTICE_TEXT,
    candidates,
    hasDisclosure: candidates.length > 0,
    canRetry: false,
  };
}

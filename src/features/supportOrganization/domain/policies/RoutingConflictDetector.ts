import { ITeamMatchScore, ITeamRoutingResult } from '../models/RoutingContext';
import { SCOPE_TYPE_LABELS } from '../models/TeamScope';

export class RoutingConflictDetector {
  public static evaluateRoutingResult(rankedTeams: ITeamMatchScore[]): ITeamRoutingResult {
    if (!rankedTeams || rankedTeams.length === 0) {
      return {
        rankedTeams: [],
        isConflict: false,
        requiresManualDispatch: true,
        conflictReason: 'Không tìm thấy đội hỗ trợ nào phù hợp với các tiêu chí của phiếu yêu cầu.'
      };
    }

    const isDefaultFallback = rankedTeams.every(
      team =>
        team.matchedScopes.length > 0 &&
        team.matchedScopes.every(scope => scope.scopeType === 'Default')
    );

    if (isDefaultFallback) {
      const top1 = rankedTeams[0];
      const top2 = rankedTeams[1];

      if (top2 && top1.highestPriority === top2.highestPriority) {
        return {
          rankedTeams,
          isConflict: true,
          requiresManualDispatch: true,
          conflictReason: `Phát hiện mâu thuẫn giữa các Đội mặc định có cùng độ ưu tiên (${top1.highestPriority}). Vui lòng điều phối thủ công.`
        };
      }

      return {
        suggestedTeam: top1,
        rankedTeams,
        isConflict: false,
        requiresManualDispatch: true,
        conflictReason: 'Không có tiêu chí cụ thể khớp. Đề xuất Đội mặc định để điều phối thủ công.'
      };
    }

    const top1 = rankedTeams[0];
    const top2 = rankedTeams[1];
    const hasSamePrecedence = top1 && top2 &&
      (top1.precedenceRank !== undefined && top2.precedenceRank !== undefined
        ? top1.precedenceRank === top2.precedenceRank
        : top1.totalScore === top2.totalScore);

    if (
      rankedTeams.length >= 2 &&
      top1 && top2 &&
      top1.highestPriority === top2.highestPriority &&
      hasSamePrecedence
    ) {
      const scopeDescription = top1.effectiveScopeType
        ? `quy tắc ${SCOPE_TYPE_LABELS[top1.effectiveScopeType]}`
        : `mức độ phù hợp (${top1.totalScore}đ)`;
      return {
        rankedTeams,
        isConflict: true,
        requiresManualDispatch: true,
        conflictReason: `Phát hiện mâu thuẫn đồng hạng: Đội "${top1.teamName}" (${top1.teamCode}) và Đội "${top2.teamName}" (${top2.teamCode}) có cùng ${scopeDescription} và cùng độ ưu tiên (${top1.highestPriority}). Vui lòng điều phối thủ công.`
      };
    }

    return {
      suggestedTeam: rankedTeams[0],
      rankedTeams,
      isConflict: false,
      requiresManualDispatch: false
    };
  }
}

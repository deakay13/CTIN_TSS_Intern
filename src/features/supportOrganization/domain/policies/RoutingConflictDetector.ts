import { ITeamMatchScore, ITeamRoutingResult } from '../models/RoutingContext';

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

    if (
      rankedTeams.length >= 2 &&
      rankedTeams[0].totalScore === rankedTeams[1].totalScore &&
      rankedTeams[0].highestPriority === rankedTeams[1].highestPriority
    ) {
      const top1 = rankedTeams[0];
      const top2 = rankedTeams[1];
      return {
        rankedTeams,
        isConflict: true,
        requiresManualDispatch: true,
        conflictReason: `Phát hiện mâu thuẫn đồng hạng: Đội "${top1.teamName}" (${top1.teamCode}) và Đội "${top2.teamName}" (${top2.teamCode}) có cùng mức độ phù hợp (${top1.totalScore}đ) và cùng độ ưu tiên (${top1.highestPriority}). Vui lòng điều phối thủ công.`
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

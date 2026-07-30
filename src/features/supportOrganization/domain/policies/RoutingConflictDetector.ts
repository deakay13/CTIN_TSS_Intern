import { ITeamMatchScore, ITeamRoutingResult } from '../models/RoutingContext';

export class RoutingConflictDetector {
  public static evaluateRoutingResult(rankedTeams: ITeamMatchScore[]): ITeamRoutingResult {
    if (!rankedTeams || rankedTeams.length === 0) {
      return {
        rankedTeams: [],
        isConflict: false,
        requiresManualDispatch: true,
        conflictReason: 'Không tìm thấy Support Team nào phù hợp với các tiêu chí của Ticket.'
      };
    }

    if (rankedTeams.length === 1 && rankedTeams[0].totalScore <= 1) {
      return {
        suggestedTeam: rankedTeams[0],
        rankedTeams,
        isConflict: false,
        requiresManualDispatch: true,
        conflictReason: 'Không có tiêu chí cụ thể khớp. Đề xuất về Default Team để điều phối thủ công.'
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

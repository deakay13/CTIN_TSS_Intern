import { RoutingConflictDetector } from '../../../../../src/features/supportOrganization/domain/policies/RoutingConflictDetector';
import { ITeamMatchScore } from '../../../../../src/features/supportOrganization/domain/models/RoutingContext';

describe('RoutingConflictDetector', () => {
  it('should handle empty ranked teams list', () => {
    const rankedTeams: ITeamMatchScore[] = [];

    const result = RoutingConflictDetector.evaluateRoutingResult(rankedTeams);

    expect(result).toEqual({
      rankedTeams: [],
      isConflict: false,
      requiresManualDispatch: true,
      conflictReason: 'Không tìm thấy Support Team nào phù hợp với các tiêu chí của Ticket.'
    });
    expect(result.suggestedTeam).toBeUndefined();
  });

  it('should handle single default team fallback', () => {
    const rankedTeams: ITeamMatchScore[] = [
      {
        teamId: 'team-default',
        teamCode: 'TEAM_DEFAULT',
        teamName: 'Đội Điều Phối Mặc Định',
        totalScore: 1,
        highestPriority: 999,
        matchedScopes: [],
        matchReasons: ['Quy tắc điều hướng Mặc định (Default Fallback)']
      }
    ];

    const result = RoutingConflictDetector.evaluateRoutingResult(rankedTeams);

    expect(result).toEqual({
      suggestedTeam: rankedTeams[0],
      rankedTeams,
      isConflict: false,
      requiresManualDispatch: true,
      conflictReason: 'Không có tiêu chí cụ thể khớp. Đề xuất về Default Team để điều phối thủ công.'
    });
  });

  it('should detect tie conflict between top 1 and top 2 teams', () => {
    const rankedTeams: ITeamMatchScore[] = [
      {
        teamId: 'team-1',
        teamCode: 'TEAM_A',
        teamName: 'Đội Hỗ Trợ A',
        totalScore: 100,
        highestPriority: 10,
        matchedScopes: [],
        matchReasons: ['Khớp Dự án: P1']
      },
      {
        teamId: 'team-2',
        teamCode: 'TEAM_B',
        teamName: 'Đội Hỗ Trợ B',
        totalScore: 100,
        highestPriority: 10,
        matchedScopes: [],
        matchReasons: ['Khớp Dự án: P1']
      }
    ];

    const result = RoutingConflictDetector.evaluateRoutingResult(rankedTeams);

    expect(result).toEqual({
      rankedTeams,
      isConflict: true,
      requiresManualDispatch: true,
      conflictReason:
        'Phát hiện mâu thuẫn đồng hạng: Đội "Đội Hỗ Trợ A" (TEAM_A) và Đội "Đội Hỗ Trợ B" (TEAM_B) có cùng mức độ phù hợp (100đ) và cùng độ ưu tiên (10). Vui lòng điều phối thủ công.'
    });
    expect(result.suggestedTeam).toBeUndefined();
  });

  it('should return clear winner when top 1 has higher score or better priority', () => {
    const rankedTeams: ITeamMatchScore[] = [
      {
        teamId: 'team-1',
        teamCode: 'TEAM_A',
        teamName: 'Đội Hỗ Trợ A',
        totalScore: 150,
        highestPriority: 10,
        matchedScopes: [],
        matchReasons: ['Khớp Dự án: P1', 'Khớp Khu vực: R1']
      },
      {
        teamId: 'team-2',
        teamCode: 'TEAM_B',
        teamName: 'Đội Hỗ Trợ B',
        totalScore: 100,
        highestPriority: 10,
        matchedScopes: [],
        matchReasons: ['Khớp Dự án: P1']
      }
    ];

    const result = RoutingConflictDetector.evaluateRoutingResult(rankedTeams);

    expect(result).toEqual({
      suggestedTeam: rankedTeams[0],
      rankedTeams,
      isConflict: false,
      requiresManualDispatch: false
    });
    expect(result.conflictReason).toBeUndefined();
  });

  it('should return clear winner when top 1 has same score but strictly higher priority (lower number)', () => {
    const rankedTeams: ITeamMatchScore[] = [
      {
        teamId: 'team-1',
        teamCode: 'TEAM_A',
        teamName: 'Đội Hỗ Trợ A',
        totalScore: 100,
        highestPriority: 5,
        matchedScopes: [],
        matchReasons: ['Khớp Dự án: P1']
      },
      {
        teamId: 'team-2',
        teamCode: 'TEAM_B',
        teamName: 'Đội Hỗ Trợ B',
        totalScore: 100,
        highestPriority: 10,
        matchedScopes: [],
        matchReasons: ['Khớp Dự án: P1']
      }
    ];

    const result = RoutingConflictDetector.evaluateRoutingResult(rankedTeams);

    expect(result).toEqual({
      suggestedTeam: rankedTeams[0],
      rankedTeams,
      isConflict: false,
      requiresManualDispatch: false
    });
  });
});

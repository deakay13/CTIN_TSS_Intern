import { RoutingConflictDetector } from '../../../../../src/features/supportOrganization/domain/policies/RoutingConflictDetector';
import { ITeamMatchScore } from '../../../../../src/features/supportOrganization/domain/models/RoutingContext';
import { ITeamScope } from '../../../../../src/features/supportOrganization/domain/models/TeamScope';

const createScope = (teamId: string, scopeType: ITeamScope['scopeType'], priority: number): ITeamScope => ({
  id: `${teamId}-${scopeType}-${priority}`,
  teamId,
  teamCode: teamId.toUpperCase(),
  scopeType,
  priority,
  isActive: true
});

describe('RoutingConflictDetector', () => {
  it('should handle empty ranked teams list', () => {
    const rankedTeams: ITeamMatchScore[] = [];

    const result = RoutingConflictDetector.evaluateRoutingResult(rankedTeams);

    expect(result).toEqual({
      rankedTeams: [],
      isConflict: false,
      requiresManualDispatch: true,
      conflictReason: 'Không tìm thấy đội hỗ trợ nào phù hợp với các tiêu chí của phiếu yêu cầu.'
    });
    expect(result.suggestedTeam).toBeUndefined();
  });

  it('suggests a unique top Default but still requires manual confirmation', () => {
    const rankedTeams: ITeamMatchScore[] = [
      {
        teamId: 'team-default-primary',
        teamCode: 'TEAM_DEFAULT_PRIMARY',
        teamName: 'Đội Điều Phối Mặc Định Chính',
        totalScore: 0,
        highestPriority: 100,
        matchedScopes: [createScope('team-default-primary', 'Default', 100)],
        matchReasons: ['Quy tắc điều hướng mặc định (dự phòng)']
      },
      {
        teamId: 'team-default-secondary',
        teamCode: 'TEAM_DEFAULT_SECONDARY',
        teamName: 'Đội Điều Phối Mặc Định Phụ',
        totalScore: 0,
        highestPriority: 999,
        matchedScopes: [createScope('team-default-secondary', 'Default', 999)],
        matchReasons: ['Quy tắc điều hướng mặc định (dự phòng)']
      }
    ];

    const result = RoutingConflictDetector.evaluateRoutingResult(rankedTeams);

    expect(result).toEqual({
      suggestedTeam: rankedTeams[0],
      rankedTeams,
      isConflict: false,
      requiresManualDispatch: true,
      conflictReason: 'Không có tiêu chí cụ thể khớp. Đề xuất Đội mặc định để điều phối thủ công.'
    });
  });

  it('returns conflict when top Default priorities are equal', () => {
    const rankedTeams: ITeamMatchScore[] = [
      {
        teamId: 'team-default-a',
        teamCode: 'TEAM_DEFAULT_A',
        teamName: 'Đội Điều Phối Mặc Định A',
        totalScore: 0,
        highestPriority: 100,
        matchedScopes: [createScope('team-default-a', 'Default', 100)],
        matchReasons: ['Quy tắc điều hướng mặc định (dự phòng)']
      },
      {
        teamId: 'team-default-b',
        teamCode: 'TEAM_DEFAULT_B',
        teamName: 'Đội Điều Phối Mặc Định B',
        totalScore: 0,
        highestPriority: 100,
        matchedScopes: [createScope('team-default-b', 'Default', 100)],
        matchReasons: ['Quy tắc điều hướng mặc định (dự phòng)']
      }
    ];

    const result = RoutingConflictDetector.evaluateRoutingResult(rankedTeams);

    expect(result).toMatchObject({
      rankedTeams,
      isConflict: true,
      requiresManualDispatch: true,
      conflictReason:
        'Phát hiện mâu thuẫn giữa các Đội mặc định có cùng độ ưu tiên (100). Vui lòng điều phối thủ công.'
    });
    expect(result.suggestedTeam).toBeUndefined();
  });

  it('does not classify a zero-score non-Default fixture as fallback', () => {
    const rankedTeams: ITeamMatchScore[] = [
      {
        teamId: 'team-specific',
        teamCode: 'TEAM_SPECIFIC',
        teamName: 'Đội Hỗ Trợ Theo Dự Án',
        totalScore: 0,
        highestPriority: 100,
        matchedScopes: [createScope('team-specific', 'Project', 100)],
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

import { TeamScopeMatcher, ISupportTeamSimple } from '../../../../../src/features/supportOrganization/domain/policies/TeamScopeMatcher';
import { ITeamScope } from '../../../../../src/features/supportOrganization/domain/models/TeamScope';
import { ITicketRoutingContext } from '../../../../../src/features/supportOrganization/domain/models/RoutingContext';

describe('TeamScopeMatcher', () => {
  const mockTeams: ISupportTeamSimple[] = [
    { id: 'team-1', teamCode: 'TEAM_TSS_NORTH', teamName: 'Đội TSS Miền Bắc', isActive: true },
    { id: 'team-2', teamCode: 'TEAM_IPRAN', teamName: 'Đội Chuyên Gia IP/RAN', isActive: true },
    { id: 'team-3', teamCode: 'TEAM_DEFAULT', teamName: 'Đội Điều Phối Mặc Định', isActive: true },
    { id: 'team-inactive', teamCode: 'TEAM_INACTIVE', teamName: 'Đội Ngừng Hoạt Động', isActive: false }
  ];

  const mockScopes: ITeamScope[] = [
    { id: 's1', teamId: 'team-1', teamCode: 'TEAM_TSS_NORTH', scopeType: 'Project', scopeValueKey: 'PRJ_TSS', priority: 10, isActive: true },
    { id: 's2', teamId: 'team-1', teamCode: 'TEAM_TSS_NORTH', scopeType: 'Region', scopeValueKey: 'REG_NORTH', priority: 20, isActive: true },
    { id: 's3', teamId: 'team-2', teamCode: 'TEAM_IPRAN', scopeType: 'Technology', scopeValueKey: 'TECH_IPRAN', priority: 5, isActive: true },
    { id: 's4', teamId: 'team-3', teamCode: 'TEAM_DEFAULT', scopeType: 'Default', priority: 999, isActive: true },
    { id: 's5-inactive', teamId: 'team-1', teamCode: 'TEAM_TSS_NORTH', scopeType: 'Customer', scopeValueKey: 'CUST_VNPT', priority: 1, isActive: false },
    { id: 's6-inactive-team', teamId: 'team-inactive', teamCode: 'TEAM_INACTIVE', scopeType: 'Project', scopeValueKey: 'PRJ_TSS', priority: 1, isActive: true }
  ];

  it('should calculate specific-only weight scoring correctly (Project 100 > Customer 90 > Technology 70 > Region 50 > SLA 40 = Severity 40)', () => {
    const teams: ISupportTeamSimple[] = [
      { id: 't-project', teamCode: 'PRJ_TEAM', teamName: 'Project Team', isActive: true },
      { id: 't-customer', teamCode: 'CUST_TEAM', teamName: 'Customer Team', isActive: true },
      { id: 't-tech', teamCode: 'TECH_TEAM', teamName: 'Technology Team', isActive: true },
      { id: 't-region', teamCode: 'REG_TEAM', teamName: 'Region Team', isActive: true },
      { id: 't-sla', teamCode: 'SLA_TEAM', teamName: 'SLA Team', isActive: true },
      { id: 't-sev', teamCode: 'SEV_TEAM', teamName: 'Severity Team', isActive: true },
      { id: 't-def', teamCode: 'DEF_TEAM', teamName: 'Default Team', isActive: true }
    ];

    const scopes: ITeamScope[] = [
      { id: 'sc-prj', teamId: 't-project', teamCode: 'PRJ_TEAM', scopeType: 'Project', scopeValueKey: 'P1', priority: 1, isActive: true },
      { id: 'sc-cust', teamId: 't-customer', teamCode: 'CUST_TEAM', scopeType: 'Customer', scopeValueKey: 'C1', priority: 1, isActive: true },
      { id: 'sc-tech', teamId: 't-tech', teamCode: 'TECH_TEAM', scopeType: 'Technology', scopeValueKey: 'T1', priority: 1, isActive: true },
      { id: 'sc-reg', teamId: 't-region', teamCode: 'REG_TEAM', scopeType: 'Region', scopeValueKey: 'R1', priority: 1, isActive: true },
      { id: 'sc-sla', teamId: 't-sla', teamCode: 'SLA_TEAM', scopeType: 'SLA', scopeValueKey: 'S1', priority: 1, isActive: true },
      { id: 'sc-sev', teamId: 't-sev', teamCode: 'SEV_TEAM', scopeType: 'Severity', scopeValueKey: 'V1', priority: 1, isActive: true },
      { id: 'sc-def', teamId: 't-def', teamCode: 'DEF_TEAM', scopeType: 'Default', priority: 1, isActive: true }
    ];

    const context: ITicketRoutingContext = {
      projectKey: 'P1',
      customerKey: 'C1',
      technologyKey: 'T1',
      region: 'R1',
      slaKey: 'S1',
      severity: 'V1'
    };

    const results = TeamScopeMatcher.matchAndRankTeams(teams, scopes, context);

    expect(results).toHaveLength(6);
    expect(results[0]).toMatchObject({ teamCode: 'PRJ_TEAM', totalScore: 100 });
    expect(results[1]).toMatchObject({ teamCode: 'CUST_TEAM', totalScore: 90 });
    expect(results[2]).toMatchObject({ teamCode: 'TECH_TEAM', totalScore: 70 });
    expect(results[3]).toMatchObject({ teamCode: 'REG_TEAM', totalScore: 50 });
    expect(results[4]).toMatchObject({ teamCode: 'SEV_TEAM', totalScore: 40 });
    expect(results[5]).toMatchObject({ teamCode: 'SLA_TEAM', totalScore: 40 });
  });

  it('matches a legacy upper-case Region rule with the canonical catalog Region', () => {
    const teams: ISupportTeamSimple[] = [
      { id: 'north', teamCode: 'TEAM_NORTH', teamName: 'North Team', isActive: true },
    ];
    const scopes: ITeamScope[] = [
      { id: 'north-region', teamId: 'north', teamCode: 'TEAM_NORTH', scopeType: 'Region', scopeValueKey: 'MIỀN BẮC', priority: 40, isActive: true },
    ];

    const results = TeamScopeMatcher.matchAndRankTeams(teams, scopes, { region: 'Miền Bắc' });

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ teamCode: 'TEAM_NORTH', totalScore: 50 });
  });

  it('should aggregate multi-scope match scores for a single team', () => {
    const context: ITicketRoutingContext = {
      projectKey: 'PRJ_TSS',
      region: 'REG_NORTH',
      technologyKey: 'TECH_IPRAN'
    };

    const results = TeamScopeMatcher.matchAndRankTeams(mockTeams, mockScopes, context);

    // team-1 matches Project (100) + Region (50) = 150
    // team-2 matches Technology (70) and has a smaller effective priority (5).
    expect(results).toHaveLength(2);
    expect(results[0].teamCode).toBe('TEAM_IPRAN');
    expect(results[0].totalScore).toBe(70);

    expect(results[1].teamCode).toBe('TEAM_TSS_NORTH');
    expect(results[1].totalScore).toBe(150);
    expect(results[1].matchedScopes).toHaveLength(2);
    expect(results[1].matchReasons).toEqual([
      'Khớp Dự án: PRJ_TSS',
      'Khớp Khu vực: REG_NORTH'
    ]);
  });

  it('lets a smaller priority override scope-type weight', () => {
    const teams: ISupportTeamSimple[] = [
      { id: 'customer', teamCode: 'CUSTOMER_TEAM', teamName: 'Customer Team', isActive: true },
      { id: 'project', teamCode: 'PROJECT_TEAM', teamName: 'Project Team', isActive: true }
    ];
    const scopes: ITeamScope[] = [
      { id: 'customer-scope', teamId: 'customer', teamCode: 'CUSTOMER_TEAM', scopeType: 'Customer', scopeValueKey: 'C1', priority: 5, isActive: true },
      { id: 'project-scope', teamId: 'project', teamCode: 'PROJECT_TEAM', scopeType: 'Project', scopeValueKey: 'P1', priority: 10, isActive: true }
    ];

    const results = TeamScopeMatcher.matchAndRankTeams(teams, scopes, { projectKey: 'P1', customerKey: 'C1' });

    expect(results.map(result => result.teamCode)).toEqual(['CUSTOMER_TEAM', 'PROJECT_TEAM']);
    expect(results.map(result => result.totalScore)).toEqual([90, 100]);
  });

  it('uses score descending only after effective priority is equal', () => {
    const teams: ISupportTeamSimple[] = [
      { id: 'customer', teamCode: 'CUSTOMER_TEAM', teamName: 'Customer Team', isActive: true },
      { id: 'project', teamCode: 'PROJECT_TEAM', teamName: 'Project Team', isActive: true }
    ];
    const scopes: ITeamScope[] = [
      { id: 'customer-scope', teamId: 'customer', teamCode: 'CUSTOMER_TEAM', scopeType: 'Customer', scopeValueKey: 'C1', priority: 10, isActive: true },
      { id: 'project-scope', teamId: 'project', teamCode: 'PROJECT_TEAM', scopeType: 'Project', scopeValueKey: 'P1', priority: 10, isActive: true }
    ];

    const results = TeamScopeMatcher.matchAndRankTeams(teams, scopes, { projectKey: 'P1', customerKey: 'C1' });

    expect(results.map(result => result.teamCode)).toEqual(['PROJECT_TEAM', 'CUSTOMER_TEAM']);
  });

  it('does not include or score Default when any specific scope matches', () => {
    const teams: ISupportTeamSimple[] = [
      { id: 'team-a', teamCode: 'TEAM_A', teamName: 'Team A', isActive: true },
      { id: 'team-b', teamCode: 'TEAM_B', teamName: 'Team B', isActive: true }
    ];
    const scopes: ITeamScope[] = [
      { id: 'a-project', teamId: 'team-a', teamCode: 'TEAM_A', scopeType: 'Project', scopeValueKey: 'P1', priority: 10, isActive: true },
      { id: 'a-default', teamId: 'team-a', teamCode: 'TEAM_A', scopeType: 'Default', priority: 999, isActive: true },
      { id: 'b-project', teamId: 'team-b', teamCode: 'TEAM_B', scopeType: 'Project', scopeValueKey: 'P1', priority: 10, isActive: true }
    ];

    const results = TeamScopeMatcher.matchAndRankTeams(teams, scopes, { projectKey: 'P1' });

    expect(results).toHaveLength(2);
    expect(results.map(result => result.totalScore)).toEqual([100, 100]);
    expect(results[0].matchedScopes.map(scope => scope.scopeType)).toEqual(['Project']);
    expect(results[0].matchReasons).toEqual(['Khớp Dự án: P1']);
  });

  it('returns only active Default candidates when no specific scope matches', () => {
    const teams: ISupportTeamSimple[] = [
      { id: 'default-999', teamCode: 'DEFAULT_999', teamName: 'Default 999', isActive: true },
      { id: 'default-100', teamCode: 'DEFAULT_100', teamName: 'Default 100', isActive: true },
      { id: 'inactive-team', teamCode: 'INACTIVE_TEAM', teamName: 'Inactive', isActive: false }
    ];
    const scopes: ITeamScope[] = [
      { id: 'default-999', teamId: 'default-999', teamCode: 'DEFAULT_999', scopeType: 'Default', priority: 999, isActive: true },
      { id: 'default-100', teamId: 'default-100', teamCode: 'DEFAULT_100', scopeType: 'Default', priority: 100, isActive: true },
      { id: 'inactive-default', teamId: 'default-100', teamCode: 'DEFAULT_100', scopeType: 'Default', priority: 1, isActive: false },
      { id: 'inactive-team-default', teamId: 'inactive-team', teamCode: 'INACTIVE_TEAM', scopeType: 'Default', priority: 1, isActive: true }
    ];

    const results = TeamScopeMatcher.matchAndRankTeams(teams, scopes, { projectKey: 'NO_MATCH' });

    expect(results.map(result => result.teamCode)).toEqual(['DEFAULT_100', 'DEFAULT_999']);
    expect(results.map(result => result.totalScore)).toEqual([0, 0]);
    expect(results.every(result => result.matchedScopes.every(scope => scope.scopeType === 'Default'))).toBe(true);
    expect(results.every(result => result.matchReasons[0] === 'Quy tắc điều hướng mặc định (dự phòng)')).toBe(true);
  });

  it('assigns equal score 40 to SLA and Severity', () => {
    const teams: ISupportTeamSimple[] = [
      { id: 'sla', teamCode: 'SLA_TEAM', teamName: 'SLA Team', isActive: true },
      { id: 'severity', teamCode: 'SEVERITY_TEAM', teamName: 'Severity Team', isActive: true }
    ];
    const scopes: ITeamScope[] = [
      { id: 'sla-scope', teamId: 'sla', teamCode: 'SLA_TEAM', scopeType: 'SLA', scopeValueKey: 'S1', priority: 10, isActive: true },
      { id: 'severity-scope', teamId: 'severity', teamCode: 'SEVERITY_TEAM', scopeType: 'Severity', scopeValueKey: 'V1', priority: 10, isActive: true }
    ];

    const results = TeamScopeMatcher.matchAndRankTeams(teams, scopes, { slaKey: 'S1', severity: 'V1' });

    expect(results.map(result => result.totalScore)).toEqual([40, 40]);
  });

  it('should sort tie-breaker by highestPriority (smaller priority number ranks first)', () => {
    const teams: ISupportTeamSimple[] = [
      { id: 't-low-priority', teamCode: 'TEAM_LOW', teamName: 'Low Priority Team', isActive: true },
      { id: 't-high-priority', teamCode: 'TEAM_HIGH', teamName: 'High Priority Team', isActive: true }
    ];

    const scopes: ITeamScope[] = [
      { id: 's-low', teamId: 't-low-priority', teamCode: 'TEAM_LOW', scopeType: 'Project', scopeValueKey: 'PRJ_COMMON', priority: 50, isActive: true },
      { id: 's-high', teamId: 't-high-priority', teamCode: 'TEAM_HIGH', scopeType: 'Project', scopeValueKey: 'PRJ_COMMON', priority: 5, isActive: true }
    ];

    const context: ITicketRoutingContext = { projectKey: 'PRJ_COMMON' };

    const results = TeamScopeMatcher.matchAndRankTeams(teams, scopes, context);

    expect(results).toHaveLength(2);
    expect(results[0].totalScore).toBe(100);
    expect(results[1].totalScore).toBe(100);

    // TEAM_HIGH has priority 5, TEAM_LOW has priority 50 -> TEAM_HIGH comes first
    expect(results[0].teamCode).toBe('TEAM_HIGH');
    expect(results[0].highestPriority).toBe(5);
    expect(results[1].teamCode).toBe('TEAM_LOW');
    expect(results[1].highestPriority).toBe(50);
  });

  it('should filter out inactive teams and inactive scopes', () => {
    const context: ITicketRoutingContext = {
      projectKey: 'PRJ_TSS',
      customerKey: 'CUST_VNPT'
    };

    const results = TeamScopeMatcher.matchAndRankTeams(mockTeams, mockScopes, context);

    // team-inactive should not appear
    expect(results.find(r => r.teamCode === 'TEAM_INACTIVE')).toBeUndefined();

    // s5-inactive scope for CUST_VNPT is inactive, so customer score (90) should NOT be added to team-1
    const team1Result = results.find(r => r.teamCode === 'TEAM_TSS_NORTH');
    expect(team1Result).toBeDefined();
    expect(team1Result?.totalScore).toBe(100); // Only Project match, no customer match
  });

  it('matches a DomainRouting rule case-insensitively against the ticket Domain', () => {
    const teams: ISupportTeamSimple[] = [
      { id: 'team-infra', teamCode: 'TEAM_INFRA', teamName: 'Đội Hạ tầng', isActive: true },
    ];
    const scopes: ITeamScope[] = [
      { id: 'domain-routing', teamId: 'team-infra', teamCode: 'TEAM_INFRA', scopeType: 'DomainRouting', scopeValueKey: 'infra', priority: 45, isActive: true },
    ];

    const results = TeamScopeMatcher.matchAndRankTeams(teams, scopes, { domainKey: 'INFRA' });

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({ teamCode: 'TEAM_INFRA', totalScore: 55 });
    expect(results[0].matchReasons).toEqual(['Khớp Lĩnh vực: infra']);
  });

  it('never matches or ranks a legacy Domain rule even when the ticket Domain matches', () => {
    const teams: ISupportTeamSimple[] = [
      { id: 'team-legacy', teamCode: 'TEAM_LEGACY', teamName: 'Đội Cũ', isActive: true },
    ];
    const scopes: ITeamScope[] = [
      { id: 'legacy-domain', teamId: 'team-legacy', teamCode: 'TEAM_LEGACY', scopeType: 'Domain', scopeValueKey: 'INFRA', priority: 1, isActive: true },
    ];

    const results = TeamScopeMatcher.matchAndRankTeams(teams, scopes, { domainKey: 'INFRA' });

    expect(results).toHaveLength(0);
  });

  it('should return correct Vietnamese match reasons for all scope types', () => {
    const teams: ISupportTeamSimple[] = [
      { id: 't-all', teamCode: 'TEAM_ALL', teamName: 'Team All', isActive: true }
    ];

    const scopes: ITeamScope[] = [
      { id: '1', teamId: 't-all', teamCode: 'TEAM_ALL', scopeType: 'Project', scopeValueKey: 'P1', priority: 1, isActive: true },
      { id: '2', teamId: 't-all', teamCode: 'TEAM_ALL', scopeType: 'Customer', scopeValueKey: 'C1', priority: 1, isActive: true },
      { id: '3', teamId: 't-all', teamCode: 'TEAM_ALL', scopeType: 'Technology', scopeValueKey: 'T1', priority: 1, isActive: true },
      { id: '4', teamId: 't-all', teamCode: 'TEAM_ALL', scopeType: 'Region', scopeValueKey: 'R1', priority: 1, isActive: true },
      { id: '5', teamId: 't-all', teamCode: 'TEAM_ALL', scopeType: 'SLA', scopeValueKey: 'S1', priority: 1, isActive: true },
      { id: '6', teamId: 't-all', teamCode: 'TEAM_ALL', scopeType: 'Severity', scopeValueKey: 'V1', priority: 1, isActive: true },
      { id: '7', teamId: 't-all', teamCode: 'TEAM_ALL', scopeType: 'Default', priority: 999, isActive: true }
    ];

    const context: ITicketRoutingContext = {
      projectKey: 'P1',
      customerKey: 'C1',
      technologyKey: 'T1',
      region: 'R1',
      slaKey: 'S1',
      severity: 'V1'
    };

    const results = TeamScopeMatcher.matchAndRankTeams(teams, scopes, context);

    expect(results[0].matchReasons).toEqual([
      'Khớp Dự án: P1',
      'Khớp Khách hàng: C1',
      'Khớp Công nghệ: T1',
      'Khớp Khu vực: R1',
      'Khớp SLA: S1',
      'Khớp Mức độ nghiêm trọng: V1'
    ]);
  });
});

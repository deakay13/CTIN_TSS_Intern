import { TeamMemberRoutingPolicy } from '../../../../../src/features/supportOrganization/domain/policies/TeamMemberRoutingPolicy';
import type { IEmployeeCapabilitySnapshot } from '../../../../../src/features/supportOrganization/domain/models/EmployeeCapability';
import type { ISupportTeam } from '../../../../../src/features/supportOrganization/domain/models/SupportTeam';
import type { ITeamMember } from '../../../../../src/features/supportOrganization/domain/models/TeamMember';
import type { ITssEmployee } from '../../../../../src/features/supportOrganization/domain/models/TssEmployee';
import type { IResolvedTeamRoutingContext } from '../../../../../src/features/supportOrganization/domain/policies/TeamRoutingProfilePolicy';
import { TEAM_REGIONS, TEAM_MEMBER_ROLES, TSS_ROLES, normalizeTeamRegionKey } from '../../../../../src/features/supportOrganization/constants';

const team: ISupportTeam = {
  id: 'team-south',
  teamCode: 'TEAM_SOUTH',
  teamName: 'Nhóm Miền Nam',
  region: TEAM_REGIONS.SOUTH,
  status: 'Active',
  createdDate: '2026-01-01T00:00:00Z',
  modifiedDate: '2026-01-01T00:00:00Z',
};

const employees: ITssEmployee[] = [
  {
    id: '101', employeeId: 'NV-101', upn: 'minh@example.com', email: 'minh@example.com',
    displayName: 'Nguyễn Văn Minh', jobTitle: 'Engineer', departmentId: '1', departmentName: 'IT',
    isTssAllocated: true, tssRole: TSS_ROLES.SUPPORT_AGENT, status: 'Active', region: TEAM_REGIONS.SOUTH,
    createdDate: '2026-01-01', modifiedDate: '2026-01-01',
  },
  {
    id: '102', employeeId: 'NV-102', upn: 'an@example.com', email: 'an@example.com',
    displayName: 'Trần Văn An', jobTitle: 'Engineer', departmentId: '1', departmentName: 'IT',
    isTssAllocated: true, tssRole: TSS_ROLES.SUPPORT_AGENT, status: 'Active', region: TEAM_REGIONS.SOUTH,
    createdDate: '2026-01-01', modifiedDate: '2026-01-01',
  },
];

const members: ITeamMember[] = [
  { id: 'member-101', teamId: team.id, employeeId: 'NV-101', roleInTeam: TEAM_MEMBER_ROLES.MEMBER, status: 'Active', joinedDate: '2026-01-01' },
  { id: 'member-102', teamId: team.id, employeeId: 'NV-102', roleInTeam: TEAM_MEMBER_ROLES.MEMBER, status: 'Active', joinedDate: '2026-01-01' },
];

const snapshot: IEmployeeCapabilitySnapshot = {
  employees: [
    { id: 101, title: 'Nguyễn Văn Minh', employeeCode: 'NV-101', isActive: true },
    { id: 102, title: 'Trần Văn An', employeeCode: 'NV-102', isActive: true },
  ],
  domains: [{ id: 1, title: 'Hạ tầng', isActive: true }],
  specializations: [
    { id: 11, code: 'NET-DCN', title: 'Data Center Network', domainId: 1, isActive: true },
    { id: 12, code: 'SYS-OS', title: 'System/Server/OS', domainId: 1, isActive: true },
  ],
  projects: [],
  capabilities: [
    {
      id: 201, capabilityKey: 'EMP:101|SP:NET-DCN', employeeId: 101, employeeTitle: 'Nguyễn Văn Minh',
      specializationId: 11, specializationTitle: 'Data Center Network', specializationCode: 'NET-DCN',
      domainId: 1, domainTitle: 'Hạ tầng', region: TEAM_REGIONS.SOUTH, maxSupportLevel: 'L2',
      capabilityRole: 'Engineer', effectiveFrom: '2026-01-01', isActive: true,
    },
    {
      id: 202, capabilityKey: 'EMP:102|SP:SYS-OS', employeeId: 102, employeeTitle: 'Trần Văn An',
      specializationId: 12, specializationTitle: 'System/Server/OS', specializationCode: 'SYS-OS',
      domainId: 1, domainTitle: 'Hạ tầng', region: TEAM_REGIONS.SOUTH, maxSupportLevel: 'L2',
      capabilityRole: 'Engineer', effectiveFrom: '2026-01-01', isActive: true,
    },
  ],
};

const context: IResolvedTeamRoutingContext = {
  region: TEAM_REGIONS.SOUTH,
  domainId: 1,
  domainCode: 'INFRA',
  domainName: 'Hạ tầng',
  specializationId: 11,
  specializationCode: 'NET-DCN',
  specializationName: 'Data Center Network',
};

describe('TeamMemberRoutingPolicy', () => {
  it('accepts any active specialization in the Domain while retaining capability validity and region checks', () => {
    const domainOnly = { ...context, specializationId: undefined, specializationCode: undefined, specializationName: undefined };
    const result = TeamMemberRoutingPolicy.evaluate(team, members, employees, snapshot, domainOnly);
    expect(result.eligibleMemberCount).toBe(2);
    for (const invalid of [{ isActive: false }, { effectiveTo: '2025-01-01' }, { region: TEAM_REGIONS.NORTH }, { domainId: 99 }]) {
      const filtered = TeamMemberRoutingPolicy.evaluate(team, members, employees,
        { ...snapshot, capabilities: [snapshot.capabilities[0], { ...snapshot.capabilities[1], ...invalid }] }, domainOnly);
      expect(filtered.eligibleMemberCount).toBe(1);
      expect(filtered.eligibleMemberIds).toContain('minh@example.com');
      expect(filtered.eligibleMemberIds).not.toContain('an@example.com');
    }
  });
  it.each([
    ['All', ['NV-101', 'NV-102']],
    ['Toàn quốc', ['NV-101', 'NV-102']],
    ['Miền Bắc', ['NV-101', 'NV-102']],
    ['North', ['NV-101', 'NV-102']],
    ['Miền Nam', ['NV-102']],
    ['South', ['NV-102']],
  ])('keeps candidate capabilities consistent with resolved routing for region %s', (region, expectedEmployees) => {
    const coverageSnapshot: IEmployeeCapabilitySnapshot = {
      ...snapshot,
      capabilities: [
        { ...snapshot.capabilities[0], region: TEAM_REGIONS.NORTH },
        { ...snapshot.capabilities[0], id: 203, employeeId: 102, region: TEAM_REGIONS.ALL },
      ],
    };
    const candidates = TeamMemberRoutingPolicy.listAssignmentCandidates(team, members, employees, coverageSnapshot, { region: region as string });
    const decision = TeamMemberRoutingPolicy.evaluate(team, members, employees, coverageSnapshot, {
      ...context, region: normalizeTeamRegionKey(region as string)!,
    });
    expect(candidates.filter((candidate) => candidate.specializationIds.includes(11)).map((candidate) => candidate.employeeId).sort()).toEqual(expectedEmployees);
    expect(decision.eligibleMemberIds.map((identity) => identity.toUpperCase()).filter((identity) => identity.startsWith('NV-')).sort()).toEqual(expectedEmployees);
  });

  it('projects each active employee and only their effective specialization IDs for the ticket region', () => {
    const result = TeamMemberRoutingPolicy.listAssignmentCandidates(
      { ...team, region: TEAM_REGIONS.NORTH }, members, employees,
      { ...snapshot, capabilities: [snapshot.capabilities[0], { ...snapshot.capabilities[1], region: TEAM_REGIONS.NORTH }] },
      { region: TEAM_REGIONS.SOUTH },
    );
    expect(result).toEqual([
      expect.objectContaining({ email: 'minh@example.com', specializationIds: [11] }),
      expect.objectContaining({ email: 'an@example.com', specializationIds: [] }),
    ]);
    expect(TeamMemberRoutingPolicy.listAssignmentCandidates(
      { ...team, status: 'Inactive' }, members, employees, snapshot, {},
    )).toEqual([]);
  });
  beforeEach(() => { jest.useFakeTimers().setSystemTime(new Date('2026-09-05T00:00:00Z')); });
  afterEach(() => { jest.useRealTimers(); });

  it('candidate skills exclude expired, inactive and other-project capabilities without hiding manual members', () => {
    for (const overrides of [{ effectiveTo: '2025-01-01' }, { effectiveFrom: '2027-01-01' },
      { isActive: false }, { projectId: 99, projectCode: 'OTHER' }]) {
      const result = TeamMemberRoutingPolicy.listAssignmentCandidates(team, members, employees,
        { ...snapshot, capabilities: [{ ...snapshot.capabilities[0], ...overrides }] }, { projectKey: 'CURRENT' });
      expect(result).toHaveLength(2);
      expect(result.every((candidate) => candidate.specializationIds.length === 0)).toBe(true);
    }
    expect(TeamMemberRoutingPolicy.listAssignmentCandidates(team,
      members.map((member) => ({ ...member, status: 'Inactive' })), employees, snapshot, {})).toEqual([]);
    expect(TeamMemberRoutingPolicy.listAssignmentCandidates(team, members,
      employees.map((employee) => ({ ...employee, status: 'Inactive' })), snapshot, {})).toEqual([]);
  });

  it.each([101, 102])('does not combine skills and regions from separate capability records (owner %s)', (secondOwner) => {
    const result = TeamMemberRoutingPolicy.evaluate(team, members, employees, {
      ...snapshot,
      capabilities: [
        { ...snapshot.capabilities[0], region: TEAM_REGIONS.NORTH },
        { ...snapshot.capabilities[1], employeeId: secondOwner },
      ],
    }, context);
    expect(result.eligible).toBe(false);
    expect(result.eligibleMemberIds).toEqual([]);
  });

  it.each([
    { isActive: false },
    { effectiveFrom: '2027-01-01' },
    { effectiveTo: '2025-01-01' },
    { region: TEAM_REGIONS.NORTH },
  ])('rejects ineligible capability %p', (overrides) => {
    expect(TeamMemberRoutingPolicy.evaluate(team, members, employees, {
      ...snapshot, capabilities: [{ ...snapshot.capabilities[0], ...overrides }],
    }, context).eligible).toBe(false);
  });

  it('allows cross-region staff and nationwide capability, but never inactive members', () => {
    const northEmployees = employees.map((employee) => ({ ...employee, region: TEAM_REGIONS.NORTH }));
    const nationwide = { ...snapshot, capabilities: [{ ...snapshot.capabilities[0], region: TEAM_REGIONS.ALL }] };
    expect(TeamMemberRoutingPolicy.evaluate({ ...team, region: TEAM_REGIONS.NORTH }, members, northEmployees, nationwide, context).eligibleMemberIds)
      .toContain('nv-101');
    expect(TeamMemberRoutingPolicy.evaluate(team, members.map((member) => ({ ...member, status: 'Inactive' as const })), northEmployees, nationwide, context).eligible)
      .toBe(false);
  });
  it('returns only members with the exact Ticket specialization', () => {
    const result = TeamMemberRoutingPolicy.evaluate(team, members, employees, snapshot, context);

    expect(result.eligible).toBe(true);
    expect(result.eligibleMemberCount).toBe(1);
    expect(result.eligibleMemberIds).toEqual(expect.arrayContaining(['nv-101', 'minh@example.com']));
    expect(result.eligibleMemberIds).not.toContain('an@example.com');
  });

  it('rejects inactive or expired capabilities', () => {
    const result = TeamMemberRoutingPolicy.evaluate(team, members, employees, {
      ...snapshot,
      capabilities: snapshot.capabilities.map((capability) => ({ ...capability, isActive: false })),
    }, context);

    expect(result.eligible).toBe(false);
    expect(result.eligibleMemberCount).toBe(0);
  });

  it('matches a project-specific capability only for that Project and keeps a general capability reusable', () => {
    const projectSpecificSnapshot: IEmployeeCapabilitySnapshot = {
      ...snapshot,
      projects: [{ id: 401, code: 'PRJ-CRM', title: 'CRM', isActive: true }],
      capabilities: [
        {
          ...snapshot.capabilities[0],
          projectId: 401,
          projectCode: 'PRJ-CRM',
          projectTitle: 'CRM',
        },
        {
          ...snapshot.capabilities[1],
          specializationId: 11,
          specializationTitle: 'Data Center Network',
          specializationCode: 'NET-DCN',
          domainId: 1,
          domainTitle: 'Hạ tầng',
        },
      ],
    };

    const crmResult = TeamMemberRoutingPolicy.evaluate(team, members, employees, projectSpecificSnapshot, {
      ...context,
      projectKey: 'PRJ-CRM',
    });
    expect(crmResult.eligibleMemberCount).toBe(2);

    const otherProjectResult = TeamMemberRoutingPolicy.evaluate(team, members, employees, projectSpecificSnapshot, {
      ...context,
      projectKey: 'PRJ-OTHER',
    });
    expect(otherProjectResult.eligibleMemberCount).toBe(1);
  });
});

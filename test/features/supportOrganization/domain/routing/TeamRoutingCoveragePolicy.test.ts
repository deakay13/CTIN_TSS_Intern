import { TEAM_REGIONS, TEAM_MEMBER_ROLES } from '../../../../../src/features/supportOrganization/constants';
import { TeamRoutingCoveragePolicy } from '../../../../../src/features/supportOrganization/domain/policies/TeamRoutingCoveragePolicy';
import type { IEmployeeCapabilitySnapshot } from '../../../../../src/features/supportOrganization/domain/models/EmployeeCapability';
import type { ISupportTeam } from '../../../../../src/features/supportOrganization/domain/models/SupportTeam';
import type { ITeamMember } from '../../../../../src/features/supportOrganization/domain/models/TeamMember';
import type { ITssEmployee } from '../../../../../src/features/supportOrganization/domain/models/TssEmployee';

const team: ISupportTeam = {
  id: 'team-south',
  teamCode: 'TEAM_SOUTH',
  teamName: 'Nhóm hỗ trợ Miền Nam',
  region: TEAM_REGIONS.SOUTH,
  status: 'Active',
  createdDate: '2026-01-01T00:00:00Z',
  modifiedDate: '2026-01-01T00:00:00Z',
};

const employees: ITssEmployee[] = [
  {
    id: '101', employeeId: 'NV-101', upn: 'minh@example.com', displayName: 'Nguyễn Văn Minh',
    email: 'minh@example.com', jobTitle: 'Engineer', departmentId: 'IT', departmentName: 'IT',
    isTssAllocated: true, tssRole: 'SupportAgent', status: 'Active', region: TEAM_REGIONS.SOUTH,
    createdDate: '2026-01-01', modifiedDate: '2026-01-01',
  },
  {
    id: '102', employeeId: 'NV-102', upn: 'an@example.com', displayName: 'Trần Văn An',
    email: 'an@example.com', jobTitle: 'Engineer', departmentId: 'IT', departmentName: 'IT',
    isTssAllocated: true, tssRole: 'SupportAgent', status: 'Active', region: TEAM_REGIONS.SOUTH,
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
  domains: [
    { id: 1, title: 'Hạ tầng', isActive: true },
    { id: 2, title: 'Ứng dụng', isActive: true },
  ],
  specializations: [
    { id: 11, code: 'NET-DCN', title: 'Data Center Network', domainId: 1, isActive: true },
    { id: 12, code: 'APP-ERP', title: 'ERP', domainId: 2, isActive: true },
  ],
  projects: [{ id: 401, code: 'PRJ-CRM', title: 'CRM', isActive: true }],
  capabilities: [
    {
      id: 201, capabilityKey: 'EMP:101|SP:NET-DCN|PRJ:ALL', employeeId: 101,
      employeeTitle: 'Nguyễn Văn Minh', specializationId: 11,
      specializationTitle: 'Data Center Network', specializationCode: 'NET-DCN',
      domainId: 1, domainTitle: 'Hạ tầng', region: TEAM_REGIONS.SOUTH,
      maxSupportLevel: 'L2', capabilityRole: 'Engineer', effectiveFrom: '2026-01-01', isActive: true,
    },
    {
      id: 202, capabilityKey: 'EMP:102|SP:APP-ERP|PRJ:PRJ-CRM', employeeId: 102,
      employeeTitle: 'Trần Văn An', specializationId: 12,
      specializationTitle: 'ERP', specializationCode: 'APP-ERP',
      domainId: 2, domainTitle: 'Ứng dụng', projectId: 401,
      projectTitle: 'CRM', projectCode: 'PRJ-CRM', region: TEAM_REGIONS.SOUTH,
      maxSupportLevel: 'L2', capabilityRole: 'Engineer', effectiveFrom: '2026-01-01', isActive: true,
    },
  ],
};

describe('TeamRoutingCoveragePolicy', () => {
  it('preserves specialization-region pairs across regions without inventing cross products', () => {
    const coverage = TeamRoutingCoveragePolicy.build(team, members, employees, {
      ...snapshot,
      capabilities: snapshot.capabilities.map((capability, index) => ({
        ...capability,
        region: index === 0 ? TEAM_REGIONS.NORTH : TEAM_REGIONS.SOUTH,
      })),
    });
    expect(coverage.activeCapabilityCount).toBe(2);
    expect(coverage.specializations.map((row) => [row.code, row.region])).toEqual([
      ['APP-ERP', TEAM_REGIONS.SOUTH], ['NET-DCN', TEAM_REGIONS.NORTH],
    ]);
  });
  it('derives multiple Specializations across multiple Domains without a team Domain', () => {
    const coverage = TeamRoutingCoveragePolicy.build(team, members, employees, snapshot);

    expect(coverage).not.toHaveProperty('region');
    expect(coverage.activeMemberCount).toBe(2);
    expect(coverage.activeCapabilityCount).toBe(2);
    expect(coverage.specializations.map((item) => item.code)).toEqual(['APP-ERP', 'NET-DCN']);
    expect(coverage.specializations.find((item) => item.code === 'NET-DCN')).toMatchObject({
      appliesToAllProjects: true,
      projects: [],
    });
    expect(coverage.specializations.find((item) => item.code === 'APP-ERP')?.projects.map((item) => item.code))
      .toEqual(['PRJ-CRM']);
  });

  it('ignores inactive and expired capabilities', () => {
    const coverage = TeamRoutingCoveragePolicy.build(team, members, employees, {
      ...snapshot,
      capabilities: snapshot.capabilities.map((capability, index) => ({
        ...capability,
        isActive: index === 0,
        effectiveTo: index === 0 ? '2020-01-01' : undefined,
      })),
    });

    expect(coverage.activeMemberCount).toBe(0);
    expect(coverage.activeCapabilityCount).toBe(0);
    expect(coverage.specializations).toEqual([]);
  });
});

import { TeamMemberEligibilityPolicy } from '../../../../src/features/supportOrganization/domain/policies/TeamMemberEligibilityPolicy';
import type { IEmployeeCapabilitySnapshot } from '../../../../src/features/supportOrganization/domain/models/EmployeeCapability';
import type { ITssEmployee } from '../../../../src/features/supportOrganization/domain/models/TssEmployee';

const employee = (overrides: Partial<ITssEmployee> = {}): ITssEmployee => ({
  id: '101',
  employeeId: 'NV-101',
  upn: 'nv101@ctin.vn',
  displayName: 'Nguyễn Văn An',
  email: 'nv101@ctin.vn',
  jobTitle: 'Support Engineer',
  departmentId: 'NET',
  departmentName: 'Mạng',
  isTssAllocated: true,
  tssRole: 'SupportAgent',
  status: 'Active',
  region: 'Miền Nam',
  createdDate: '2026-01-01T00:00:00.000Z',
  modifiedDate: '2026-01-01T00:00:00.000Z',
  ...overrides,
});

const snapshot = (capabilityOverrides: Partial<IEmployeeCapabilitySnapshot['capabilities'][number]> = {}): IEmployeeCapabilitySnapshot => ({
  employees: [{ id: 101, title: 'Nguyễn Văn An', employeeCode: 'NV-101', isActive: true }],
  domains: [{ id: 1, title: 'Mạng máy tính', isActive: true }],
  specializations: [{ id: 11, code: 'ROUTING', title: 'Routing', domainId: 1, isActive: true }],
  projects: [],
  capabilities: [{
    id: 501,
    capabilityKey: 'EMP:101|SP:ROUTING|RG:Miền Nam|ROLE:Engineer|PRJ:ALL',
    employeeId: 101,
    employeeTitle: 'Nguyễn Văn An',
    specializationId: 11,
    specializationTitle: 'Routing',
    specializationCode: 'ROUTING',
    domainId: 1,
    domainTitle: 'Mạng máy tính',
    region: 'Miền Nam',
    maxSupportLevel: 'L2',
    capabilityRole: 'Engineer',
    effectiveFrom: '2026-01-01T00:00:00.000Z',
    isActive: true,
    ...capabilityOverrides,
  }],
});

describe('TeamMemberEligibilityPolicy', () => {
  it('accepts capabilities in any region when configuring a team without a region filter', () => {
    expect(TeamMemberEligibilityPolicy.isEligible(employee({ region: 'Miền Bắc' }), snapshot(), {
      requireCapability: true,
    })).toBe(true);
    expect(TeamMemberEligibilityPolicy.isEligible(employee(), snapshot({ isActive: false }), {
      requireCapability: true,
    })).toBe(false);
  });
  it('keeps active employees in the selected region when no taxonomy filter is selected', () => {
    expect(TeamMemberEligibilityPolicy.filterEmployees(
      [employee(), employee({ id: '102', employeeId: 'NV-102', displayName: 'Trần Thị Bình', region: 'Miền Bắc' })],
      snapshot(),
      { region: 'Miền Nam' },
    ).map((item) => item.employeeId)).toEqual(['NV-101']);
  });

  it('requires an active current capability that matches the domain and specialization', () => {
    expect(TeamMemberEligibilityPolicy.isEligible(employee(), snapshot(), {
      region: 'Miền Nam',
      domainId: 1,
      specializationId: 11,
    })).toBe(true);

    expect(TeamMemberEligibilityPolicy.isEligible(employee(), snapshot({ specializationId: 99 }), {
      region: 'Miền Nam',
      domainId: 1,
      specializationId: 11,
    })).toBe(false);
  });

  it('accepts a nationwide capability and excludes inactive or not-yet-effective capabilities', () => {
    expect(TeamMemberEligibilityPolicy.isEligible(employee(), snapshot({ region: 'Toàn quốc' }), {
      region: 'Miền Nam',
      specializationId: 11,
    })).toBe(true);

    expect(TeamMemberEligibilityPolicy.isEligible(employee(), snapshot({ isActive: false }), {
      region: 'Miền Nam',
      specializationId: 11,
    })).toBe(false);

    expect(TeamMemberEligibilityPolicy.isEligible(employee(), snapshot({ effectiveFrom: '2999-01-01T00:00:00.000Z' }), {
      region: 'Miền Nam',
      specializationId: 11,
    })).toBe(false);
  });

  it('returns the effective capability rows that match the selected scope', () => {
    expect(TeamMemberEligibilityPolicy.getMatchingCapabilities(
      employee(),
      snapshot(),
      { region: 'Miền Nam', domainId: 1, specializationId: 11 },
    ).map((item) => item.id)).toEqual([501]);

    expect(TeamMemberEligibilityPolicy.getMatchingCapabilities(
      employee(),
      snapshot({ region: 'Miền Bắc' }),
      { region: 'Miền Nam', specializationId: 11 },
    )).toEqual([]);
  });

  it('resolves capability ownership through employee code and Vietnamese title fallbacks', () => {
    const byEmployeeCode = employee({ id: 'không-phải-số', displayName: 'Tên khác' });
    expect(TeamMemberEligibilityPolicy.getMatchingCapabilities(
      byEmployeeCode,
      snapshot(),
      { region: 'Miền Nam' },
    )).toHaveLength(1);

    const byVietnameseTitle = employee({
      id: 'không-phải-số',
      employeeId: 'MÃ-KHÁC',
      displayName: 'Nguyễn Văn An',
    });
    expect(TeamMemberEligibilityPolicy.getMatchingCapabilities(
      byVietnameseTitle,
      snapshot(),
      { region: 'Miền Nam' },
    )).toHaveLength(1);
  });

  it('fails closed when the capability snapshot is required but unavailable', () => {
    expect(TeamMemberEligibilityPolicy.getMatchingCapabilities(
      employee(),
      undefined,
      { region: 'Miền Nam' },
    )).toEqual([]);
    expect(TeamMemberEligibilityPolicy.filterEmployees(
      [employee()],
      undefined,
      { region: 'Miền Nam', requireCapability: true },
    )).toEqual([]);
  });
});


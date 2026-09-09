import { EmployeeCapabilityPolicy as Policy } from '@features/supportOrganization/domain/policies/EmployeeCapabilityPolicy';

const snapshot: any = {
  capabilities: [], employees: [{ id: 1, title: 'Nguyễn Văn An', isActive: true }],
  domains: [{ id: 3, title: 'Hạ tầng', isActive: true }, { id: 4, title: 'Ứng dụng', isActive: true }],
  specializations: [{ id: 11, code: 'NET', title: 'Mạng', domainId: 3, isActive: true }],
  technologies: [{ id: 21, code: 'CISCO', title: 'Cisco', specializationId: 11, isActive: true }], projects: [],
};
const draft: any = { employeeId: 1, domainId: 3, region: 'Miền Bắc', maxSupportLevel: 'L1', effectiveFrom: '2020-01-01', isActive: true };

describe('Employee capability granularity', () => {
  it('accepts a Domain with no specialization or technology', () => {
    expect(Policy.validateReferenceLineage(snapshot, draft)).toMatchObject({ domain: { id: 3 }, specialization: undefined });
    expect(() => Policy.validateBatchChoiceValues({ ...draft, rows: [{ domainId: 3, maxSupportLevel: 'L1' }] })).not.toThrow();
  });
  it('requires a real active domain and exact specialization/technology lineage', () => {
    expect(() => Policy.validateReferenceLineage(snapshot, { ...draft, domainId: undefined })).toThrow();
    expect(() => Policy.validateReferenceLineage(snapshot, { ...draft, domainId: 4, specializationId: 11 })).toThrow();
    expect(() => Policy.validateReferenceLineage(snapshot, { ...draft, technologyId: 21 })).toThrow();
    expect(() => Policy.validateReferenceLineage(snapshot, { ...draft, specializationId: 11, technologyId: 999 })).toThrow();
    expect(Policy.validateReferenceLineage(snapshot, { ...draft, specializationId: 11, technologyId: 21 })).toMatchObject({ technology: { id: 21 } });
  });
  it('keeps legacy specialization keys and separates Domain and Technology identities', () => {
    const spec = { employeeId: 1, specializationCode: 'NET', region: 'Miền Bắc' } as any;
    expect(Policy.buildCapabilityKey(spec)).toBe('EMP:1|SP:NET|RG:Miền Bắc');
    expect(Policy.buildCapabilityKey({ ...spec, technologyId: 21 })).not.toBe(Policy.buildCapabilityKey(spec));
    expect(Policy.buildCapabilityKey({ employeeId: 1, domainId: 3, region: 'Miền Bắc' } as any)).toBe('EMP:1|DM:3|RG:Miền Bắc');
  });
  it('rejects duplicate exact scopes without treating Domain and its specialization as duplicates', () => {
    const domain = { domainId: 3, maxSupportLevel: 'L1' };
    expect(() => Policy.validateBatchChoiceValues({ ...draft, rows: [domain, domain] })).toThrow();
    expect(() => Policy.validateBatchChoiceValues({ ...draft, rows: [domain, { ...domain, specializationId: 11 }] })).not.toThrow();
  });
  it('infers the domain for old specialization-only callers', () => {
    expect(Policy.validateReferenceLineage(snapshot, { ...draft, domainId: undefined, specializationId: 11 })).toMatchObject({ domain: { id: 3 } });
  });
});

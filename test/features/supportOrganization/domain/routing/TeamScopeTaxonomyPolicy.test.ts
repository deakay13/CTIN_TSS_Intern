import { TeamScopeTaxonomyPolicy } from '../../../../../src/features/supportOrganization/domain/policies/TeamScopeTaxonomyPolicy';
import type { ITeamScopeTaxonomySnapshot } from '../../../../../src/features/supportOrganization/domain/models/TeamScopeReference';

const taxonomy: ITeamScopeTaxonomySnapshot = {
  domains: [
    { id: 1, key: 'INFRA', text: 'Hạ tầng' },
    { id: 2, key: 'APP', text: 'Ứng dụng' },
  ],
  specializations: [
    { id: 11, key: 'NET', text: 'Mạng', domainId: 1, domainCode: 'INFRA' },
    { id: 12, key: 'SEC', text: 'Bảo mật', domainId: 2, domainCode: 'APP' },
  ],
  technologies: [
    { id: 21, key: 'CISCO', text: 'Cisco', specializationId: 11, specializationCode: 'NET', domainCode: 'INFRA' },
    { id: 22, key: 'WAF', text: 'WAF', specializationId: 12, specializationCode: 'SEC', domainCode: 'APP' },
  ],
};

describe('TeamScopeTaxonomyPolicy', () => {
  describe('isTechnical', () => {
    it('recognizes Technology, Specialization and DomainRouting as the unified technical group', () => {
      expect(TeamScopeTaxonomyPolicy.isTechnical('Technology')).toBe(true);
      expect(TeamScopeTaxonomyPolicy.isTechnical('Specialization')).toBe(true);
      expect(TeamScopeTaxonomyPolicy.isTechnical('DomainRouting')).toBe(true);
    });

    it('excludes legacy Domain and non-technical scope types', () => {
      expect(TeamScopeTaxonomyPolicy.isTechnical('Domain')).toBe(false);
      expect(TeamScopeTaxonomyPolicy.isTechnical('Project')).toBe(false);
      expect(TeamScopeTaxonomyPolicy.isTechnical('Default')).toBe(false);
    });
  });

  describe('resolveSelection', () => {
    it('resolves a Domain-only selection to DomainRouting using the canonical taxonomy code', () => {
      expect(TeamScopeTaxonomyPolicy.resolveSelection(
        { domainKey: 'infra', specializationKey: '', technologyKey: '' }, taxonomy,
      )).toEqual({ scopeType: 'DomainRouting', scopeValueKey: 'INFRA' });
    });

    it('resolves a Domain+Specialization selection to Specialization', () => {
      expect(TeamScopeTaxonomyPolicy.resolveSelection(
        { domainKey: 'INFRA', specializationKey: 'net', technologyKey: '' }, taxonomy,
      )).toEqual({ scopeType: 'Specialization', scopeValueKey: 'NET' });
    });

    it('resolves a fully specified selection to Technology', () => {
      expect(TeamScopeTaxonomyPolicy.resolveSelection(
        { domainKey: 'INFRA', specializationKey: 'NET', technologyKey: 'cisco' }, taxonomy,
      )).toEqual({ scopeType: 'Technology', scopeValueKey: 'CISCO' });
    });

    it('throws when Domain is missing', () => {
      expect(() => TeamScopeTaxonomyPolicy.resolveSelection(
        { domainKey: '', specializationKey: '', technologyKey: '' }, taxonomy,
      )).toThrow('Vui lòng chọn Lĩnh vực');
    });

    it('throws when the Specialization does not belong to the selected Domain', () => {
      expect(() => TeamScopeTaxonomyPolicy.resolveSelection(
        { domainKey: 'INFRA', specializationKey: 'SEC', technologyKey: '' }, taxonomy,
      )).toThrow();
    });

    it('throws when Technology is selected without a Specialization', () => {
      expect(() => TeamScopeTaxonomyPolicy.resolveSelection(
        { domainKey: 'INFRA', specializationKey: '', technologyKey: 'CISCO' }, taxonomy,
      )).toThrow('Vui lòng chọn Chuyên môn');
    });

    it('throws when the Technology does not belong to the selected Specialization', () => {
      expect(() => TeamScopeTaxonomyPolicy.resolveSelection(
        { domainKey: 'INFRA', specializationKey: 'NET', technologyKey: 'WAF' }, taxonomy,
      )).toThrow();
    });

    it('throws when the Domain code is not active in the taxonomy', () => {
      expect(() => TeamScopeTaxonomyPolicy.resolveSelection(
        { domainKey: 'UNKNOWN', specializationKey: '', technologyKey: '' }, taxonomy,
      )).toThrow();
    });
  });

  describe('hydrateSelection', () => {
    it('restores a DomainRouting record to a Domain-only selection', () => {
      expect(TeamScopeTaxonomyPolicy.hydrateSelection(
        { scopeType: 'DomainRouting', scopeValueKey: 'INFRA' }, taxonomy,
      )).toEqual({ domainKey: 'INFRA', specializationKey: '', technologyKey: '' });
    });

    it('restores a Specialization record with its parent Domain', () => {
      expect(TeamScopeTaxonomyPolicy.hydrateSelection(
        { scopeType: 'Specialization', scopeValueKey: 'NET' }, taxonomy,
      )).toEqual({ domainKey: 'INFRA', specializationKey: 'NET', technologyKey: '' });
    });

    it('restores a Technology record with its full parent chain', () => {
      expect(TeamScopeTaxonomyPolicy.hydrateSelection(
        { scopeType: 'Technology', scopeValueKey: 'CISCO' }, taxonomy,
      )).toEqual({ domainKey: 'INFRA', specializationKey: 'NET', technologyKey: 'CISCO' });
    });

    it('rejects a stale/removed Technology value instead of falling back to a broader rule', () => {
      expect(() => TeamScopeTaxonomyPolicy.hydrateSelection(
        { scopeType: 'Technology', scopeValueKey: 'REMOVED-TECH' }, taxonomy,
      )).toThrow();
    });

    it('rejects a scope type outside the technical group', () => {
      expect(() => TeamScopeTaxonomyPolicy.hydrateSelection(
        { scopeType: 'Project', scopeValueKey: 'PRJ-01' }, taxonomy,
      )).toThrow('không thuộc nhóm');
    });
  });
});

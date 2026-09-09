import { TEAM_REGIONS } from '../../../../../src/features/supportOrganization/constants';
import { TeamRoutingProfilePolicy } from '../../../../../src/features/supportOrganization/domain/policies/TeamRoutingProfilePolicy';
import type { ISupportTeam } from '../../../../../src/features/supportOrganization/domain/models/SupportTeam';
import type { ITeamScopeTaxonomySnapshot } from '../../../../../src/features/supportOrganization/domain/models/TeamScopeReference';

const team: ISupportTeam = {
  id: 'team-south',
  teamCode: 'TEAM_SOUTH',
  teamName: 'Nhóm Miền Nam',
  region: TEAM_REGIONS.SOUTH,
  status: 'Active',
  createdDate: '2026-01-01T00:00:00Z',
  modifiedDate: '2026-01-01T00:00:00Z',
};

const taxonomy: ITeamScopeTaxonomySnapshot = {
  domains: [
    { id: 1, key: 'NET', text: 'Mạng máy tính' },
    { id: 2, key: 'APP', text: 'Ứng dụng' },
  ],
  specializations: [{
    id: 11,
    key: 'NET-DCN',
    text: 'Data Center Network',
    domainId: 1,
    domainCode: 'NET',
  }],
  technologies: [],
};

describe('TeamRoutingProfilePolicy', () => {
  it.each([TEAM_REGIONS.NORTH, TEAM_REGIONS.ALL, undefined])('ignores legacy Region %s but still rejects inactive teams', (region) => {
    const resolved = TeamRoutingProfilePolicy.resolveContext({
      region: TEAM_REGIONS.SOUTH, domainKey: 'NET', specializationKey: 'NET-DCN',
    }, taxonomy).value!;
    expect(TeamRoutingProfilePolicy.evaluate({ ...team, region }, [], taxonomy, resolved).eligible).toBe(true);
    expect(TeamRoutingProfilePolicy.evaluate({ ...team, region, status: 'Inactive' }, [], taxonomy, resolved).eligible).toBe(false);
  });
  it('resolves the Ticket Domain/Specialization lineage and preserves Project', () => {
    const result = TeamRoutingProfilePolicy.resolveContext({
      region: TEAM_REGIONS.SOUTH,
      projectKey: 'PRJ-CRM',
      domainKey: 'NET',
      specializationKey: 'NET-DCN',
    }, taxonomy);

    expect(result.value).toMatchObject({
      region: TEAM_REGIONS.SOUTH,
      projectKey: 'PRJ-CRM',
      domainId: 1,
      specializationId: 11,
    });
  });

  it('rejects a Ticket whose Specialization does not belong to the selected Domain', () => {
    const result = TeamRoutingProfilePolicy.resolveContext({
      region: TEAM_REGIONS.SOUTH,
      domainKey: 'APP',
      specializationKey: 'NET-DCN',
    }, taxonomy);

    expect(result.value).toBeUndefined();
    expect(result.error).toContain('không thuộc Lĩnh vực');
  });

  it('ignores legacy team Region; capability routing determines coverage', () => {
    const resolved = TeamRoutingProfilePolicy.resolveContext({
      region: TEAM_REGIONS.SOUTH,
      domainKey: 'NET',
      specializationKey: 'NET-DCN',
    }, taxonomy).value!;

    const decision = TeamRoutingProfilePolicy.evaluate(team, [], taxonomy, resolved);
    expect(decision.eligible).toBe(true);
    expect(decision.matchReasons.join(' ')).not.toContain('Lĩnh vực của Nhóm');
    expect(TeamRoutingProfilePolicy.evaluate(
      { ...team, region: TEAM_REGIONS.NORTH },
      [],
      taxonomy,
      resolved,
    ).eligible).toBe(true);
  });

  it('lets a nationwide team match a regional Ticket', () => {
    const resolved = TeamRoutingProfilePolicy.resolveContext({
      region: TEAM_REGIONS.SOUTH,
      domainKey: 'NET',
      specializationKey: 'NET-DCN',
    }, taxonomy).value!;

    expect(TeamRoutingProfilePolicy.evaluate(
      { ...team, region: TEAM_REGIONS.ALL },
      [],
      taxonomy,
      resolved,
    ).eligible).toBe(true);
  });

  describe('Task 5 Optional Specialization and Technology', () => {
    const techTaxonomy = {
      ...taxonomy,
      technologies: [{
        id: 111,
        key: 'CISCO',
        text: 'Cisco Routing',
        specializationId: 11,
        specializationCode: 'NET-DCN',
        domainCode: 'NET',
      }, {
        id: 112,
        key: 'ARUBA',
        text: 'Aruba Switching',
        specializationId: 11,
        specializationCode: 'NET-DCN',
        domainCode: 'NET',
      }, {
        id: 221,
        key: 'REACT',
        text: 'ReactJS',
        specializationId: 21,
        specializationCode: 'APP-WEB',
        domainCode: 'APP',
      }],
    };

    it('allows a domain-only context (no specialization, no technology)', () => {
      const result = TeamRoutingProfilePolicy.resolveContext({
        region: TEAM_REGIONS.SOUTH,
        domainKey: 'NET',
      }, techTaxonomy);

      expect(result.value).toMatchObject({
        region: TEAM_REGIONS.SOUTH,
        domainId: 1,
        domainCode: 'NET',
      });
      expect(result.value?.specializationId).toBeUndefined();
      expect(result.value?.technologyKey).toBeUndefined();
    });

    it('rejects a context with technology but no specialization', () => {
      const result = TeamRoutingProfilePolicy.resolveContext({
        region: TEAM_REGIONS.SOUTH,
        domainKey: 'NET',
        technologyKey: 'CISCO',
      }, techTaxonomy);

      expect(result.value).toBeUndefined();
      expect(result.error).toContain('Vui lòng chọn Chuyên môn trước khi chọn Công nghệ');
    });

    it('rejects a technology that does not belong to the selected domain', () => {
      const result2 = TeamRoutingProfilePolicy.resolveContext({
        region: TEAM_REGIONS.SOUTH,
        domainKey: 'NET',
        specializationKey: 'NET-DCN',
        technologyKey: 'REACT',
      }, techTaxonomy);

      expect(result2.value).toBeUndefined();
      expect(result2.error).toContain('không thuộc Lĩnh vực');
    });

    it('rejects a technology that does not belong to the selected specialization', () => {
      const wrongSpecTaxonomy = {
        ...techTaxonomy,
        specializations: [
          ...techTaxonomy.specializations,
          { id: 12, key: 'NET-SEC', text: 'Security', domainId: 1, domainCode: 'NET' }
        ]
      };
      const result = TeamRoutingProfilePolicy.resolveContext({
        region: TEAM_REGIONS.SOUTH,
        domainKey: 'NET',
        specializationKey: 'NET-SEC',
        technologyKey: 'CISCO',
      }, wrongSpecTaxonomy);

      expect(result.value).toBeUndefined();
      expect(result.error).toContain('không thuộc Chuyên môn');
    });

    it('resolves successfully with valid domain, specialization, and technology', () => {
      const result = TeamRoutingProfilePolicy.resolveContext({
        region: TEAM_REGIONS.SOUTH,
        domainKey: 'NET',
        specializationKey: 'NET-DCN',
        technologyKey: 'cisco',
      }, techTaxonomy);

      expect(result.value).toMatchObject({
        region: TEAM_REGIONS.SOUTH,
        domainId: 1,
        specializationId: 11,
        technologyKey: 'CISCO',
      });
    });
  });
});

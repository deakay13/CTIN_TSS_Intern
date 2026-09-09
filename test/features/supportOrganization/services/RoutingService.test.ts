import { RoutingService } from '../../../../src/features/supportOrganization/services/RoutingService';
import { MockTeamScopeRepository } from '../../../../src/features/supportOrganization/repositories/MockTeamScopeRepository';
import { SupportTeamRepositoryMock } from '../../../../src/features/supportOrganization/repositories/mocks/SupportTeamRepositoryMock';
import { ITeamScope } from '../../../../src/features/supportOrganization/domain/models/TeamScope';
import { ITicketRoutingContext } from '../../../../src/features/supportOrganization/domain/models/RoutingContext';
import type { IRoutingSuggestionProvider } from '../../../../src/features/supportOrganization/services/IRoutingSuggestionProvider';
import { TeamScopeReferenceService } from '../../../../src/features/supportOrganization/services/TeamScopeReferenceService';
import { MockTeamScopeReferenceRepository } from '../../../../src/features/supportOrganization/repositories/MockTeamScopeReferenceRepository';
import type { ITeamRoutingCapabilityGateway } from '../../../../src/features/supportOrganization/services/TeamRoutingCapabilityGateway';

const createCapabilityGateway = (teamRepo: SupportTeamRepositoryMock): ITeamRoutingCapabilityGateway => ({
  getSnapshot: async () => ({
    members: await teamRepo.getAllMembers(),
    employees: [{
      id: '2', employeeId: 'NV002', upn: 'lead.hn@ctin.vn', displayName: 'Trưởng nhóm Hà Nội',
      email: 'lead.hn@ctin.vn', jobTitle: 'Team Leader', departmentId: 'NET', departmentName: 'NET',
      isTssAllocated: true, tssRole: 'Manager' as any, status: 'Active', region: 'Miền Bắc',
      createdDate: '2026-01-01', modifiedDate: '2026-01-01',
    }],
    capabilitySnapshot: {
      employees: [{ id: 2, title: 'Trưởng nhóm Hà Nội', employeeCode: 'NV002', isActive: true }],
      domains: [{ id: 1, title: 'Hạ tầng', isActive: true }],
      specializations: [{ id: 11, code: 'SYS-SRV-OS', title: 'Hệ điều hành máy chủ', domainId: 1, isActive: true }],
      technologies: [],
      projects: [],
      capabilities: [{
        id: 1, capabilityKey: 'EMP:2|SP:SYS-SRV-OS', employeeId: 2,
        employeeTitle: 'Trưởng nhóm Hà Nội', specializationId: 11,
        specializationTitle: 'Hệ điều hành máy chủ', specializationCode: 'SYS-SRV-OS',
        domainId: 1, domainTitle: 'Hạ tầng', region: 'Miền Bắc', maxSupportLevel: 'L2',
        capabilityRole: 'Engineer', effectiveFrom: '2026-01-01', isActive: true,
      }],
    },
  }),
});

describe('RoutingService', () => {
  let scopeRepo: MockTeamScopeRepository;
  let teamRepo: SupportTeamRepositoryMock;
  let routingService: RoutingService;

  beforeEach(() => {
    scopeRepo = new MockTeamScopeRepository();
    teamRepo = new SupportTeamRepositoryMock();
    routingService = new RoutingService(scopeRepo, teamRepo);
  });

  it('returns active scopes for the ADM simulator', async () => {
    const activeScopes: ITeamScope[] = [{
      id: 'scope-project-1',
      teamId: 'team-1',
      teamCode: 'TEAM-NET-HN',
      scopeType: 'Project',
      scopeValueKey: 'PROJ-CRM',
      priority: 1,
      isActive: true,
    }];
    jest.spyOn(scopeRepo, 'getActiveTeamScopes').mockResolvedValueOnce(activeScopes);

    await expect(routingService.getActiveTeamScopes()).resolves.toEqual(activeScopes);
    expect(scopeRepo.getActiveTeamScopes).toHaveBeenCalledTimes(1);
  });

  describe('suggestTeamForTicket', () => {
    it('uses DomainRouting only after checking the member specialization, even at Priority 1', async () => {
      await scopeRepo.addScope({ teamId: 'team-net-hn', teamCode: 'TEAM_NET_HN',
        scopeType: 'DomainRouting', scopeValueKey: 'INFRA', priority: 1, isActive: true });
      const taxonomy = new TeamScopeReferenceService(new MockTeamScopeReferenceRepository());
      const context = { region: 'Miền Bắc', domainKey: 'INFRA', specializationKey: 'SYS-SRV-OS' };
      const data = await createCapabilityGateway(teamRepo).getSnapshot();
      const fullGateway: ITeamRoutingCapabilityGateway = { getSnapshot: async () => data };
      const eligible = await new RoutingService(scopeRepo, teamRepo, taxonomy, fullGateway).suggestTeamForTicket(context);
      expect(eligible.suggestedTeam?.matchedScopes).toEqual(expect.arrayContaining([
        expect.objectContaining({ scopeType: 'DomainRouting', priority: 1 }),
      ]));

      const domainOnlyGateway: ITeamRoutingCapabilityGateway = { getSnapshot: async () => ({
        ...data, capabilitySnapshot: { ...data.capabilitySnapshot,
          capabilities: data.capabilitySnapshot.capabilities.map((capability) => ({
            ...capability, specializationId: undefined, specializationCode: '', specializationTitle: '',
          })),
        },
      }) };
      const result = await new RoutingService(scopeRepo, teamRepo, taxonomy, domainOnlyGateway).suggestTeamForTicket(context);
      expect(result.suggestedTeam).toBeUndefined();
      expect(result.rankedTeams).toEqual([]);
      expect(result.requiresManualDispatch).toBe(true);
    });

    it('routes a South ticket to a legacy North team only when the actual member supports South', async () => {
      const data = await createCapabilityGateway(teamRepo).getSnapshot();
      const gateway: ITeamRoutingCapabilityGateway = { getSnapshot: async () => ({
        ...data,
        capabilitySnapshot: { ...data.capabilitySnapshot, capabilities: data.capabilitySnapshot.capabilities.map((capability) => ({
          ...capability, region: 'Miền Nam',
        })) },
      }) };
      const taxonomy = new TeamScopeReferenceService(new MockTeamScopeReferenceRepository());
      const context = { region: 'Miền Nam', domainKey: 'INFRA', specializationKey: 'SYS-SRV-OS' };
      const result = await new RoutingService(scopeRepo, teamRepo, taxonomy, gateway).suggestTeamForTicket(context);
      expect(result.suggestedTeam?.teamCode).toBe('TEAM_NET_HN');
      expect(result.suggestedTeam?.eligibleMemberIds).toContain('nv002');
      const noSouthCapability = await new RoutingService(scopeRepo, teamRepo, taxonomy, createCapabilityGateway(teamRepo))
        .suggestTeamForTicket(context);
      expect(noSouthCapability.suggestedTeam).toBeUndefined();
      expect(noSouthCapability.requiresManualDispatch).toBe(true);
    });
    it('exposes suggestion through the read-only provider contract', async () => {
      const provider: IRoutingSuggestionProvider = routingService;

      const result = await provider.suggestTeamForTicket({
        projectKey: 'NON_EXISTENT_PROJECT'
      });

      expect(result.requiresManualDispatch).toBe(true);
    });

    it('propagates repository errors without falling back to mock data', async () => {
      const repositoryError = new Error('SharePoint team load failed');
      jest.spyOn(teamRepo, 'getAllTeams').mockRejectedValueOnce(repositoryError);

      await expect(
        routingService.suggestTeamForTicket({ projectKey: 'PROJ-01' })
      ).rejects.toBe(repositoryError);
    });

    it('should suggest the best matching team for a ticket context', async () => {
      // team-net-hn exists in SupportTeamRepositoryMock with status: Active
      await scopeRepo.addScope({
        teamId: 'team-net-hn',
        teamCode: 'TEAM_NET_HN',
        scopeType: 'Region',
        scopeValueKey: 'North',
        priority: 10,
        isActive: true,
      });

      const context: ITicketRoutingContext = {
        region: 'North'
      };

      const result = await routingService.suggestTeamForTicket(context);

      expect(result.isConflict).toBe(false);
      expect(result.suggestedTeam).toBeDefined();
      expect(result.suggestedTeam?.teamCode).toBe('TEAM_NET_HN');
      expect(result.suggestedTeam?.totalScore).toBe(50); // Region score = 50
    });

    it('requires Ticket taxonomy and member capability in strict mode', async () => {
      const taxonomyService = new TeamScopeReferenceService(new MockTeamScopeReferenceRepository());
      const strictService = new RoutingService(scopeRepo, teamRepo, taxonomyService, createCapabilityGateway(teamRepo));
      await scopeRepo.addScope({
        teamId: 'team-net-hn',
        teamCode: 'TEAM_NET_HN',
        scopeType: 'Specialization',
        scopeValueKey: 'SYS-SRV-OS',
        priority: 40,
        isActive: true,
      });

      const result = await strictService.suggestTeamForTicket({
        region: 'Miền Bắc',
        domainKey: 'INFRA',
        specializationKey: 'SYS-SRV-OS',
      });

      expect(result.suggestedTeam?.teamCode).toBe('TEAM_NET_HN');
      expect(result.suggestedTeam?.matchReasons).toEqual(expect.arrayContaining([
        expect.stringContaining('ma trận năng lực'),
        expect.stringContaining('Cần thành viên có Chuyên môn: SYS-SRV-OS'),
      ]));
    });

    it('can suggest a team without a Domain scope when its members cover the Ticket', async () => {
      const taxonomyService = new TeamScopeReferenceService(new MockTeamScopeReferenceRepository());
      const strictService = new RoutingService(scopeRepo, teamRepo, taxonomyService, createCapabilityGateway(teamRepo));

      const result = await strictService.suggestTeamForTicket({
        region: 'Miền Bắc',
        domainKey: 'INFRA',
        specializationKey: 'SYS-SRV-OS',
      });

      expect(result.suggestedTeam?.teamCode).toBe('TEAM_NET_HN');
      expect(result.suggestedTeam?.matchedScopes.some((scope) => scope.scopeType === 'Domain')).toBe(false);
    });

    it('requires manual dispatch for an incomplete strict profile context', async () => {
      const taxonomyService = new TeamScopeReferenceService(new MockTeamScopeReferenceRepository());
      const strictService = new RoutingService(scopeRepo, teamRepo, taxonomyService);

      const result = await strictService.suggestTeamForTicket({ specializationKey: 'SYS-SRV-OS' });

      expect(result.suggestedTeam).toBeUndefined();
      expect(result.requiresManualDispatch).toBe(true);
      expect(result.conflictReason).toContain('Khu vực và Lĩnh vực');
    });

    it('should handle conflict detection when two active teams have identical match scores and priorities', async () => {
      // Add two teams with identical scope and priority
      const teamA = await teamRepo.addTeam({
        teamCode: 'TEAM_A',
        teamName: 'Đội A',
        region: 'North' as any,
        status: 'Active'
      });
      const teamB = await teamRepo.addTeam({
        teamCode: 'TEAM_B',
        teamName: 'Đội B',
        region: 'North' as any,
        status: 'Active'
      });

      await scopeRepo.addScope({
        teamId: teamA.id,
        teamCode: teamA.teamCode,
        scopeType: 'Project',
        scopeValueKey: 'PRJ_VIP',
        priority: 1,
        isActive: true
      });

      await scopeRepo.addScope({
        teamId: teamB.id,
        teamCode: teamB.teamCode,
        scopeType: 'Project',
        scopeValueKey: 'PRJ_VIP',
        priority: 1,
        isActive: true
      });

      const context: ITicketRoutingContext = {
        projectKey: 'PRJ_VIP'
      };

      const result = await routingService.suggestTeamForTicket(context);

      expect(result.isConflict).toBe(true);
      expect(result.requiresManualDispatch).toBe(true);
      expect(result.conflictReason).toContain('Phát hiện mâu thuẫn đồng hạng');
    });

    it('ranks a Customer scope with priority 5 ahead of a Project scope with priority 10', async () => {
      await scopeRepo.addScope({
        teamId: 'team-net-hn',
        teamCode: 'TEAM_NET_HN',
        scopeType: 'Project',
        scopeValueKey: 'PRJ-PRIORITY',
        priority: 10,
        isActive: true,
      });
      await scopeRepo.addScope({
        teamId: '2',
        teamCode: 'T002',
        scopeType: 'Customer',
        scopeValueKey: 'CUS-PRIORITY',
        priority: 5,
        isActive: true,
      });

      const result = await routingService.suggestTeamForTicket({
        projectKey: 'PRJ-PRIORITY',
        customerKey: 'CUS-PRIORITY',
      });

      expect(result.suggestedTeam?.teamCode).toBe('T002');
      expect(result.rankedTeams.map(team => team.teamCode)).toEqual([
        'T002',
        'TEAM_NET_HN',
      ]);
    });

    it('excludes Default scopes from ranked teams when a specific scope matches', async () => {
      await scopeRepo.addScope({
        teamId: 'team-net-hn',
        teamCode: 'TEAM_NET_HN',
        scopeType: 'Project',
        scopeValueKey: 'PRJ-SPECIFIC',
        priority: 10,
        isActive: true,
      });
      await scopeRepo.addScope({
        teamId: '2',
        teamCode: 'T002',
        scopeType: 'Default',
        priority: 1,
        isActive: true,
      });

      const result = await routingService.suggestTeamForTicket({ projectKey: 'PRJ-SPECIFIC' });

      expect(result.rankedTeams).toHaveLength(1);
      expect(result.rankedTeams[0].teamCode).toBe('TEAM_NET_HN');
      expect(result.rankedTeams[0].matchedScopes.every(scope => scope.scopeType !== 'Default')).toBe(true);
    });

    it('suggests the lower-priority Default team for manual dispatch when no specific scope matches', async () => {
      await scopeRepo.addScope({
        teamId: 'team-net-hn',
        teamCode: 'TEAM_NET_HN',
        scopeType: 'Default',
        priority: 100,
        isActive: true,
      });
      await scopeRepo.addScope({
        teamId: '2',
        teamCode: 'T002',
        scopeType: 'Default',
        priority: 999,
        isActive: true,
      });

      const result = await routingService.suggestTeamForTicket({ projectKey: 'PRJ-NO-MATCH' });

      expect(result.suggestedTeam?.teamCode).toBe('TEAM_NET_HN');
      expect(result.requiresManualDispatch).toBe(true);
      expect(result.isConflict).toBe(false);
    });

    it('requires manual dispatch when Default teams have the same priority', async () => {
      await scopeRepo.addScope({
        teamId: 'team-net-hn',
        teamCode: 'TEAM_NET_HN',
        scopeType: 'Default',
        priority: 100,
        isActive: true,
      });
      await scopeRepo.addScope({
        teamId: '2',
        teamCode: 'T002',
        scopeType: 'Default',
        priority: 100,
        isActive: true,
      });

      const result = await routingService.suggestTeamForTicket({ projectKey: 'PRJ-NO-MATCH' });

      expect(result.suggestedTeam).toBeUndefined();
      expect(result.isConflict).toBe(true);
      expect(result.requiresManualDispatch).toBe(true);
    });

    it('should require manual dispatch when no team matches ticket context', async () => {
      // Clear scopes
      const activeScopes = await scopeRepo.getActiveTeamScopes();
      for (const scope of activeScopes) {
        await scopeRepo.deleteScope(scope.id);
      }

      const context: ITicketRoutingContext = {
        projectKey: 'NON_EXISTENT_PROJECT'
      };

      const result = await routingService.suggestTeamForTicket(context);

      expect(result.suggestedTeam).toBeUndefined();
      expect(result.requiresManualDispatch).toBe(true);
      expect(result.conflictReason).toContain('Không tìm thấy đội hỗ trợ nào phù hợp');
    });
  });

  describe('getTeamScopes', () => {
    it('should retrieve all scopes for a specific teamId', async () => {
      const scopes = await routingService.getTeamScopes('1');
      expect(scopes.length).toBeGreaterThan(0);
      expect(scopes.every((s: ITeamScope) => s.teamId === '1')).toBe(true);
    });

    it('should return empty array if team has no scopes', async () => {
      const scopes = await routingService.getTeamScopes('non-existent-team');
      expect(scopes).toEqual([]);
    });
  });

  describe('addTeamScope', () => {
    it('should add a valid scope successfully when no conflict exists', async () => {
      const newScopeData: Omit<ITeamScope, 'id'> = {
        teamId: 'team-net-hn',
        teamCode: 'TEAM_NET_HN',
        scopeType: 'Project',
        scopeValueKey: 'PRJ_NEW',
        priority: 5,
        isActive: true
      };

      const added = await routingService.addTeamScope(newScopeData);

      expect(added.id).toBeDefined();
      expect(added.scopeValueKey).toBe('PRJ_NEW');

      const teamScopes = await routingService.getTeamScopes('team-net-hn');
      expect(teamScopes.some((s: ITeamScope) => s.id === added.id)).toBe(true);
    });

    it('should throw an error when attempting to add a scope that conflicts with another team', async () => {
      await scopeRepo.addScope({
        teamId: '1',
        teamCode: 'T001',
        scopeType: 'Region',
        scopeValueKey: 'North',
        priority: 10,
        isActive: true,
      });
      const conflictingScope: Omit<ITeamScope, 'id'> = {
        teamId: '2',
        teamCode: 'T002',
        scopeType: 'Region',
        scopeValueKey: 'North',
        priority: 10,
        isActive: true
      };

      await expect(routingService.addTeamScope(conflictingScope)).rejects.toThrow();
    });

    it.each([0, -1, 1.5, 1000])('rejects invalid add priority %s', async (priority) => {
      await expect(routingService.addTeamScope({
        teamId: 'team-net-hn',
        teamCode: 'TEAM_NET_HN',
        scopeType: 'Project',
        scopeValueKey: `P-${priority}`,
        priority,
        isActive: true,
      })).rejects.toThrow('Độ ưu tiên phải là số nguyên từ 1 đến 999.');
    });

    it('rejects writing a legacy Domain scope while allowing the new DomainRouting rule', async () => {
      const taxonomyService = new TeamScopeReferenceService(new MockTeamScopeReferenceRepository());
      const taxonomyRoutingService = new RoutingService(scopeRepo, teamRepo, taxonomyService);

      await expect(taxonomyRoutingService.addTeamScope({
        teamId: 'team-net-hn',
        teamCode: 'TEAM_NET_HN',
        scopeType: 'Domain',
        scopeValueKey: 'INFRA',
        priority: 35,
        isActive: true,
      })).rejects.toThrow('Không thể tạo hoặc cập nhật phạm vi Lĩnh vực');

      const added = await taxonomyRoutingService.addTeamScope({
        teamId: 'team-net-hn',
        teamCode: 'TEAM_NET_HN',
        scopeType: 'DomainRouting',
        scopeValueKey: ' infra ',
        priority: 45,
        isActive: true,
      });

      expect(added).toMatchObject({ scopeType: 'DomainRouting', scopeValueKey: 'INFRA' });
    });

    it('allows the same Technology/DomainRouting rule on two teams only when their Priority differs', async () => {
      const taxonomyService = new TeamScopeReferenceService(new MockTeamScopeReferenceRepository());
      const taxonomyRoutingService = new RoutingService(scopeRepo, teamRepo, taxonomyService);

      await taxonomyRoutingService.addTeamScope({
        teamId: 'team-net-hn',
        teamCode: 'TEAM_NET_HN',
        scopeType: 'DomainRouting',
        scopeValueKey: 'INFRA',
        priority: 45,
        isActive: true,
      });

      await expect(taxonomyRoutingService.addTeamScope({
        teamId: 'team-erp-hcm',
        teamCode: 'TEAM_ERP_HCM',
        scopeType: 'DomainRouting',
        scopeValueKey: 'INFRA',
        priority: 45,
        isActive: true,
      })).rejects.toThrow();

      await expect(taxonomyRoutingService.addTeamScope({
        teamId: 'team-erp-hcm',
        teamCode: 'TEAM_ERP_HCM',
        scopeType: 'DomainRouting',
        scopeValueKey: 'INFRA',
        priority: 50,
        isActive: true,
      })).resolves.toMatchObject({ scopeType: 'DomainRouting', scopeValueKey: 'INFRA', priority: 50 });
    });

    it('stores a canonical Specialization code only when it is active in the ADM taxonomy', async () => {
      const taxonomyService = new TeamScopeReferenceService(new MockTeamScopeReferenceRepository());
      const taxonomyRoutingService = new RoutingService(scopeRepo, teamRepo, taxonomyService);

      const added = await taxonomyRoutingService.addTeamScope({
        teamId: 'team-net-hn',
        teamCode: 'TEAM_NET_HN',
        scopeType: 'Specialization',
        scopeValueKey: ' sys-srv-os ',
        priority: 40,
        isActive: true,
      });

      expect(added.scopeValueKey).toBe('SYS-SRV-OS');
      await expect(taxonomyRoutingService.addTeamScope({
        teamId: 'team-net-hn',
        teamCode: 'TEAM_NET_HN',
        scopeType: 'Technology',
        scopeValueKey: 'not-active',
        priority: 30,
        isActive: true,
      })).rejects.toThrow('Công nghệ không tồn tại hoặc đã ngừng hoạt động.');
    });
  });

  describe('updateTeamScope', () => {
    it('should update an existing scope correctly', async () => {
      const updated = await routingService.updateTeamScope('scope-t001', {
        priority: 99,
        isActive: false
      });

      expect(updated.id).toBe('scope-t001');
      expect(updated.priority).toBe(99);
      expect(updated.isActive).toBe(false);
    });

    it('should throw error when updating non-existent scope', async () => {
      await expect(routingService.updateTeamScope('invalid-id', { priority: 1 })).rejects.toThrow();
    });

    it.each([0, -1, 1.5, 1000])('rejects invalid update priority %s', async (priority) => {
      await expect(routingService.updateTeamScope('scope-t001', { priority }))
        .rejects.toThrow('Độ ưu tiên phải là số nguyên từ 1 đến 999.');
    });

    it('passes the normalized Priority into the update conflict check so a differing Priority is allowed', async () => {
      const taxonomyService = new TeamScopeReferenceService(new MockTeamScopeReferenceRepository());
      const taxonomyRoutingService = new RoutingService(scopeRepo, teamRepo, taxonomyService);
      await taxonomyRoutingService.addTeamScope({
        teamId: 'team-net-hn',
        teamCode: 'TEAM_NET_HN',
        scopeType: 'Specialization',
        scopeValueKey: 'SYS-SRV-OS',
        priority: 40,
        isActive: true,
      });
      const editable = await taxonomyRoutingService.addTeamScope({
        teamId: 'team-erp-hcm',
        teamCode: 'TEAM_ERP_HCM',
        scopeType: 'Specialization',
        scopeValueKey: 'SYS-SRV-OS',
        priority: 41,
        isActive: true,
      });

      await expect(taxonomyRoutingService.updateTeamScope(editable.id, { priority: 41 }))
        .resolves.toMatchObject({ priority: 41 });

      await expect(taxonomyRoutingService.updateTeamScope(editable.id, { priority: 40 }))
        .rejects.toThrow();
    });

    it('validates the merged scope when changing an existing rule to Technology', async () => {
      const taxonomyService = new TeamScopeReferenceService(new MockTeamScopeReferenceRepository());
      const taxonomyRoutingService = new RoutingService(scopeRepo, teamRepo, taxonomyService);
      const created = await taxonomyRoutingService.addTeamScope({
        teamId: 'team-net-hn',
        teamCode: 'TEAM_NET_HN',
        scopeType: 'Project',
        scopeValueKey: 'PRJ-TAXONOMY',
        priority: 10,
        isActive: true,
      });

      const updated = await taxonomyRoutingService.updateTeamScope(created.id, {
        scopeType: 'Technology',
        scopeValueKey: 'app-erp-sap',
        priority: 30,
      });

      expect(updated).toMatchObject({
        scopeType: 'Technology',
        scopeValueKey: 'APP-ERP-SAP',
        priority: 30,
      });
    });
  });

  describe('deleteTeamScope', () => {
    it('should delete an existing scope', async () => {
      const deleted = await routingService.deleteTeamScope('scope-t001');
      expect(deleted).toBe(true);

      const scopes = await routingService.getTeamScopes('1');
      expect(scopes.some((s: ITeamScope) => s.id === 'scope-t001')).toBe(false);
    });

    it('should return false when deleting non-existent scope', async () => {
      const deleted = await routingService.deleteTeamScope('invalid-id');
      expect(deleted).toBe(false);
    });
  });

  describe('validateScopeConflict', () => {
    it('should detect conflict when another team already has the exact same active scope', async () => {
      await scopeRepo.addScope({
        teamId: '1',
        teamCode: 'T001',
        scopeType: 'Region',
        scopeValueKey: 'North',
        priority: 10,
        isActive: true,
      });
      const newScope: Omit<ITeamScope, 'id'> = {
        teamId: '2',
        teamCode: 'T002',
        scopeType: 'Region',
        scopeValueKey: 'North',
        priority: 5,
        isActive: true
      };

      const check = await routingService.validateScopeConflict(newScope);
      expect(check.hasConflict).toBe(true);
      expect(check.message).toBeDefined();
    });

    it('should not detect conflict when the same team has multiple scopes', async () => {
      const newScope: Omit<ITeamScope, 'id'> = {
        teamId: '1',
        teamCode: 'T001',
        scopeType: 'SLA',
        scopeValueKey: 'SLA-01',
        priority: 5,
        isActive: true
      };

      const check = await routingService.validateScopeConflict(newScope);
      expect(check.hasConflict).toBe(false);
    });

    it('should not detect conflict if scope is inactive', async () => {
      const newScope: Omit<ITeamScope, 'id'> = {
        teamId: '2',
        teamCode: 'T002',
        scopeType: 'Region',
        scopeValueKey: 'North',
        priority: 5,
        isActive: false
      };

      const check = await routingService.validateScopeConflict(newScope);
      expect(check.hasConflict).toBe(false);
    });

    it('allows active Default scopes on different teams', async () => {
      const check = await routingService.validateScopeConflict({
        teamId: 'team-net-hn',
        teamCode: 'TEAM_NET_HN',
        scopeType: 'Default',
        priority: 100,
        isActive: true,
      });

      expect(check.hasConflict).toBe(false);
    });

    it('detects equal-priority specialization conflicts irrespective of legacy team Regions', async () => {
      const taxonomyService = new TeamScopeReferenceService(new MockTeamScopeReferenceRepository());
      const strictService = new RoutingService(scopeRepo, teamRepo, taxonomyService);
      await scopeRepo.addScope({
        teamId: 'team-net-hn',
        teamCode: 'TEAM_NET_HN',
        scopeType: 'Specialization',
        scopeValueKey: 'SYS-SRV-OS',
        priority: 40,
        isActive: true,
      });

      const check = await strictService.validateScopeConflict({
        teamId: 'team-erp-hcm',
        teamCode: 'TEAM_ERP_HCM',
        scopeType: 'Specialization',
        scopeValueKey: 'SYS-SRV-OS',
        priority: 40,
        isActive: true,
      });

      expect(check.hasConflict).toBe(true);
    });
  });
});

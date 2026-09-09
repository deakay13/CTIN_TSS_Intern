import { RoutingService } from '@features/supportOrganization/services/RoutingService';
import { AdmTicketRoutingGateway } from '@features/supportRuntime/modules/AdmTicketRoutingGateway';
import { validateAssignmentCapability } from '@features/tickets/adapters/validateAssignmentCapability';
import { filterAssignmentCandidates, getAssigneeSupportRegions } from '@features/tickets/services/policies/TicketAssignmentCandidatePolicy';

describe('nationwide assignment through ADM and command validation', () => {
  it('finds group dev from a regional capability and rechecks eligibility at confirmation', async () => {
    const capability = { id: 1, employeeId: 103, domainId: 3, specializationId: 31,
      region: 'Miền Nam', effectiveFrom: '2020-01-01', isActive: true };
    const data = {
      members: [{ id: '1', teamId: '7', employeeId: 'NV103', status: 'Active' }],
      employees: [{ id: '103', employeeId: 'NV103', email: 'tester03@example.com',
        upn: 'tester03@example.com', displayName: 'Tester 03', status: 'Active', region: 'Miền Bắc' }],
      capabilitySnapshot: {
        employees: [{ id: 103, employeeCode: 'NV103', title: 'Tester 03', isActive: true }],
        domains: [{ id: 3, title: 'An toàn thông tin', isActive: true }],
        specializations: [{ id: 31, domainId: 3, code: 'SEC-DATA', title: 'Data Security', isActive: true }],
        projects: [], capabilities: [capability],
      },
    };
    const capabilityGateway = { getSnapshot: jest.fn(async () => data) };
    const service = new RoutingService(
      { getActiveTeamScopes: async () => [{ teamId: '7', scopeType: 'Specialization', scopeValueKey: 'NET-DCN', priority: 20, isActive: true }] } as any,
      { getAllTeams: async () => [{ id: '7', teamCode: 'GDEV', teamName: 'group dev', status: 'Active' }] } as any,
      { loadTaxonomy: async () => ({ domains: [{ id: 3, key: 'SEC', text: 'An toàn thông tin' }],
        specializations: [{ id: 31, key: 'SEC-DATA', text: 'Data Security', domainId: 3, domainCode: 'SEC' }], technologies: [] }) } as any,
      capabilityGateway as any,
    );
    const gateway = new AdmTicketRoutingGateway(service);
    for (const region of ['Toàn quốc', 'All']) {
      for (const specializationKey of [undefined, 'SEC-DATA']) {
        const context = { region, domainKey: 'SEC', specializationKey };
        const candidates = filterAssignmentCandidates(await gateway.getAssignmentCandidates(context), context);
        expect(candidates.map((candidate) => candidate.teamId)).toEqual([7]);
        expect(getAssigneeSupportRegions(candidates, 7, 'NV103', context)).toEqual(['Miền Nam']);
        expect((await gateway.suggestTeam(context)).suggestedTeam?.teamCode).toBe('GDEV');
        expect((await validateAssignmentCapability(gateway, { teamId: 7, assigneeId: 'tester03@example.com',
          routingRegion: region, routingDomainKey: 'SEC', routingSpecializationKey: specializationKey }))?.allowed).toBe(true);
      }
    }
    expect((await validateAssignmentCapability(gateway, { teamId: 7, assigneeId: 'NV103',
      routingRegion: 'Miền Bắc', routingDomainKey: 'SEC' }))?.allowed).toBe(false);
    capability.isActive = false;
    expect((await validateAssignmentCapability(gateway, { teamId: 7, assigneeId: 'NV103',
      routingRegion: 'Toàn quốc', routingDomainKey: 'SEC' }))?.allowed).toBe(false);
    expect(capabilityGateway.getSnapshot).toHaveBeenLastCalledWith(true);
  });
});

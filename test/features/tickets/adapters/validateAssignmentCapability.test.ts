import { validateAssignmentCapability } from '@features/tickets/adapters/validateAssignmentCapability';
import { TicketAssignmentEligibilityGateway } from '@features/tickets/adapters/TicketAssignmentEligibilityGateway';
import { SharePointTicketAssignmentEligibilityGateway } from '@features/tickets/adapters/sharepointAdapter/SharePointTicketAssignmentEligibilityGateway';
import type { ITicketAssignmentCandidate } from '@features/tickets/contracts/ITicketDependencyGateways';

const candidates: ITicketAssignmentCandidate[] = [{ teamId: 7, userId: 'NV1', userEmail: 'minh@example.com', userName: 'Nguyễn Văn Minh',
  specializations: [{ id: 11, value: 'NET', label: 'Mạng', domainValue: 'INFRA', domainLabel: 'Hạ tầng' }] },
{ teamId: 7, userId: 'NV2', userEmail: 'an@example.com', userName: 'Trần Văn An',
  specializations: [{ id: 12, value: 'ERP', label: 'ERP', domainValue: 'APP', domainLabel: 'Ứng dụng' }] }];
const input = { teamId: 7, assigneeId: 'MINH@example.com', collaboratorIds: ['an@example.com'] };
const makeRouting = () => ({ getAssignmentCandidates: jest.fn().mockResolvedValue(candidates),
  suggestTeam: jest.fn().mockResolvedValue({ requiresManualDispatch: true }) } as any);

describe('authoritative assignment capability filters', () => {
  it.each([
    { routingDomainKey: 'INFRA', routingSpecializationKey: 'NET', routingTechnologyKey: 'CISCO', allowed: true },
    { routingDomainKey: 'INFRA', routingTechnologyKey: 'CISCO', allowed: false },
    { routingDomainKey: 'INFRA', routingSpecializationKey: 'ERP', routingTechnologyKey: 'CISCO', allowed: false },
    { routingDomainKey: 'APP', routingSpecializationKey: 'NET', routingTechnologyKey: 'CISCO', allowed: false },
    { routingDomainKey: 'INFRA', routingSpecializationKey: 'NET', routingTechnologyKey: 'UNKNOWN', allowed: false },
    { routingTechnologyKey: 'CISCO', allowed: false },
  ])('validates Technology against its taxonomy parents before eligibility: %p', async ({ allowed, ...criteria }) => {
    const routing = makeRouting();
    routing.getRoutingTaxonomy = jest.fn().mockResolvedValue({ regions: [], domains: [],
      specializations: candidates.flatMap((candidate) => candidate.specializations),
      technologies: [{ id: 101, value: 'CISCO', label: 'Cisco', specializationValue: 'NET', domainValue: 'INFRA' }] });
    await expect(validateAssignmentCapability(routing, { ...input, ...criteria })).resolves.toMatchObject({ allowed });
    if (!allowed) expect(routing.getAssignmentCandidates).not.toHaveBeenCalled();
  });
  it.each([
    { routingDomainKey: 'INFRA' }, { routingSpecializationKey: 'NET' },
    { routingDomainKey: 'INFRA', routingSpecializationKey: 'NET', routingRegion: 'Miền Nam' },
  ])('validates optional/full criteria %p through the candidate boundary', async (criteria) => {
    const routing = makeRouting();
    await expect(validateAssignmentCapability(routing, { ...input, ...criteria })).resolves.toMatchObject({ allowed: true });
    await expect(validateAssignmentCapability(routing, { ...input, ...criteria, assigneeId: 'an@example.com' })).resolves.toMatchObject({ allowed: false });
    expect(routing.suggestTeam).not.toHaveBeenCalled();
  });
  it('rejects crossed Domain/Specialization or a different Team, even when ranking suggests manual dispatch', async () => {
    const routing = makeRouting();
    await expect(validateAssignmentCapability(routing, { ...input, routingDomainKey: 'APP', routingSpecializationKey: 'NET' })).resolves.toMatchObject({ allowed: false });
    await expect(validateAssignmentCapability(routing, { ...input, teamId: 8, routingSpecializationKey: 'NET' })).resolves.toMatchObject({ allowed: false });
  });
  it('keeps no-filter manual membership checks and refuses an unavailable partial-filter source', async () => {
    await expect(validateAssignmentCapability(undefined, input)).resolves.toBeUndefined();
    await expect(validateAssignmentCapability(undefined, { ...input, routingDomainKey: 'INFRA' })).resolves.toMatchObject({ allowed: false });
    const routing = makeRouting(); routing.getAssignmentCandidates.mockRejectedValue(new Error('unavailable'));
    await expect(validateAssignmentCapability(routing, { ...input, routingSpecializationKey: 'NET' })).rejects.toThrow('unavailable');
  });
  it.each(['catalog', 'sharepoint'])('uses the fresh criteria check in the %s command gateway while keeping collaborators unrestricted by skill', async (kind) => {
    const routing = makeRouting();
    let gateway: TicketAssignmentEligibilityGateway | SharePointTicketAssignmentEligibilityGateway;
    if (kind === 'catalog') {
      gateway = new TicketAssignmentEligibilityGateway({ getSupportTeams: async () => [{ value: '7', label: 'Nhóm 7' }],
        getTeamMembers: async () => candidates.map((c) => ({ ...c, isActive: true, activeTicketCount: 0,
          waitingTicketCount: 0, slaRiskCount: 0, totalOpenTickets: 0 })) }, routing);
    } else {
      gateway = new SharePointTicketAssignmentEligibilityGateway({} as any, routing);
      (gateway as any).getItems = jest.fn().mockResolvedValue({ items: [{ Id: 7, IsActive: true }] });
      (gateway as any).getAllItems = jest.fn()
        .mockResolvedValueOnce(candidates.map((c) => ({ EmployeeId: { EMail: c.userEmail } })))
        .mockResolvedValueOnce(candidates.map((c) => ({ Email: c.userEmail, IsTssActive: true })));
    }
    await expect(gateway.validate({ ...input, routingSpecializationKey: 'NET' })).resolves.toMatchObject({ allowed: true });
    expect(routing.getAssignmentCandidates).toHaveBeenCalledWith(expect.objectContaining({ specializationKey: 'NET', region: undefined }));
  });
});

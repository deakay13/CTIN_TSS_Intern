import { TeamRoutingCapabilityGateway } from '@features/supportOrganization/services/TeamRoutingCapabilityGateway';
import { RoutingService } from '@features/supportOrganization/services/RoutingService';

describe('assignment candidate snapshot freshness', () => {
  it('shares normal reads but explicitly refreshes command/candidate reads and retries failures', async () => {
    const teams = { getAllMembers: jest.fn().mockResolvedValue([]) };
    const employees = { getAll: jest.fn().mockResolvedValue([]) };
    const capabilities = { getSnapshot: jest.fn().mockResolvedValue({ capabilities: [], employees: [], domains: [], specializations: [], projects: [] }) };
    const gateway = new TeamRoutingCapabilityGateway(teams as any, employees as any, capabilities as any);
    await Promise.all([gateway.getSnapshot(), gateway.getSnapshot()]);
    expect(teams.getAllMembers).toHaveBeenCalledTimes(1);
    await gateway.getSnapshot(true);
    expect(teams.getAllMembers).toHaveBeenCalledTimes(2);
    capabilities.getSnapshot.mockRejectedValueOnce(new Error('unavailable'));
    await expect(gateway.getSnapshot(true)).rejects.toThrow('unavailable');
    await expect(gateway.getSnapshot()).resolves.toBeDefined();
    expect(teams.getAllMembers).toHaveBeenCalledTimes(4);
  });
  it('candidate reads ask for a fresh snapshot without querying ticket workloads or ranking scopes', async () => {
    const capability = { getSnapshot: jest.fn().mockResolvedValue({ members: [], employees: [], capabilitySnapshot: {} }) };
    const teams = { getAllTeams: jest.fn().mockResolvedValue([]) };
    const scopes = { getActiveTeamScopes: jest.fn() };
    const service = new RoutingService(scopes as any, teams as any, undefined, capability);
    await expect(service.getAssignmentCandidates({ region: 'Miền Nam' })).resolves.toEqual([]);
    expect(capability.getSnapshot).toHaveBeenCalledWith(true);
    expect(scopes.getActiveTeamScopes).not.toHaveBeenCalled();
  });
});

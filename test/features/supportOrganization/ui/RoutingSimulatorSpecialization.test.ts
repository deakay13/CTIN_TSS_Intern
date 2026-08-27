import { RoutingSimulatorViewModel } from '../../../../src/features/supportOrganization/ui/viewModels/RoutingSimulatorViewModel';
import { RoutingService } from '../../../../src/features/supportOrganization/services/RoutingService';
import { TeamScopeReferenceService } from '../../../../src/features/supportOrganization/services/TeamScopeReferenceService';
import { MockTeamScopeReferenceRepository } from '../../../../src/features/supportOrganization/repositories/MockTeamScopeReferenceRepository';

describe('RoutingSimulatorViewModel taxonomy selectors', () => {
  it('exposes active taxonomy values and maps manual values to routing context keys', async () => {
    const routingService = { getActiveTeamScopes: jest.fn().mockResolvedValue([]) } as unknown as RoutingService;
    const referenceService = new TeamScopeReferenceService(new MockTeamScopeReferenceRepository());
    const viewModel = new RoutingSimulatorViewModel(routingService, undefined, referenceService);

    await viewModel.loadReferenceOptions();
    expect(viewModel.getOptionsForManualScope('Specialization')).toEqual(expect.arrayContaining([
      expect.objectContaining({ key: 'SYS-SRV-OS' }),
    ]));

    viewModel.setManualScopeType('Specialization');
    viewModel.setManualScopeValue('SYS-SRV-OS');
    expect(viewModel.context).toEqual({ specializationKey: 'SYS-SRV-OS' });

    viewModel.setManualScopeType('Technology');
    viewModel.setManualScopeValue('SYS-SRV-OS-LINUX');
    expect(viewModel.context).toEqual({ technologyKey: 'SYS-SRV-OS-LINUX' });
  });
});

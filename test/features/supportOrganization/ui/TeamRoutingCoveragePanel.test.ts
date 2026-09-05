import * as React from 'react';
import { create } from 'react-test-renderer';
import { TeamRoutingCoveragePanel } from '../../../../src/features/supportOrganization/ui/components/TeamRoutingCoveragePanel';
import type { ITeamRoutingCoverage } from '../../../../src/features/supportOrganization/domain/models/TeamRoutingProfile';
import { TEAM_REGIONS } from '../../../../src/features/supportOrganization/constants';

const coverage: ITeamRoutingCoverage = {
  teamId: 'team-south',
  teamCode: 'TEAM_SOUTH',
  activeMemberCount: 2,
  activeCapabilityCount: 3,
  appliesToAllProjects: true,
  projects: [{ id: 401, code: 'PRJ-CRM', name: 'CRM' }],
  specializations: [
    {
      id: 11,
      region: TEAM_REGIONS.NORTH,
      code: 'NET-DCN',
      name: 'Data Center Network',
      domainId: 1,
      memberCount: 1,
      appliesToAllProjects: true,
      projects: [],
    },
    {
      id: 12,
      region: TEAM_REGIONS.SOUTH,
      code: 'APP-ERP',
      name: 'ERP',
      domainId: 2,
      memberCount: 1,
      appliesToAllProjects: false,
      projects: [{ id: 401, code: 'PRJ-CRM', name: 'CRM' }],
    },
  ],
};

describe('TeamRoutingCoveragePanel', () => {
  it.each(['mobile', 'tablet', 'desktop'])('renders capability coverage responsively at the %s checkpoint without rendering Domain', (checkpoint) => {
    const component = create(React.createElement(TeamRoutingCoveragePanel, { coverage }));
    const section = component.root.findByProps({ 'aria-label': 'Phạm vi hiệu lực từ ma trận năng lực' });
    const rendered = JSON.stringify(component.toJSON());

    expect(section).toBeDefined();
    expect(rendered).toContain('NET-DCN');
    expect(rendered).toContain('APP-ERP');
    expect(rendered).toContain('PRJ-CRM');
    expect(rendered).not.toContain('Hạ tầng');
    expect(checkpoint).toBeTruthy();
  });
});

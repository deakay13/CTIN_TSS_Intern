import {
  buildTeamCapabilitySearchParams,
  resolveTeamCapabilityLocation,
} from '@features/supportOrganization/navigation/teamCapabilityNavigation';

describe('teamCapabilityNavigation', () => {
  it('defaults the shared workspace to the team view', () => {
    expect(resolveTeamCapabilityLocation(new URLSearchParams('tab=teams'))).toMatchObject({
      selectedTab: 'teams',
      selectedView: 'teams',
      normalizedSearchParams: undefined,
    });
  });

  it('resolves the canonical capability view', () => {
    expect(resolveTeamCapabilityLocation(
      new URLSearchParams('tab=teams&view=capabilities'),
    )).toMatchObject({
      selectedTab: 'teams',
      selectedView: 'capabilities',
      normalizedSearchParams: undefined,
    });
  });

  it('normalizes the legacy capability tab and preserves unrelated params', () => {
    const location = resolveTeamCapabilityLocation(
      new URLSearchParams('tab=capabilities&ticketId=42'),
    );

    expect(location.selectedTab).toBe('teams');
    expect(location.selectedView).toBe('capabilities');
    expect(location.normalizedSearchParams?.toString()).toBe(
      'tab=teams&ticketId=42&view=capabilities',
    );
  });

  it('builds a shared-workspace link without dropping unrelated params', () => {
    const next = buildTeamCapabilitySearchParams(
      new URLSearchParams('tab=employees&ticketId=42'),
      'capabilities',
    );

    expect(next.toString()).toBe('tab=teams&ticketId=42&view=capabilities');
  });
});

export type TeamCapabilityView = 'teams' | 'capabilities';

export interface IResolvedTeamCapabilityLocation {
  readonly selectedTab: string;
  readonly selectedView: TeamCapabilityView;
  readonly normalizedSearchParams?: URLSearchParams;
}

const isTeamCapabilityView = (value: string | null): value is TeamCapabilityView =>
  value === 'teams' || value === 'capabilities';

export const resolveTeamCapabilityLocation = (
  searchParams: URLSearchParams,
): IResolvedTeamCapabilityLocation => {
  const requestedTab = searchParams.get('tab') || 'employees';
  if (requestedTab === 'capabilities') {
    const normalizedSearchParams = new URLSearchParams(searchParams);
    normalizedSearchParams.set('tab', 'teams');
    normalizedSearchParams.set('view', 'capabilities');
    return {
      selectedTab: 'teams',
      selectedView: 'capabilities',
      normalizedSearchParams,
    };
  }

  const requestedView = searchParams.get('view');
  return {
    selectedTab: requestedTab,
    selectedView: requestedTab === 'teams' && isTeamCapabilityView(requestedView)
      ? requestedView
      : 'teams',
    normalizedSearchParams: undefined,
  };
};

export const buildTeamCapabilitySearchParams = (
  current: URLSearchParams,
  view: TeamCapabilityView,
): URLSearchParams => {
  const next = new URLSearchParams(current);
  next.set('tab', 'teams');
  next.set('view', view);
  return next;
};

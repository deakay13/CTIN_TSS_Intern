import * as React from 'react';
import { Pivot, PivotItem } from '@fluentui/react';
import type { TeamCapabilityView } from '../../navigation/teamCapabilityNavigation';

export interface ITeamCapabilityWorkspaceProps {
  readonly selectedView: TeamCapabilityView;
  readonly teams: React.ReactNode;
  readonly capabilities: React.ReactNode;
  onViewChange(view: TeamCapabilityView): void;
}

export const TeamCapabilityWorkspace: React.FC<ITeamCapabilityWorkspaceProps> = ({
  selectedView,
  teams,
  capabilities,
  onViewChange,
}) => (
  <div data-testid="team-capability-workspace">
    <Pivot
      aria-label="Chế độ quản lý nhóm và năng lực"
      selectedKey={selectedView}
      onLinkClick={(item) => {
        const key = item?.props.itemKey;
        if (key === 'teams' || key === 'capabilities') onViewChange(key);
      }}
    >
      <PivotItem itemKey="teams" headerText="Theo nhóm">
        {selectedView === 'teams' ? teams : null}
      </PivotItem>
      <PivotItem itemKey="capabilities" headerText="Toàn bộ năng lực">
        {selectedView === 'capabilities' ? capabilities : null}
      </PivotItem>
    </Pivot>
  </div>
);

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
      styles={{ root: { borderBottom: '1px solid #e2e8f0' } }}
      onLinkClick={(item) => {
        const key = item?.props.itemKey;
        if (key === 'teams' || key === 'capabilities') onViewChange(key);
      }}
    >
      <PivotItem itemKey="teams" headerText="Nhóm hỗ trợ">
        {selectedView === 'teams' ? <div style={{ marginTop: '16px' }}>{teams}</div> : null}
      </PivotItem>
      <PivotItem itemKey="capabilities" headerText="Ma trận năng lực">
        {selectedView === 'capabilities' ? <div style={{ marginTop: '16px' }}>{capabilities}</div> : null}
      </PivotItem>
    </Pivot>
  </div>
);

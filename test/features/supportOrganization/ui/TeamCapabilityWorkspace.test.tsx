import * as React from 'react';
import { act, create } from 'react-test-renderer';
import { TeamCapabilityWorkspace } from '@features/supportOrganization/ui/components/TeamCapabilityWorkspace';

jest.mock('@fluentui/react', () => {
  const React = require('react');
  return {
    Pivot: (props: any) => React.createElement('pivot', props, props.children),
    PivotItem: (props: any) => React.createElement('pivot-item', props, props.children),
  };
});

describe('TeamCapabilityWorkspace', () => {
  it('renders only the selected team experience', () => {
    const renderer = create(
      <TeamCapabilityWorkspace
        selectedView="teams"
        onViewChange={jest.fn()}
        teams={<span>Danh sách nhóm</span>}
        capabilities={<span>Danh sách năng lực</span>}
      />,
    );

    expect(renderer.root.findAllByProps({ children: 'Danh sách nhóm' })).toHaveLength(1);
    expect(renderer.root.findAllByProps({ children: 'Danh sách năng lực' })).toHaveLength(0);
  });

  it('announces a capability-mode request from the internal switch', () => {
    const onViewChange = jest.fn();
    const renderer = create(
      <TeamCapabilityWorkspace
        selectedView="teams"
        onViewChange={onViewChange}
        teams={<span>Danh sách nhóm</span>}
        capabilities={<span>Danh sách năng lực</span>}
      />,
    );

    act(() => renderer.root.findByType('pivot' as any).props.onLinkClick({
      props: { itemKey: 'capabilities' },
    }));

    expect(onViewChange).toHaveBeenCalledWith('capabilities');
  });
});

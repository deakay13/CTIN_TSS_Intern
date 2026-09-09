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
  it('renders only the selected team experience with 16px margin', () => {
    const renderer = create(
      <TeamCapabilityWorkspace
        selectedView="teams"
        onViewChange={jest.fn()}
        teams={<span data-testid="teams-content">Danh sách nhóm</span>}
        capabilities={<span data-testid="capabilities-content">Danh sách năng lực</span>}
      />,
    );

    expect(renderer.root.findAllByProps({ children: 'Danh sách nhóm' })).toHaveLength(1);
    expect(renderer.root.findAllByProps({ children: 'Danh sách năng lực' })).toHaveLength(0);

    const teamWrapper = renderer.root.findByProps({ 'data-testid': 'teams-content' }).parent;
    expect(teamWrapper?.props.style).toEqual({ marginTop: '16px' });
  });

  it('renders capabilities view with renamed header and 16px margin', () => {
    const renderer = create(
      <TeamCapabilityWorkspace
        selectedView="capabilities"
        onViewChange={jest.fn()}
        teams={<span data-testid="teams-content">Danh sách nhóm</span>}
        capabilities={<span data-testid="capabilities-content">Danh sách năng lực</span>}
      />,
    );

    expect(renderer.root.findAllByProps({ children: 'Danh sách nhóm' })).toHaveLength(0);
    expect(renderer.root.findAllByProps({ children: 'Danh sách năng lực' })).toHaveLength(1);

    const capWrapper = renderer.root.findByProps({ 'data-testid': 'capabilities-content' }).parent;
    expect(capWrapper?.props.style).toEqual({ marginTop: '16px' });

    const pivotItems = renderer.root.findAllByType('pivot-item' as any);
    const capItem = pivotItems.find((item) => item.props.itemKey === 'capabilities');
    expect(capItem?.props.headerText).toBe('Ma trận năng lực');

    const teamItem = pivotItems.find((item) => item.props.itemKey === 'teams');
    expect(teamItem?.props.headerText).toBe('Nhóm hỗ trợ');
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

  it('announces a teams-mode request from the internal switch', () => {
    const onViewChange = jest.fn();
    const renderer = create(
      <TeamCapabilityWorkspace
        selectedView="capabilities"
        onViewChange={onViewChange}
        teams={<span>Danh sách nhóm</span>}
        capabilities={<span>Danh sách năng lực</span>}
      />,
    );

    act(() => renderer.root.findByType('pivot' as any).props.onLinkClick({
      props: { itemKey: 'teams' },
    }));

    expect(onViewChange).toHaveBeenCalledWith('teams');
  });
});

import * as React from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { TeamScopeListPanel } from '../../../../src/features/supportOrganization/ui/components/TeamScopeListPanel';
import { TeamScopeFormDialog } from '../../../../src/features/supportOrganization/ui/components/TeamScopeFormDialog';
import { ITeamScope } from '../../../../src/features/supportOrganization/domain/models/TeamScope';
import { DetailsList, PrimaryButton, IconButton, MessageBar } from '@fluentui/react';

describe('TeamScopeListPanel', () => {
  const sampleScopes: ITeamScope[] = [
    {
      id: 'scope-1',
      teamId: 'team-1',
      teamCode: 'L1-NORTH',
      scopeType: 'Project',
      scopeValueKey: 'PROJ-001',
      priority: 100,
      isActive: true,
    },
    {
      id: 'scope-2',
      teamId: 'team-1',
      teamCode: 'L1-NORTH',
      scopeType: 'Default',
      priority: 10,
      isActive: true,
    },
  ];

  it('renders scope list with given scopes', () => {
    const onAddScope = jest.fn();
    const onDeleteScope = jest.fn();

    const component = create(
      <TeamScopeListPanel
        teamId="team-1"
        teamCode="L1-NORTH"
        scopes={sampleScopes}
        onAddScope={onAddScope}
        onDeleteScope={onDeleteScope}
      />
    );

    const root = component.root;
    const detailsList = root.findByType(DetailsList);
    expect(detailsList.props.items).toHaveLength(2);
  });

  it('opens TeamScopeFormDialog when "Thêm quy tắc Scope" button is clicked', async () => {
    const onAddScope = jest.fn();
    const onDeleteScope = jest.fn();

    const component = create(
      <TeamScopeListPanel
        teamId="team-1"
        teamCode="L1-NORTH"
        scopes={sampleScopes}
        onAddScope={onAddScope}
        onDeleteScope={onDeleteScope}
      />
    );

    const root = component.root;
    const addButton = root.findByProps({ text: 'Thêm quy tắc Scope' });

    await act(async () => {
      addButton.props.onClick();
    });

    const dialog = root.findByType(TeamScopeFormDialog);
    expect(dialog.props.isOpen).toBe(true);
  });

  it('triggers onAddScope callback when dialog saves a new scope', async () => {
    const onAddScope = jest.fn().mockResolvedValue(undefined);
    const onDeleteScope = jest.fn();

    const component = create(
      <TeamScopeListPanel
        teamId="team-1"
        teamCode="L1-NORTH"
        scopes={sampleScopes}
        onAddScope={onAddScope}
        onDeleteScope={onDeleteScope}
      />
    );

    const root = component.root;

    // Open dialog
    const addButton = root.findByProps({ text: 'Thêm quy tắc Scope' });
    await act(async () => {
      addButton.props.onClick();
    });

    const dialog = root.findByType(TeamScopeFormDialog);
    const newScopeData = {
      teamId: 'team-1',
      teamCode: 'L1-NORTH',
      scopeType: 'Customer' as const,
      scopeValueKey: 'CUST-001',
      priority: 80,
      isActive: true,
    };

    await act(async () => {
      dialog.props.onSave(newScopeData);
    });

    expect(onAddScope).toHaveBeenCalledWith(newScopeData);
  });

  it('triggers onDeleteScope callback when delete button is clicked', async () => {
    const onAddScope = jest.fn();
    const onDeleteScope = jest.fn().mockResolvedValue(undefined);

    const component = create(
      <TeamScopeListPanel
        teamId="team-1"
        teamCode="L1-NORTH"
        scopes={sampleScopes}
        onAddScope={onAddScope}
        onDeleteScope={onDeleteScope}
      />
    );

    const root = component.root;
    const deleteButtons = root.findAllByProps({ title: 'Xóa scope' });
    expect(deleteButtons.length).toBeGreaterThan(0);

    await act(async () => {
      deleteButtons[0].props.onClick();
    });

    expect(onDeleteScope).toHaveBeenCalledWith('scope-1');
  });

  it('displays conflict warning message when onAddScope rejects', async () => {
    const onAddScope = jest.fn().mockRejectedValue(new Error('Phát hiện xung đột scope: Đội L2 đã có scope này.'));
    const onDeleteScope = jest.fn();

    const component = create(
      <TeamScopeListPanel
        teamId="team-1"
        teamCode="L1-NORTH"
        scopes={sampleScopes}
        onAddScope={onAddScope}
        onDeleteScope={onDeleteScope}
      />
    );

    const root = component.root;

    // Open dialog
    const addButton = root.findByProps({ text: 'Thêm quy tắc Scope' });
    await act(async () => {
      addButton.props.onClick();
    });

    const dialog = root.findByType(TeamScopeFormDialog);
    await act(async () => {
      try {
        await dialog.props.onSave({
          teamId: 'team-1',
          teamCode: 'L1-NORTH',
          scopeType: 'Project' as const,
          scopeValueKey: 'PROJ-DUPLICATE',
          priority: 50,
          isActive: true,
        });
      } catch (e) {
        // Handled inside component
      }
    });

    const messageBar = root.findByType(MessageBar);
    expect(messageBar.props.children).toContain('Phát hiện xung đột scope');
  });
});

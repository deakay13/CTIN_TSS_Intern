import * as React from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

jest.mock('@fluentui/react', () => {
  const React = require('react');
  const component = (tag: string) => (props: any) => React.createElement(tag, props, props.children);
  return {
    DetailsList: ({ items, columns }: any) => React.createElement(
      'details-list',
      {},
      items.flatMap((item: any) => columns.map((column: any) => React.createElement(
        React.Fragment,
        { key: `${item.id}-${column.key}` },
        column.onRender ? column.onRender(item) : null,
      ))),
    ),
    DetailsListLayoutMode: { justified: 0 },
    SelectionMode: { none: 0 },
    Text: component('text'),
    Stack: component('stack'),
    Icon: component('icon'),
    DefaultButton: (props: any) => React.createElement('default-button', props, props.text),
    Dropdown: component('dropdown'),
    PrimaryButton: (props: any) => React.createElement('primary-button', props, props.text),
    Spinner: component('spinner'),
    SpinnerSize: { large: 2 },
  };
});

jest.mock('@core/hooks', () => ({ useIsMobile: jest.fn(), useResetScroll: jest.fn() }));
jest.mock('@core/ui/Modal', () => {
  const React = require('react');
  return {
    Modal: (props: any) => React.createElement('modal', props, props.children),
    ModalDangerButton: (props: any) => React.createElement('modal-danger-button', props, props.children),
    ModalSecondaryButton: (props: any) => React.createElement('modal-secondary-button', props, props.children),
  };
});

import { useIsMobile } from '@core/hooks';
import { PermissionAssignmentListTable } from '../../../../src/features/supportAccess/ui/components/PermissionAssignmentListTable';
import { PermissionAssignment } from '../../../../src/features/supportAccess/domain/models';

const assignment: PermissionAssignment = {
  id: 12,
  principalKey: 'minhnv@ctin.vn',
  principalType: 'User',
  permissionSetId: 1,
  permissionSetCode: 'TKT_AGENT',
  dataScopeJson: '{"scopeType":"Region","keys":["North"]}',
  isActive: true,
};

const renderTable = (onViewScope = jest.fn()): { renderer: ReactTestRenderer; onViewScope: jest.Mock } => {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(
      React.createElement(PermissionAssignmentListTable, {
        assignments: [assignment],
        isLoading: false,
        onDeactivate: async () => true,
        onViewScope,
      }),
    );
  });
  return { renderer, onViewScope: onViewScope as jest.Mock };
};

const findPreviewButton = (renderer: ReactTestRenderer) => renderer.root.findAll(
  (node) => (node.type as any) === 'default-button' && node.props.text === 'Xem phễu',
)[0];

describe('PermissionAssignmentListTable', () => {
  const useIsMobileMock = useIsMobile as jest.Mock;

  beforeEach(() => {
    useIsMobileMock.mockReset();
  });

  it('opens the exact assignment from the desktop table action', () => {
    useIsMobileMock.mockReturnValue(false);
    const { renderer, onViewScope } = renderTable();
    const button = findPreviewButton(renderer);

    expect(button?.props['ariaLabel']).toContain(assignment.principalKey);
    act(() => button?.props.onClick());
    expect(onViewScope).toHaveBeenCalledWith(assignment);
  });

  it('shows the same preview action on mobile cards with a 44px touch target', () => {
    useIsMobileMock.mockReturnValue(true);
    const { renderer, onViewScope } = renderTable();
    const button = findPreviewButton(renderer);

    expect(button?.props.styles.root.height).toBe(44);
    act(() => button?.props.onClick());
    expect(onViewScope).toHaveBeenCalledWith(assignment);
  });
});

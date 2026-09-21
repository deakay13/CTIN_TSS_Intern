import * as React from 'react';
import { readFileSync } from 'fs';
import { join } from 'path';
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
    SearchBox: (props: any) => React.createElement('search-box', {
      ...props,
      onChange: (evOrValue: any, val?: any) => {
        if (typeof evOrValue === 'string') {
          props.onChange?.(undefined, evOrValue);
        } else {
          props.onChange?.(evOrValue, val);
        }
      },
    }),
    Spinner: component('spinner'),
    SpinnerSize: { large: 2 },
  };
});

jest.mock('@core/ui', () => {
  const React = require('react');
  return {
    DataTable: ({ items, columns, ...props }: any) => React.createElement(
      'data-table',
      { ...props, items },
      items.flatMap((item: any) => columns.map((column: any) => React.createElement(
        React.Fragment,
        { key: `${item.id}-${column.id}` },
        column.render ? column.render(item) : null,
      ))),
    ),
  };
});

jest.mock('@core/ui/SearchBox/SearchBox', () => {
  const React = require('react');
  return {
    __esModule: true,
    default: (props: any) => React.createElement('search-box', props),
  };
});

jest.mock('@core/hooks', () => ({ useIsMobile: jest.fn(), useResetScroll: jest.fn() }));
jest.mock('@core/ui/Modal', () => {
  const React = require('react');
  return {
    Modal: (props: any) => React.createElement('modal', props, props.children),
    ModalDangerButton: (props: any) => React.createElement('modal-danger-button', props, props.children),
    ModalPrimaryButton: (props: any) => React.createElement('modal-primary-button', props, props.children),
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

const assignments: PermissionAssignment[] = [
  assignment,
  {
    id: 13,
    principalKey: 'kybh@ctin.vn',
    principalType: 'User',
    permissionSetId: 2,
    permissionSetCode: 'TKT_SUPPORT_ENGINEER',
    dataScopeJson: '{}',
    isActive: true,
  },
  {
    id: 14,
    principalKey: 'support-team-north',
    principalType: 'SupportTeam',
    permissionSetId: 2,
    permissionSetCode: 'TKT_SUPPORT_ENGINEER',
    dataScopeJson: '{}',
    isActive: false,
  },
];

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
    jest.useRealTimers();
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

  it('searches names without requiring Vietnamese diacritics and updates the result count', () => {
    jest.useFakeTimers();
    useIsMobileMock.mockReturnValue(false);
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(React.createElement(PermissionAssignmentListTable, {
        assignments,
        isLoading: false,
        onDeactivate: async () => true,
        onViewScope: jest.fn(),
        resolvePrincipalName: (key: string) => key === 'minhnv@ctin.vn' ? 'Nguyễn Đức An' : undefined,
      }));
    });

    const searchBox = renderer.root.findByType('search-box');
    act(() => searchBox.props.onChange('nguyen duc an'));
    act(() => jest.advanceTimersByTime(300));

    expect(renderer.root.findByType('data-table').props.items).toEqual([assignments[0]]);
    expect(renderer.root.findAllByType('text').some((node) => node.children.join('').includes('1 / 3 bản ghi'))).toBe(true);
  });

  it('combines permission set and status filters', () => {
    useIsMobileMock.mockReturnValue(false);
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(React.createElement(PermissionAssignmentListTable, {
        assignments,
        isLoading: false,
        onDeactivate: async () => true,
        onViewScope: jest.fn(),
      }));
    });

    const dropdowns = renderer.root.findAllByType('dropdown');
    act(() => {
      dropdowns[0].props.onChange(undefined, { key: 'TKT_SUPPORT_ENGINEER' });
      dropdowns[1].props.onChange(undefined, { key: 'inactive' });
    });

    expect(renderer.root.findByType('data-table').props.items).toEqual([assignments[2]]);
  });

  it('shows a useful no-results state and clears all active filters', () => {
    jest.useFakeTimers();
    useIsMobileMock.mockReturnValue(false);
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(React.createElement(PermissionAssignmentListTable, {
        assignments,
        isLoading: false,
        onDeactivate: async () => true,
        onViewScope: jest.fn(),
      }));
    });

    act(() => renderer.root.findByType('search-box').props.onChange('khong-ton-tai'));
    act(() => jest.advanceTimersByTime(300));

    expect(renderer.root.findAllByType('text').some((node) => node.children.join('').includes('Không tìm thấy bản ghi phù hợp'))).toBe(true);

    const clearButton = renderer.root.findAllByType('default-button').find((node) => node.props.text === 'Xóa bộ lọc');
    act(() => clearButton?.props.onClick());
    expect(renderer.root.findByType('data-table').props.items).toHaveLength(3);
  });

  it('keeps mobile filters collapsed until the user opens them', () => {
    useIsMobileMock.mockReturnValue(true);
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(React.createElement(PermissionAssignmentListTable, {
        assignments,
        isLoading: false,
        onDeactivate: async () => true,
        onViewScope: jest.fn(),
      }));
    });

    expect(renderer.root.findAllByType('dropdown')).toHaveLength(0);
    const filterButton = renderer.root.findAllByType('default-button').find((node) => node.props.text.includes('Bộ lọc'));
    act(() => filterButton?.props.onClick());
    expect(renderer.root.findAllByType('dropdown')).toHaveLength(2);
  });

  it('triggers onOpenPermissionPreview, onOpenCatalogModal, and onOpenCreateDialog from unified toolbar', () => {
    useIsMobileMock.mockReturnValue(false);
    const onOpenPermissionPreview = jest.fn();
    const onOpenCatalogModal = jest.fn();
    const onOpenCreateDialog = jest.fn();

    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(
        React.createElement(PermissionAssignmentListTable, {
          assignments: [assignment],
          isLoading: false,
          onDeactivate: async () => true,
          onViewScope: jest.fn(),
          onOpenPermissionPreview,
          onOpenCatalogModal,
          onOpenCreateDialog,
        }),
      );
    });

    const defaultButtons = renderer.root.findAllByType('default-button');
    const previewBtn = defaultButtons.find((node) => node.props.text === 'Xem trước');
    const catalogBtn = defaultButtons.find((node) => node.props.text === 'Quản lý Tập quyền');
    const createBtn = renderer.root.findAllByType('primary-button').find((node) => node.props.text === 'Gán quyền mới');

    expect(previewBtn).toBeDefined();
    expect(catalogBtn).toBeDefined();
    expect(createBtn).toBeDefined();

    act(() => previewBtn?.props.onClick());
    expect(onOpenPermissionPreview).toHaveBeenCalledTimes(1);

    act(() => catalogBtn?.props.onClick());
    expect(onOpenCatalogModal).toHaveBeenCalledTimes(1);

    act(() => createBtn?.props.onClick());
    expect(onOpenCreateDialog).toHaveBeenCalledTimes(1);
  });

  it('defines layout checkpoints for desktop, tablet, and mobile', () => {
    const stylesheet = readFileSync(
      join(process.cwd(), 'src/features/supportAccess/ui/components/PermissionAssignmentListTable.module.scss'),
      'utf8',
    );

    expect(stylesheet).toContain('.toolbar');
    expect(stylesheet).toContain('@media (min-width: 769px) and (max-width: 1024px)');
    expect(stylesheet).toContain('@media (max-width: 768px)');
  });
});

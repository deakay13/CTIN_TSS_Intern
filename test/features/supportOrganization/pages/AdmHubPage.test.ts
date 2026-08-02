import * as React from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

jest.mock('@fluentui/react', () => {
  const React = require('react');
  const component = (tag: string) => (props: any) => React.createElement(tag, props, props.children);
  return {
    MessageBar: component('message-bar'),
    MessageBarType: { error: 1, success: 4 },
    Stack: component('stack'),
  };
});

jest.mock('@core/ui', () => {
  const React = require('react');
  return {
    PageLayout: (props: any) => React.createElement('page-layout', props, props.children),
  };
});

jest.mock('@core/hooks', () => ({ useIsMobile: () => false }));

jest.mock('../../../../src/features/supportOrganization/repositories/SharePointTssEmployeeRepository', () => ({
  SharePointTssEmployeeRepository: jest.fn(),
}));

jest.mock('../../../../src/features/supportOrganization/repositories/SharePointSupportTeamRepository', () => ({
  SharePointSupportTeamRepository: jest.fn(),
}));

jest.mock('../../../../src/features/supportOrganization/repositories/SharePointHrmReadRepository', () => ({
  SharePointHrmReadRepository: jest.fn(),
}));

jest.mock('../../../../src/features/supportOrganization/repositories/SharePointTeamScopeRepository', () => ({
  SharePointTeamScopeRepository: jest.fn(),
}));

jest.mock('../../../../src/features/supportAccess/repositories/SharePointPermissionActionRepository', () => ({
  SharePointPermissionActionRepository: jest.fn(),
}));

jest.mock('../../../../src/features/supportAccess/repositories/SharePointPermissionSetRepository', () => ({
  SharePointPermissionSetRepository: jest.fn(),
}));

jest.mock('../../../../src/features/supportAccess/repositories/SharePointPermissionAssignmentRepository', () => ({
  SharePointPermissionAssignmentRepository: jest.fn(),
}));

jest.mock('../../../../src/features/supportOrganization/ui/components/ResponsivePivotHeader', () => {
  const React = require('react');
  return {
    ResponsivePivotHeader: ({ onSelectTab }: any) => React.createElement('button', {
      'aria-label': 'Mở Ma trận Phân quyền',
      onClick: () => onSelectTab('rbac'),
    }),
  };
});

jest.mock('../../../../src/features/supportAccess/ui/components/CreateAssignmentDialog', () => {
  const React = require('react');
  return {
    CreateAssignmentDialog: (props: any) => React.createElement('create-assignment-dialog', props),
  };
});

jest.mock('../../../../src/features/supportAccess/ui/components/PermissionAssignmentListTable', () => {
  const React = require('react');
  return {
    PermissionAssignmentListTable: (props: any) => React.createElement('permission-assignment-list', props),
  };
});

jest.mock('../../../../src/features/supportAccess/ui/components/PermissionCatalogModal', () => ({
  PermissionCatalogModal: () => null,
}));

jest.mock('../../../../src/features/supportAccess/ui/components/PermissionPreviewPanel', () => ({
  PermissionPreviewPanel: () => null,
}));

jest.mock('../../../../src/features/supportAccess/ui/components/DataScopePreviewPanel', () => ({
  DataScopePreviewPanel: () => null,
}));

jest.mock('../../../../src/features/supportOrganization/ui/components/AdmTabHeader', () => ({
  AdmTabHeader: () => null,
}));

jest.mock('../../../../src/features/supportOrganization/ui/components/TssEmployeeListPanel', () => ({
  TssEmployeeListPanel: () => null,
}));

jest.mock('../../../../src/features/supportOrganization/ui/components/SupportTeamMasterDetailPanel', () => ({
  SupportTeamMasterDetailPanel: () => null,
}));

jest.mock('../../../../src/features/supportOrganization/ui/components/RoutingSimulatorPanel', () => ({
  RoutingSimulatorPanel: () => null,
}));

import { AdmHubPage } from '../../../../src/features/supportOrganization/pages/AdmHubPage';

const flushPromises = (): Promise<void> =>
  new Promise((resolve) => setImmediate(resolve));

const flushPageEffects = async (): Promise<void> => {
  await flushPromises();
  await flushPromises();
};

const renderPage = (): ReactTestRenderer => {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(React.createElement(AdmHubPage));
  });
  return renderer;
};

const openRbac = async (renderer: ReactTestRenderer): Promise<void> => {
  await act(async () => {
    renderer.root.findByProps({ 'aria-label': 'Mở Ma trận Phân quyền' }).props.onClick();
    await flushPageEffects();
  });
};

const findDialog = (renderer: ReactTestRenderer) =>
  renderer.root.find((node) => (node.type as any) === 'create-assignment-dialog');

const findAssignmentList = (renderer: ReactTestRenderer) =>
  renderer.root.find((node) => (node.type as any) === 'permission-assignment-list');

describe('AdmHubPage Support Team assignment integration', () => {
  it('passes only active repository teams to the assignment dialog', async () => {
    const renderer = renderPage();
    await openRbac(renderer);

    const dialog = findDialog(renderer);
    expect(dialog.props.teamSuggestionState).toBe('ready');
    expect(dialog.props.teamSuggestions.length).toBeGreaterThan(0);
    expect(dialog.props.teamSuggestions.some((item: any) => item.key === 'TEAM_LEGACY')).toBe(false);
    expect(dialog.props.teamSuggestions.some((item: any) => item.key === 'TEAM_NET_HN')).toBe(true);
    expect(typeof dialog.props.dataScopeCatalogProvider?.search).toBe('function');
  });

  it('rejects inactive and M365 principals before creating an assignment', async () => {
    const renderer = renderPage();
    await openRbac(renderer);
    const dialog = findDialog(renderer);
    const base = {
      permissionSetId: 2,
      permissionSetCode: 'TL_L1',
      dataScopeJson: '{"scopeType":"All"}',
    };

    let inactiveResult: any;
    await act(async () => {
      inactiveResult = await dialog.props.onSave({
        ...base,
        principalType: 'SupportTeam',
        principalKey: 'TEAM_LEGACY',
      });
      await flushPageEffects();
    });
    expect(inactiveResult).toEqual({
      success: false,
      message: 'Đội HTKT không còn khả dụng. Vui lòng chọn lại.',
    });

    let m365Result: any;
    await act(async () => {
      m365Result = await dialog.props.onSave({
        ...base,
        principalType: 'M365Group',
        principalKey: 'mock-group',
      });
      await flushPageEffects();
    });
    expect(m365Result).toEqual({
      success: false,
      message: 'Nhóm M365 đang tạm hoãn triển khai.',
    });
  });

  it('saves the canonical code for an active Support Team', async () => {
    const renderer = renderPage();
    await openRbac(renderer);
    const dialog = findDialog(renderer);

    let result: any;
    await act(async () => {
      result = await dialog.props.onSave({
        principalType: 'SupportTeam',
        principalKey: ' team_net_hn ',
        permissionSetId: 2,
        permissionSetCode: 'TL_L1',
        dataScopeJson: '{"scopeType":"All"}',
      });
      await flushPageEffects();
    });

    expect(result).toEqual({ success: true });
    expect(findAssignmentList(renderer).props.assignments[0].principalKey).toBe('TEAM_NET_HN');
  });
});

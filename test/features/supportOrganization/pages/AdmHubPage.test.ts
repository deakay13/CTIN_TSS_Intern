import * as React from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

jest.mock('@fluentui/react', () => {
  const React = require('react');
  const component = (tag: string) => (props: any) => React.createElement(tag, props, props.children);
  return {
    MessageBar: component('message-bar'),
    MessageBarType: { error: 1, success: 4 },
    Stack: component('stack'),
    keyframes: () => 'adm-test-keyframes',
  };
});

jest.mock('@core/ui', () => {
  const React = require('react');
  return {
    PageLayout: (props: any) => React.createElement('page-layout', props, props.children),
  };
});
jest.mock('@core/ui/page/PageState', () => {
  const React = require('react');
  return { PageState: (props: any) => React.createElement('page-state', props) };
});
jest.mock('@core/ui/AccessDenied', () => {
  const React = require('react');
  return { AccessDenied: (props: any) => React.createElement('access-denied', props) };
});

jest.mock('@core/hooks', () => ({ useIsMobile: () => false }));
jest.mock('@core/ui/Toast', () => ({
  useToast: () => ({ success: jest.fn(), error: jest.fn() }),
}));
jest.mock('@features/layout/dynamicActions', () => ({ useRegisterMobileActions: jest.fn() }));

let mockInitialSearchParams = 'tab=employees';
const mockSearchParamsUpdates: Array<{ value: string; replace: boolean }> = [];

jest.mock('react-router-dom', () => {
  const React = require('react');
  return {
    useSearchParams: () => {
      const [params, setParams] = React.useState(new URLSearchParams(mockInitialSearchParams));
      return [params, (next: any, options?: { replace?: boolean }) => {
        const value = next instanceof URLSearchParams ? next : new URLSearchParams(next);
        mockSearchParamsUpdates.push({
          value: value.toString(),
          replace: options?.replace === true,
        });
        setParams(value);
      }];
    },
  };
});

jest.mock('@core/audit', () => ({
  AuditService: jest.fn(),
  MockAuditRepository: jest.fn(),
  SharePointAuditRepository: jest.fn(),
}));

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
    ResponsivePivotHeader: ({ onSelectTab, items }: any) => React.createElement(
      'responsive-pivot-header',
      { items },
      items.map((item: any) => React.createElement('button', {
        key: item.key,
        'aria-label': `Mở ${item.headerText}`,
        onClick: () => onSelectTab(item.key),
      })),
    ),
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
  DataScopePreviewPanel: (props: any) => {
    const React = require('react');
    return React.createElement('data-scope-preview-panel', props);
  },
}));

jest.mock('../../../../src/features/supportOrganization/ui/components/AdmTabHeader', () => {
  const React = require('react');
  return {
    AdmTabHeader: (props: any) => React.createElement('adm-tab-header', props),
  };
});

jest.mock('../../../../src/features/supportOrganization/ui/components/TssEmployeeListPanel', () => ({
  TssEmployeeListPanel: () => null,
}));

jest.mock('../../../../src/features/supportOrganization/ui/components/SupportTeamMasterDetailPanel', () => ({
  SupportTeamMasterDetailPanel: () => null,
}));

jest.mock('../../../../src/features/supportOrganization/ui/components/RoutingSimulatorPanel', () => ({
  RoutingSimulatorPanel: () => null,
}));

jest.mock('../../../../src/features/supportOrganization/ui/components/EmployeeCapabilityManagementPanel', () => {
  const React = require('react');
  return {
    EmployeeCapabilityManagementPanel: (props: any) => React.createElement('employee-capability-management-panel', props),
  };
});

jest.mock('../../../../src/features/supportOrganization/ui/components/TeamCapabilityWorkspace', () => {
  const React = require('react');
  return {
    TeamCapabilityWorkspace: (props: any) => React.createElement(
      'team-capability-workspace',
      props,
      React.createElement('button', {
        'aria-label': 'Mở Theo nhóm',
        onClick: () => props.onViewChange('teams'),
      }),
      React.createElement('button', {
        'aria-label': 'Mở Toàn bộ năng lực',
        onClick: () => props.onViewChange('capabilities'),
      }),
      props.selectedView === 'teams' ? props.teams : props.capabilities,
    ),
  };
});

import { AdmHubPage } from '../../../../src/features/supportOrganization/pages/AdmHubPage';
import { AdmAccessProvider } from '../../../../src/features/supportAccess/ui/AdmAccessContext';
import { AdmAccessService, AuthorizationService } from '../../../../src/features/supportAccess/services';
import {
  MockPermissionActionRepository,
  MockPermissionAssignmentRepository,
  MockPermissionSetRepository,
} from '../../../../src/features/supportAccess/repositories/mock';
import { SupportTeamRepositoryMock } from '../../../../src/features/supportOrganization/repositories/mocks/SupportTeamRepositoryMock';
import { SupportOrganizationTeamMembershipProvider } from '../../../../src/features/supportOrganization/services/PermissionPreviewPrincipalProviders';
import { useRegisterMobileActions } from '@features/layout/dynamicActions';

const flushPromises = (): Promise<void> =>
  new Promise((resolve) => setImmediate(resolve));

const flushPageEffects = async (): Promise<void> => {
  await flushPromises();
  await flushPromises();
};

const renderPage = async (
  userEmail = 'admin@ctin.vn',
  intakeEmailExclusionsPanel?: React.ReactNode,
): Promise<ReactTestRenderer> => {
  const accessService = new AdmAccessService(
    new AuthorizationService(
      new MockPermissionActionRepository(),
      new MockPermissionSetRepository(),
      new MockPermissionAssignmentRepository(),
    ),
    new SupportOrganizationTeamMembershipProvider(new SupportTeamRepositoryMock()),
  );
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(React.createElement(
      AdmAccessProvider,
      { service: accessService, userEmail },
      React.createElement(AdmHubPage, { intakeEmailExclusionsPanel }),
    ));
    await flushPageEffects();
  });
  return renderer;
};

const openRbac = async (renderer: ReactTestRenderer): Promise<void> => {
  await act(async () => {
    renderer.root.findByProps({ 'aria-label': 'Mở Ma trận Phân quyền' }).props.onClick();
    await flushPageEffects();
  });
};

const openDataScope = async (renderer: ReactTestRenderer): Promise<void> => {
  await act(async () => {
    renderer.root.findByProps({ 'aria-label': 'Mở Phạm vi dữ liệu' }).props.onClick();
    await flushPageEffects();
  });
};

const openCapabilities = async (renderer: ReactTestRenderer): Promise<void> => {
  await act(async () => {
    renderer.root.findByProps({ 'aria-label': 'Mở Nhóm và năng lực' }).props.onClick();
    await flushPageEffects();
    renderer.root.findByProps({ 'aria-label': 'Mở Toàn bộ năng lực' }).props.onClick();
    await flushPageEffects();
  });
};

const findDialog = (renderer: ReactTestRenderer) =>
  renderer.root.find((node) => (node.type as any) === 'create-assignment-dialog');

const findAssignmentList = (renderer: ReactTestRenderer) =>
  renderer.root.find((node) => (node.type as any) === 'permission-assignment-list');

const findDataScopePreview = (renderer: ReactTestRenderer) =>
  renderer.root.find((node) => (node.type as any) === 'data-scope-preview-panel');

describe('AdmHubPage Support Team assignment integration', () => {
  beforeEach(() => {
    mockInitialSearchParams = 'tab=employees';
    mockSearchParamsUpdates.length = 0;
  });

  it('shows the email exclusion tab only with its dedicated ADM action', async () => {
    const panel = React.createElement('email-exclusion-panel');
    const coordinatorRenderer = await renderPage('coordinator@ctin.vn', panel);
    const coordinatorTabs = coordinatorRenderer.root.findByType('responsive-pivot-header' as any).props.items;
    expect(coordinatorTabs.map((item: any) => item.key)).toContain('intake-email-exclusions');

    const teamLeadRenderer = await renderPage('teamlead@ctin.vn', panel);
    const teamLeadTabs = teamLeadRenderer.root.findByType('responsive-pivot-header' as any).props.items;
    expect(teamLeadTabs.map((item: any) => item.key)).not.toContain('intake-email-exclusions');
  });

  it('uses one protected team and capability tab and composes both inner views', async () => {
    const renderer = await renderPage();
    const tabs = renderer.root.findByType('responsive-pivot-header' as any).props.items;

    expect(tabs.map((item: any) => item.headerText)).toContain('Nhóm và năng lực');
    expect(tabs.map((item: any) => item.headerText)).not.toContain('Nhóm Hỗ trợ');
    expect(tabs.map((item: any) => item.headerText)).not.toContain('Ma trận năng lực');

    await act(async () => {
      renderer.root.findByProps({ 'aria-label': 'Mở Nhóm và năng lực' }).props.onClick();
      await flushPageEffects();
    });
    expect(renderer.root.findByType('team-capability-workspace' as any).props.selectedView).toBe('teams');

    await openCapabilities(renderer);
    const capabilityPanel = renderer.root.findByType('employee-capability-management-panel' as any);
    expect(capabilityPanel.props.service).toBeTruthy();
    expect(capabilityPanel.props.mobileActionOwnerKey).toBe('adm:teams:capabilities');
  });

  it('normalizes the legacy capability tab with replace navigation', async () => {
    mockInitialSearchParams = 'tab=capabilities&ticketId=42';

    const renderer = await renderPage();

    expect(renderer.root.findByType('team-capability-workspace' as any).props.selectedView).toBe('capabilities');
    expect(mockSearchParamsUpdates).toContainEqual({
      value: 'tab=teams&ticketId=42&view=capabilities',
      replace: true,
    });
  });

  it('leaves the capability inner view as the sole owner of its mobile action', async () => {
    const renderer = await renderPage();
    await act(async () => {
      renderer.root.findByProps({ 'aria-label': 'Mở Nhóm và năng lực' }).props.onClick();
      await flushPageEffects();
    });
    const registerMobileActions = useRegisterMobileActions as jest.Mock;
    registerMobileActions.mockClear();

    await act(async () => {
      renderer.root.findByProps({ 'aria-label': 'Mở Toàn bộ năng lực' }).props.onClick();
      await flushPageEffects();
    });
    expect(registerMobileActions).not.toHaveBeenCalled();

    await act(async () => {
      renderer.root.findByProps({ 'aria-label': 'Mở Theo nhóm' }).props.onClick();
      await flushPageEffects();
    });
    expect(registerMobileActions).toHaveBeenCalledWith(
      'adm:teams',
      expect.arrayContaining([expect.objectContaining({ id: 'adm:teams:create' })]),
    );
  });

  it('passes only active repository teams to the assignment dialog', async () => {
    const renderer = await renderPage();
    await openRbac(renderer);

    const dialog = findDialog(renderer);
    expect(dialog.props.teamSuggestionState).toBe('ready');
    expect(dialog.props.teamSuggestions.length).toBeGreaterThan(0);
    expect(dialog.props.teamSuggestions.some((team: any) => team.key === 'TEAM_LEGACY')).toBe(false);
    expect(typeof dialog.props.dataScopeCatalogProvider?.search).toBe('function');
  });

  it('rejects inactive and M365 principals before creating an assignment', async () => {
    const renderer = await renderPage();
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
    const renderer = await renderPage();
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

  it('creates independent assignments for every selected user', async () => {
    const renderer = await renderPage();
    await openRbac(renderer);
    const dialog = findDialog(renderer);

    let result: any;
    await act(async () => {
      result = await dialog.props.onSave({
        principalType: 'User',
        principalKey: 'bulk.one@ctin.vn',
        principalKeys: ['bulk.one@ctin.vn', 'bulk.two@ctin.vn'],
        permissionSetId: 2,
        permissionSetCode: 'TL_L1',
        dataScopeJson: '{"scopeType":"All"}',
      });
      await flushPageEffects();
    });

    expect(result).toEqual({ success: true });
    const principalKeys = findAssignmentList(renderer).props.assignments
      .map((assignment: any) => assignment.principalKey);
    expect(principalKeys).toEqual(expect.arrayContaining([
      'bulk.one@ctin.vn',
      'bulk.two@ctin.vn',
    ]));
  });

  it('opens the data scope panel for the exact assignment selected from the RBAC table', async () => {
    const renderer = await renderPage();
    await openRbac(renderer);
    const assignment = findAssignmentList(renderer).props.assignments[0];

    act(() => {
      findAssignmentList(renderer).props.onViewScope(assignment);
    });

    expect(findDataScopePreview(renderer).props.isOpen).toBe(true);
    expect(findDataScopePreview(renderer).props.initialAssignmentId).toBe(assignment.id);

    act(() => {
      findDataScopePreview(renderer).props.onDismiss();
    });

    expect(findDataScopePreview(renderer).props.isOpen).toBe(false);
    expect(findDataScopePreview(renderer).props.initialAssignmentId).toBeUndefined();
  });

  it('opens the standalone data scope tab without combining every assignment', async () => {
    const renderer = await renderPage();
    await openDataScope(renderer);
    const header = renderer.root.find((node) => (node.type as any) === 'adm-tab-header');

    act(() => {
      header.props.onActionClick();
    });

    expect(findDataScopePreview(renderer).props.isOpen).toBe(true);
    expect(findDataScopePreview(renderer).props.initialAssignmentId).toBeUndefined();
  });
});

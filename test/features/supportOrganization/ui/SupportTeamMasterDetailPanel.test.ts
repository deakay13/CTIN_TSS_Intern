if (typeof window === 'undefined') {
  (global as any).requestAnimationFrame = (cb: any): any => setTimeout(cb, 0);
  (global as any).cancelAnimationFrame = (id: any): void => clearTimeout(id);

  const mockStyle: any = {
    sheet: {
      insertRule: (): void => {},
      cssRules: [],
    },
  };
  const mockHead: any = {
    appendChild: (_child: any): any => _child,
    insertBefore: (_newNode: any, _refNode: any): any => _newNode,
    removeChild: (_child: any): void => {},
    querySelector: (_query: string): any => null,
    querySelectorAll: (_query: string): any[] => [],
    contains: (_child: any): boolean => true,
    childNodes: [],
    __events__: {},
  };
  const mockElement: any = {
    style: mockStyle,
    setAttribute: (_name: string, _val: string): void => {},
    removeAttribute: (_name: string): void => {},
    appendChild: (_child: any): void => {},
    insertBefore: (_newNode: any, _refNode: any): any => _newNode,
    removeChild: (_child: any): void => {},
    contains: (_child: any): boolean => true,
    sheet: {
      insertRule: (): void => {},
      cssRules: [],
    },
    __events__: {},
  };
  const mockWindow: any = {
    addEventListener: (): void => {},
    removeEventListener: (): void => {},
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    requestAnimationFrame: (cb: any): any => setTimeout(cb, 0),
    cancelAnimationFrame: (id: any): void => clearTimeout(id),
    innerHeight: 1000,
    innerWidth: 1000,
    navigator: { userAgent: 'node' },
    __events__: {},
  };
  const mockDocument: any = {
    defaultView: mockWindow,
    head: mockHead,
    documentElement: {
      clientWidth: 1000,
      clientHeight: 1000,
      style: mockStyle,
      getAttribute: (_name: string): string | null => null,
      setAttribute: (_name: string, _val: string): void => {},
      removeAttribute: (_name: string): void => {},
      __events__: {},
    },
    getElementsByTagName: (tag: string): any[] => {
      if (tag === 'head') return [mockHead];
      return [];
    },
    createElement: (): any => mockElement,
    body: {
      appendChild: (_child: any): void => {},
      removeChild: (_child: any): void => {},
      __events__: {},
    },
    __events__: {},
  };
  mockHead.ownerDocument = mockDocument;
  mockElement.ownerDocument = mockDocument;
  mockDocument.documentElement.ownerDocument = mockDocument;
  mockDocument.body.ownerDocument = mockDocument;

  (global as any).window = mockWindow;
  (global as any).navigator = mockWindow.navigator;
  (global as any).document = mockDocument;
}

import * as React from 'react';
import { act, create } from 'react-test-renderer';
import { SupportTeamMasterDetailPanel } from '../../../../src/features/supportOrganization/ui/components/SupportTeamMasterDetailPanel';
import { SupportTeamViewModel } from '../../../../src/features/supportOrganization/ui/viewModels/SupportTeamViewModel';
import { SupportOrganizationService } from '../../../../src/features/supportOrganization/services/SupportOrganizationService';
import { SupportTeamRepositoryMock } from '../../../../src/features/supportOrganization/repositories/mocks/SupportTeamRepositoryMock';
import { TssEmployeeRepositoryMock } from '../../../../src/features/supportOrganization/repositories/mocks/TssEmployeeRepositoryMock';
import { HrmReadRepositoryMock } from '../../../../src/features/supportOrganization/repositories/mocks/HrmReadRepositoryMock';
import { MockTeamScopeRepository } from '../../../../src/features/supportOrganization/repositories/MockTeamScopeRepository';
import { RoutingService } from '../../../../src/features/supportOrganization/services/RoutingService';
import { setResponsiveMode, ResponsiveMode } from '@fluentui/react';
import { RoutingSimulatorPanel } from '../../../../src/features/supportOrganization/ui/components/RoutingSimulatorPanel';
import { ToastProvider } from '../../../../src/core/ui/Toast';
import { TeamScopeReferenceService } from '../../../../src/features/supportOrganization/services/TeamScopeReferenceService';
import { MockTeamScopeReferenceRepository } from '../../../../src/features/supportOrganization/repositories/MockTeamScopeReferenceRepository';

describe('SupportTeamMasterDetailPanel - Routing Simulator Integration', () => {
  beforeAll(() => {
    setResponsiveMode(ResponsiveMode.large);
  });

  it('renders "Mô phỏng Gợi ý Team" button and opens RoutingSimulatorPanel when clicked', async () => {
    const employeeRepo = new TssEmployeeRepositoryMock();
    const teamRepo = new SupportTeamRepositoryMock();
    const hrmRepo = new HrmReadRepositoryMock();
    const service = new SupportOrganizationService(employeeRepo, teamRepo, hrmRepo);
    const scopeRepo = new MockTeamScopeRepository();
    const routingService = new RoutingService(scopeRepo, teamRepo);
    const vm = new SupportTeamViewModel(service, routingService, scopeRepo);

    let component: any;
    await act(async () => {
      component = create(React.createElement(ToastProvider, null, React.createElement(SupportTeamMasterDetailPanel, { viewModel: vm })));
    });

    const root = component.root.findByType(SupportTeamMasterDetailPanel);
    const syncButtons = root.findAllByProps({ text: 'Mô phỏng Gợi ý Team' });
    expect(syncButtons.length).toBeGreaterThan(0);
    const syncButton = syncButtons[0];

    // Verify initial closed state of RoutingSimulatorPanel
    const syncPanelBefore = root.findByType(RoutingSimulatorPanel);
    expect(syncPanelBefore.props.isOpen).toBe(false);

    // Click button to open panel
    await act(async () => {
      syncButton.props.onClick();
    });

    const syncPanelAfter = root.findByType(RoutingSimulatorPanel);
    expect(syncPanelAfter.props.isOpen).toBe(true);
  });

  it.each([
    ['mobile', ResponsiveMode.small],
    ['tablet', ResponsiveMode.medium],
    ['desktop', ResponsiveMode.large],
  ])('does not render team Region or Domain fields at the %s checkpoint', async (_label, mode) => {
    setResponsiveMode(mode);
    const employeeRepo = new TssEmployeeRepositoryMock();
    const teamRepo = new SupportTeamRepositoryMock();
    const service = new SupportOrganizationService(employeeRepo, teamRepo, new HrmReadRepositoryMock());
    const scopeRepo = new MockTeamScopeRepository();
    const referenceService = new TeamScopeReferenceService(new MockTeamScopeReferenceRepository());
    const vm = new SupportTeamViewModel(
      service,
      new RoutingService(scopeRepo, teamRepo, referenceService),
      scopeRepo,
    );
    vm.createNewTeam();

    let component: any;
    await act(async () => {
      component = create(React.createElement(
        ToastProvider,
        null,
        React.createElement(SupportTeamMasterDetailPanel, {
          viewModel: vm,
          scopeReferenceService: referenceService,
          canManageRouting: true,
        }),
      ));
    });

    const labeledFields = component.root.findAll((node: any) =>
      node.props?.label === 'Khu vực' || node.props?.label === 'Lĩnh vực hỗ trợ' || node.props?.label === 'Chuyên môn hỗ trợ');
    expect(labeledFields.some((node: any) => node.props.label === 'Khu vực' && node.props.required)).toBe(false);
    expect(labeledFields.some((node: any) => node.props.label === 'Lĩnh vực hỗ trợ')).toBe(false);
    expect(labeledFields.some((node: any) => node.props.label === 'Chuyên môn hỗ trợ')).toBe(false);
  });

  it('renders responsive detail container with boxSizing border-box, minWidth 0, and horizontal scrollable tabs', async () => {
    const employeeRepo = new TssEmployeeRepositoryMock();
    const teamRepo = new SupportTeamRepositoryMock();
    const service = new SupportOrganizationService(employeeRepo, teamRepo, new HrmReadRepositoryMock());
    const scopeRepo = new MockTeamScopeRepository();
    const referenceService = new TeamScopeReferenceService(new MockTeamScopeReferenceRepository());
    const vm = new SupportTeamViewModel(
      service,
      new RoutingService(scopeRepo, teamRepo, referenceService),
      scopeRepo,
    );
    vm.createNewTeam();

    let component: any;
    await act(async () => {
      component = create(React.createElement(
        ToastProvider,
        null,
        React.createElement(SupportTeamMasterDetailPanel, {
          viewModel: vm,
          scopeReferenceService: referenceService,
          canManageRouting: true,
        }),
      ));
    });

    const detailPanel = component.root.findByProps({ className: 'support-team-detail' });
    expect(detailPanel.props.style.boxSizing).toBe('border-box');
    expect(detailPanel.props.style.minWidth).toBe(0);
    expect(detailPanel.props.style.maxWidth).toBe('100%');

    // Find ResponsivePivotHeader tab scroll container (which hides scrollbar and allows horizontal swipe/drag)
    const scrollableTabWrapper = component.root.findAll((node: any) =>
      node.props?.className === 'adm-tab-scroll-container' && node.props?.style?.overflowX === 'auto'
    );
    expect(scrollableTabWrapper.length).toBeGreaterThan(0);

    // Verify detail tab items
    const generalTabBtn = component.root.findByProps({ 'data-tab-key': 'general' });
    const membersTabBtn = component.root.findByProps({ 'data-tab-key': 'members' });
    expect(generalTabBtn).toBeDefined();
    expect(membersTabBtn).toBeDefined();

    // Verify initial tab is general
    expect(component.root.findAllByProps({ 'data-testid': 'team-general-fields' }).length).toBeGreaterThan(0);

    // Switch to members tab
    await act(async () => {
      membersTabBtn.props.onClick();
    });
    expect(component.root.findAllByProps({ 'data-testid': 'team-general-fields' })).toHaveLength(0);
  });
});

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
import { HrmSyncPanel } from '../../../../src/features/supportOrganization/ui/components/HrmSyncPanel';
import { setResponsiveMode, ResponsiveMode } from '@fluentui/react';

describe('SupportTeamMasterDetailPanel - HRM Sync Integration', () => {
  beforeAll(() => {
    setResponsiveMode(ResponsiveMode.large);
  });

  it('renders "Đồng bộ từ HRM" button and opens HrmSyncPanel when clicked', async () => {
    const employeeRepo = new TssEmployeeRepositoryMock();
    const teamRepo = new SupportTeamRepositoryMock();
    const hrmRepo = new HrmReadRepositoryMock();
    const service = new SupportOrganizationService(employeeRepo, teamRepo, hrmRepo);
    const scopeRepo = new MockTeamScopeRepository();
    const routingService = new RoutingService(scopeRepo, teamRepo);
    const vm = new SupportTeamViewModel(service, routingService, scopeRepo);

    let component: any;
    await act(async () => {
      component = create(React.createElement(SupportTeamMasterDetailPanel, { viewModel: vm }));
    });

    const root = component.root;
    const syncButton = root.findByProps({ text: 'Đồng bộ từ HRM' });
    expect(syncButton).toBeDefined();

    // Verify initial closed state of HrmSyncPanel
    const syncPanelBefore = root.findByType(HrmSyncPanel);
    expect(syncPanelBefore.props.isOpen).toBe(false);

    // Click button to open panel
    await act(async () => {
      syncButton.props.onClick();
    });

    const syncPanelAfter = root.findByType(HrmSyncPanel);
    expect(syncPanelAfter.props.isOpen).toBe(true);
  });
});

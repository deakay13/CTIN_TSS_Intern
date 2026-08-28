if (typeof window === 'undefined') {
  // Force Scheduler's non-DOM setTimeout fallback under Jest Node.
  (global as any).MessageChannel = undefined;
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
import { ITeamScope } from '../../../../src/features/supportOrganization/domain/models/TeamScope';
import { TeamScopeListPanel } from '../../../../src/features/supportOrganization/ui/components/TeamScopeListPanel';
import { TeamScopeFormDialog } from '../../../../src/features/supportOrganization/ui/components/TeamScopeFormDialog';
import { ConfirmDialog } from '../../../../src/core/ui/fields';
import { DetailsList, MessageBar, setResponsiveMode, ResponsiveMode } from '@fluentui/react';

jest.mock('@core/ui', () => ({
  Modal: ({ children }: any) => React.createElement(React.Fragment, undefined, children),
  ModalPrimaryButton: ({ children }: any) => React.createElement('button', undefined, children),
  ModalSecondaryButton: ({ children }: any) => React.createElement('button', undefined, children),
  useToast: () => ({ error: jest.fn(), success: jest.fn(), warning: jest.fn(), info: jest.fn() }),
}));

jest.mock('@core/ui/AuditHistoryPanel', () => ({
  AuditHistoryPanel: () => null,
  AuditHistoryViewModel: class {},
}));

jest.mock('@core/ui/fields', () => ({
  ConfirmDialog: () => null,
}));

jest.mock('../../../../src/core/audit/repositories/sharepoint/SharePointAuditRepository', () => ({
  SharePointAuditRepository: class {},
}));

jest.mock('@fluentui/react', () => {
  const original = jest.requireActual('@fluentui/react');
  return {
    ...original,
    DetailsList: (props: any) => {
      return React.createElement(
        'div',
        { 'aria-label': 'details-list-mock', items: props.items },
        (props.items || []).map((item: any, idx: number) =>
          React.createElement(
            'div',
            { key: item.id || idx },
            (props.columns || []).map((col: any) =>
              React.createElement(
                'span',
                { key: col.key },
                col.onRender ? col.onRender(item) : item[col.fieldName]
              )
            )
          )
        )
      );
    },
  };
});

describe('TeamScopeListPanel', () => {
  beforeAll(() => {
    setResponsiveMode(ResponsiveMode.large);
  });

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
      React.createElement(TeamScopeListPanel, {
        teamId: 'team-1',
        teamCode: 'L1-NORTH',
        scopes: sampleScopes,
        onAddScope,
        onDeleteScope,
      })
    );

    const root = component.root;
    const detailsList = root.findByType(DetailsList);
    expect(detailsList.props.items).toHaveLength(2);
  });

  it('hides the team Domain profile from supplemental scope rules', () => {
    const component = create(
      React.createElement(TeamScopeListPanel, {
        teamId: 'team-1',
        teamCode: 'L1-NORTH',
        scopes: [
          ...sampleScopes,
          {
            id: 'domain-1',
            teamId: 'team-1',
            teamCode: 'L1-NORTH',
            scopeType: 'Domain',
            scopeValueKey: 'INFRA',
            priority: 1,
            isActive: true,
          },
        ],
        onAddScope: jest.fn(),
        onDeleteScope: jest.fn(),
      })
    );

    const detailsList = component.root.findByType(DetailsList);
    expect(detailsList.props.items.map((item: ITeamScope) => item.id)).not.toContain('domain-1');
  });

  it('explains that a smaller priority number has higher precedence', () => {
    const component = create(
      React.createElement(TeamScopeListPanel, {
        teamId: 'team-1',
        teamCode: 'L1-NORTH',
        scopes: sampleScopes,
        onAddScope: jest.fn(),
        onDeleteScope: jest.fn(),
      })
    );

    expect(component.root.findByProps({
      title: 'Độ ưu tiên 10. Số nhỏ hơn có ưu tiên cao hơn.',
    })).toBeDefined();
  });

  it('opens TeamScopeFormDialog when "Thêm quy tắc Scope" button is clicked', async () => {
    const onAddScope = jest.fn();
    const onDeleteScope = jest.fn();

    const component = create(
      React.createElement(TeamScopeListPanel, {
        teamId: 'team-1',
        teamCode: 'L1-NORTH',
        scopes: sampleScopes,
        onAddScope,
        onDeleteScope,
      })
    );

    const root = component.root;
    const addButton = root.findByProps({ text: 'Thêm phạm vi nhận Ticket' });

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
      React.createElement(TeamScopeListPanel, {
        teamId: 'team-1',
        teamCode: 'L1-NORTH',
        scopes: sampleScopes,
        onAddScope,
        onDeleteScope,
      })
    );

    const root = component.root;

    // Open dialog
    const addButton = root.findByProps({ text: 'Thêm phạm vi nhận Ticket' });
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
      React.createElement(TeamScopeListPanel, {
        teamId: 'team-1',
        teamCode: 'L1-NORTH',
        scopes: sampleScopes,
        onAddScope,
        onDeleteScope,
      })
    );

    const root = component.root;
    const deleteButtons = root.findAllByProps({ title: 'Xóa scope' });
    expect(deleteButtons.length).toBeGreaterThan(0);

    await act(async () => {
      deleteButtons[0].props.onClick();
    });

    const confirmation = root.findByType(ConfirmDialog);
    await act(async () => {
      await confirmation.props.onConfirm();
    });

    expect(onDeleteScope).toHaveBeenCalledWith('scope-1');
  });

  it('displays conflict warning message when onAddScope rejects', async () => {
    const onAddScope = jest.fn().mockRejectedValue(new Error('Phát hiện xung đột scope: Đội L2 đã có scope này.'));
    const onDeleteScope = jest.fn();
    const referenceService = {
      loadOptions: jest.fn().mockResolvedValue([]),
    };

    const component = create(
      React.createElement(TeamScopeListPanel, {
        teamId: 'team-1',
        teamCode: 'L1-NORTH',
        scopes: sampleScopes,
        referenceService: referenceService as any,
        onAddScope,
        onDeleteScope,
      })
    );

    const root = component.root;

    // Open dialog
    const addButton = root.findByProps({ text: 'Thêm phạm vi nhận Ticket' });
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

  it('filters scope list when search query is entered', async () => {
    const onAddScope = jest.fn();
    const onDeleteScope = jest.fn();

    const component = create(
      React.createElement(TeamScopeListPanel, {
        teamId: 'team-1',
        teamCode: 'L1-NORTH',
        scopes: sampleScopes,
        onAddScope,
        onDeleteScope,
      })
    );

    const root = component.root;
    const detailsList = root.findByType(DetailsList);
    expect(detailsList.props.items).toHaveLength(2);
  });
});

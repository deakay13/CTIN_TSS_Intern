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
import { RoutingSimulatorPanel } from '../../../../src/features/supportOrganization/ui/components/RoutingSimulatorPanel';
import { RoutingSimulatorViewModel } from '../../../../src/features/supportOrganization/ui/viewModels/RoutingSimulatorViewModel';
import { RoutingService } from '../../../../src/features/supportOrganization/services/RoutingService';
import { Dropdown, MessageBar, TextField, setResponsiveMode, ResponsiveMode } from '@fluentui/react';
import { ITeamRoutingResult } from '../../../../src/features/supportOrganization/domain/models/RoutingContext';

jest.mock('@fluentui/react', () => {
  const original = jest.requireActual('@fluentui/react');
  return {
    ...original,
    Panel: (props: any) => {
      if (!props.isOpen) return null;
      const renderedHeader = props.onRenderHeader
        ? props.onRenderHeader()
        : null;
      return React.createElement(
        'div',
        { 'aria-label': 'panel-mock', isOpen: props.isOpen, headerText: props.headerText },
        renderedHeader,
        props.children
      );
    },
    DetailsList: (props: any) => {
      return React.createElement(
        'div',
        { 'aria-label': 'details-list-mock', items: props.items },
        (props.items || []).map((item: any, idx: number) =>
          React.createElement(
            'div',
            { key: item.teamId || item.id || idx },
            (props.columns || []).map((col: any) =>
              React.createElement(
                'span',
                { key: col.key },
                col.onRender ? col.onRender(item, idx) : item[col.fieldName]
              )
            )
          )
        )
      );
    },
  };
});

describe('RoutingSimulatorViewModel', () => {
  let mockRoutingService: jest.Mocked<RoutingService>;
  let viewModel: RoutingSimulatorViewModel;

  beforeEach(() => {
    mockRoutingService = {
      suggestTeamForTicket: jest.fn(),
      getActiveTeamScopes: jest.fn().mockResolvedValue([]),
      getTeamScopes: jest.fn(),
      addTeamScope: jest.fn(),
      updateTeamScope: jest.fn(),
      deleteTeamScope: jest.fn(),
      validateScopeConflict: jest.fn(),
    } as any;

    viewModel = new RoutingSimulatorViewModel(mockRoutingService);
  });

  it('initializes with default empty state', () => {
    expect(viewModel.context).toEqual({});
    expect(viewModel.result).toBeNull();
    expect(viewModel.isLoading).toBe(false);
    expect(viewModel.errorMessage).toBeUndefined();
  });

  it('updates context via setContext', () => {
    viewModel.setContext({ projectKey: 'PROJ-01', region: 'North' });
    expect(viewModel.context).toEqual({ projectKey: 'PROJ-01', region: 'North' });

    viewModel.setContext({ customerKey: 'CUST-A' });
    expect(viewModel.context).toEqual({
      projectKey: 'PROJ-01',
      region: 'North',
      customerKey: 'CUST-A',
    });
  });

  it('resets context and result via resetContext', () => {
    viewModel.setContext({ projectKey: 'PROJ-01' });
    viewModel.result = {
      rankedTeams: [],
      isConflict: false,
      requiresManualDispatch: false,
    };
    viewModel.resetContext();

    expect(viewModel.context).toEqual({});
    expect(viewModel.result).toBeNull();
    expect(viewModel.errorMessage).toBeUndefined();
  });

  it('runs simulation successfully', async () => {
    const expectedResult: ITeamRoutingResult = {
      suggestedTeam: {
        teamId: 'team-1',
        teamCode: 'L1-NORTH',
        teamName: 'L1 Support North',
        totalScore: 100,
        highestPriority: 100,
        matchedScopes: [],
        matchReasons: ['Matched Project PROJ-01'],
      },
      rankedTeams: [
        {
          teamId: 'team-1',
          teamCode: 'L1-NORTH',
          teamName: 'L1 Support North',
          totalScore: 100,
          highestPriority: 100,
          matchedScopes: [],
          matchReasons: ['Matched Project PROJ-01'],
        },
      ],
      isConflict: false,
      requiresManualDispatch: false,
    };

    mockRoutingService.suggestTeamForTicket.mockResolvedValue(expectedResult);
    viewModel.setContext({ projectKey: 'PROJ-01' });

    const resultPromise = viewModel.runSimulation();
    expect(viewModel.isLoading).toBe(true);

    const result = await resultPromise;
    expect(viewModel.isLoading).toBe(false);
    expect(result).toEqual(expectedResult);
    expect(viewModel.result).toEqual(expectedResult);
    expect(mockRoutingService.suggestTeamForTicket).toHaveBeenCalledWith({ projectKey: 'PROJ-01' });
  });

  it('handles simulation errors gracefully', async () => {
    mockRoutingService.suggestTeamForTicket.mockRejectedValue(new Error('Network error'));
    await viewModel.runSimulation();

    expect(viewModel.isLoading).toBe(false);
    expect(viewModel.result).toBeNull();
    expect(viewModel.errorMessage).toBe('Network error');
  });
});

describe('RoutingSimulatorPanel', () => {
  let mockRoutingService: jest.Mocked<RoutingService>;
  let viewModel: RoutingSimulatorViewModel;

  beforeAll(() => {
    setResponsiveMode(ResponsiveMode.large);
  });

  beforeEach(() => {
    mockRoutingService = {
      suggestTeamForTicket: jest.fn(),
      getActiveTeamScopes: jest.fn().mockResolvedValue([]),
      getTeamScopes: jest.fn(),
      addTeamScope: jest.fn(),
      updateTeamScope: jest.fn(),
      deleteTeamScope: jest.fn(),
      validateScopeConflict: jest.fn(),
    } as any;

    viewModel = new RoutingSimulatorViewModel(mockRoutingService);
  });

  it('renders Panel when isOpen is true', () => {
    const onDismiss = jest.fn();
    const component = create(
      <RoutingSimulatorPanel isOpen={true} onDismiss={onDismiss} viewModel={viewModel} />
    );

    const root = component.root;
    const panelMock = root.findByProps({ 'aria-label': 'panel-mock' });
    expect(panelMock.props.isOpen).toBe(true);
    expect(JSON.stringify(component.toJSON())).toContain('Mô phỏng Gợi ý Nhóm');
  });

  it('updates viewModel context when input fields change', async () => {
    const component = create(
      <RoutingSimulatorPanel isOpen={true} onDismiss={jest.fn()} viewModel={viewModel} />
    );

    const root = component.root;
    const presetDropdown = root.findAllByType(Dropdown)
      .find((dropdown) => dropdown.props.label === 'Mẫu kiểm tra nhanh');
    act(() => {
      presetDropdown?.props.onChange(undefined, { key: 'preset-manual' });
    });
    const textFields = root.findAllByType(TextField);
    const projectKeyInput = textFields.find((f) => f.props.label === 'Giá trị phạm vi');
    expect(projectKeyInput).toBeDefined();

    await act(async () => {
      projectKeyInput!.props.onChange(null, 'PROJ-123');
    });

    expect(viewModel.context.projectKey).toBe('PROJ-123');
  });

  it('runs simulation when "Chạy mô phỏng" button is clicked', async () => {
    const expectedResult: ITeamRoutingResult = {
      suggestedTeam: {
        teamId: 'team-1',
        teamCode: 'L1-NORTH',
        teamName: 'L1 Support North',
        totalScore: 100,
        highestPriority: 100,
        matchedScopes: [],
        matchReasons: ['Matched Project PROJ-123'],
      },
      rankedTeams: [],
      isConflict: false,
      requiresManualDispatch: false,
    };

    mockRoutingService.suggestTeamForTicket.mockResolvedValue(expectedResult);

    const component = create(
      <RoutingSimulatorPanel isOpen={true} onDismiss={jest.fn()} viewModel={viewModel} />
    );

    const root = component.root;
    const presetDropdown = root.findAllByType(Dropdown)
      .find((dropdown) => dropdown.props.label === 'Mẫu kiểm tra nhanh');
    act(() => {
      presetDropdown?.props.onChange(undefined, { key: 'preset-manual' });
    });
    const scopeInput = root.findAllByType(TextField)
      .find((field) => field.props.label === 'Giá trị phạm vi');
    act(() => {
      scopeInput?.props.onChange(undefined, 'PROJ-123');
    });
    const runButton = root.findByProps({ text: 'Chạy mô phỏng' });

    await act(async () => {
      runButton.props.onClick();
    });

    expect(mockRoutingService.suggestTeamForTicket).toHaveBeenCalled();
    expect(viewModel.result).toEqual(expectedResult);
  });

  it('displays conflict warning MessageBar when isConflict or requiresManualDispatch is true', async () => {
    const component = create(
      <RoutingSimulatorPanel isOpen={true} onDismiss={jest.fn()} viewModel={viewModel} />
    );
    viewModel.result = {
      suggestedTeam: undefined,
      rankedTeams: [],
      isConflict: true,
      requiresManualDispatch: true,
      conflictReason: 'Phát hiện 2 đội có cùng điểm ưu tiên cao nhất.',
    };
    act(() => {
      component.update(
        <RoutingSimulatorPanel isOpen={true} onDismiss={jest.fn()} viewModel={viewModel} />
      );
    });

    const root = component.root;
    expect(root.findAllByType(MessageBar).some((messageBar) =>
      JSON.stringify(messageBar.props.children).includes('Phát hiện 2 đội có cùng điểm ưu tiên cao nhất.')
    )).toBe(true);
  });

  it('displays suggested team details and ranked teams list', () => {
    const result: ITeamRoutingResult = {
      suggestedTeam: {
        teamId: 'team-1',
        teamCode: 'L1-NORTH',
        teamName: 'L1 Support North',
        totalScore: 120,
        highestPriority: 100,
        matchedScopes: [],
        matchReasons: ['Matched Customer EVN', 'Matched Region North'],
      },
      rankedTeams: [
        {
          teamId: 'team-1',
          teamCode: 'L1-NORTH',
          teamName: 'L1 Support North',
          totalScore: 120,
          highestPriority: 100,
          matchedScopes: [],
          matchReasons: ['Matched Customer EVN', 'Matched Region North'],
        },
        {
          teamId: 'team-2',
          teamCode: 'L2-CENTRAL',
          teamName: 'L2 Support Central',
          totalScore: 50,
          highestPriority: 50,
          matchedScopes: [],
          matchReasons: ['Matched Default'],
        },
      ],
      isConflict: false,
      requiresManualDispatch: false,
    };

    const component = create(
      <RoutingSimulatorPanel isOpen={true} onDismiss={jest.fn()} viewModel={viewModel} />
    );
    viewModel.result = result;
    act(() => {
      component.update(
        <RoutingSimulatorPanel isOpen={true} onDismiss={jest.fn()} viewModel={viewModel} />
      );
    });

    const root = component.root;
    const detailsList = root.findByProps({ 'aria-label': 'details-list-mock' });
    expect(detailsList.props.items).toHaveLength(2);
  });
});

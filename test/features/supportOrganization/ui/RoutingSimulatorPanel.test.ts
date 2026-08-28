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
import { RoutingSimulatorPanel } from '../../../../src/features/supportOrganization/ui/components/RoutingSimulatorPanel';
import { RoutingSimulatorViewModel } from '../../../../src/features/supportOrganization/ui/viewModels/RoutingSimulatorViewModel';
import { RoutingService } from '../../../../src/features/supportOrganization/services/RoutingService';
import {
  ChoiceGroup,
  Dropdown,
  MessageBar,
  TextField,
  setResponsiveMode,
  ResponsiveMode,
} from '@fluentui/react';
import { ITeamRoutingResult } from '../../../../src/features/supportOrganization/domain/models/RoutingContext';
import { ITeamScope } from '../../../../src/features/supportOrganization/domain/models/TeamScope';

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
    expect((viewModel as any).simulationMode).toBe('singleScope');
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

  it('maps active non-default scopes into editable routing presets', async () => {
    const activeScopes: ITeamScope[] = [
      {
        id: 'project-1',
        teamId: 'team-1',
        teamCode: 'TEAM-NET-HN',
        scopeType: 'Project',
        scopeValueKey: 'PROJ-CRM',
        priority: 1,
        isActive: true,
      },
      {
        id: 'default-1',
        teamId: 'team-2',
        teamCode: 'TEAM-OPS',
        scopeType: 'Default',
        priority: 99,
        isActive: true,
      },
      {
        id: 'inactive-1',
        teamId: 'team-3',
        teamCode: 'TEAM-OLD',
        scopeType: 'Customer',
        scopeValueKey: 'CUST-OLD',
        priority: 1,
        isActive: false,
      },
    ];
    mockRoutingService.getActiveTeamScopes.mockResolvedValue(activeScopes);

    await viewModel.loadPresets();

    expect(viewModel.presets.map(preset => preset.key)).toEqual([
      'preset-default-fallback',
      'preset-no-match',
      'preset-manual',
      'scope-project-1',
    ]);
    expect(viewModel.presets[2]).toMatchObject({
      key: 'preset-manual',
      kind: 'manual',
    });
    expect(viewModel.presets[1].text).toBe(
      'Kiểm tra không có quy tắc cụ thể khớp'
    );
    expect(viewModel.presets[3]).toMatchObject({
      text: '[TEAM-NET-HN] · Dự án: PROJ-CRM',
      kind: 'scope',
      context: { projectKey: 'PROJ-CRM' },
      summary: {
        teamId: 'team-1',
        teamCode: 'TEAM-NET-HN',
        scopeType: 'Project',
        scopeValueKey: 'PROJ-CRM',
        priority: 1,
      },
    });
  });

  it('applies a selected preset without starting routing', () => {
    viewModel.presets = [{
      key: 'scope-project-1',
      text: 'TEAM-NET-HN · Dự án: PROJ-CRM',
      kind: 'scope',
      context: { projectKey: 'PROJ-CRM' },
    }];

    viewModel.applyPreset('scope-project-1');

    expect(viewModel.context).toEqual({ projectKey: 'PROJ-CRM' });
    expect(viewModel.result).toBeNull();
    expect(mockRoutingService.suggestTeamForTicket).not.toHaveBeenCalled();
  });

  it('retains system presets when active scopes cannot load', async () => {
    mockRoutingService.getActiveTeamScopes.mockRejectedValue(new Error('SharePoint timeout'));

    await viewModel.loadPresets();

    expect(viewModel.presets.map(preset => preset.key)).toEqual([
      'preset-default-fallback',
      'preset-no-match',
      'preset-manual',
    ]);
    expect(viewModel.presetErrorMessage).toBe(
      'Không thể tải mẫu kiểm tra từ phạm vi nhận Ticket.'
    );
  });

  it('maps one manual scope to context and requires a value before it can run', () => {
    viewModel.applyPreset('preset-manual');
    expect(viewModel.canRunSimulation).toBe(false);

    viewModel.setManualScopeValue(' PRJ01 ');
    expect(viewModel.context).toEqual({ projectKey: 'PRJ01' });
    expect(viewModel.canRunSimulation).toBe(true);

    viewModel.setManualScopeType('Region');
    expect(viewModel.context).toEqual({});
    viewModel.setManualScopeValue('Central');
    expect(viewModel.context).toEqual({ region: 'Central' });
  });

  it('requires Region, Domain and Specialization in full mode and clears context when returning', () => {
    viewModel.applyPreset('preset-manual');
    viewModel.setManualScopeValue('PRJ01');

    viewModel.setSimulationMode('fullContext');
    expect(viewModel.context).toEqual({ projectKey: 'PRJ01' });
    expect(viewModel.canRunSimulation).toBe(false);

    viewModel.setContext({ region: 'Miền Nam', domainKey: 'INFRA', specializationKey: 'SYS-SRV-OS' });
    expect(viewModel.canRunSimulation).toBe(true);

    viewModel.setContext({ customerKey: 'CUST-EVN' });
    viewModel.setSimulationMode('singleScope');
    expect(viewModel.context).toEqual({});
    expect(viewModel.selectedPresetKey).toBeUndefined();
  });

  it('keeps the current mode when resetting inputs', () => {
    viewModel.setSimulationMode('fullContext');
    viewModel.setContext({ projectKey: 'PRJ01' });
    viewModel.resetContext();

    expect(viewModel.simulationMode).toBe('fullContext');
    expect(viewModel.context).toEqual({});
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

  afterEach(() => {
    setResponsiveMode(ResponsiveMode.large);
  });

  it('renders Panel when isOpen is true', () => {
    const onDismiss = jest.fn();
    const component = create(
      React.createElement(RoutingSimulatorPanel, {
        isOpen: true,
        onDismiss,
        viewModel,
      })
    );

    const root = component.root;
    const panelMock = root.findByProps({ 'aria-label': 'panel-mock' });
    expect(panelMock.props.isOpen).toBe(true);
  });

  it.each([
    ['mobile', ResponsiveMode.small],
    ['tablet', ResponsiveMode.medium],
    ['desktop', ResponsiveMode.large],
  ])(
    'states the manual-context boundary at the %s checkpoint',
    (_checkpoint, responsiveMode) => {
      setResponsiveMode(responsiveMode);
      const component = create(
        React.createElement(RoutingSimulatorPanel, {
          isOpen: true,
          onDismiss: jest.fn(),
          viewModel,
        })
      );

      const rendered = JSON.stringify(component.toJSON());
      expect(rendered).toContain(
        'Nhập dữ liệu mô phỏng; không đọc, phân công hay cập nhật Ticket.'
      );
      expect(component.root.findByType('h2').children).toContain('Mô phỏng Gợi ý Nhóm');
      component.unmount();
    }
  );

  it.each([
    ['mobile', ResponsiveMode.small],
    ['tablet', ResponsiveMode.medium],
    ['desktop', ResponsiveMode.large],
  ])(
    'renders quick presets at the %s checkpoint',
    (_checkpoint, responsiveMode) => {
      setResponsiveMode(responsiveMode);
      viewModel.presets = [{
        key: 'scope-project-1',
        text: 'TEAM-NET-HN · Dự án: PROJ-CRM',
        kind: 'scope',
        context: { projectKey: 'PROJ-CRM' },
      }];
      jest.spyOn(viewModel, 'loadPresets').mockResolvedValue(undefined);

      const component = create(
        React.createElement(RoutingSimulatorPanel, {
          isOpen: true,
          onDismiss: jest.fn(),
          viewModel,
        })
      );

      const rendered = JSON.stringify(component.toJSON());
      expect(rendered).toContain('Mẫu kiểm tra nhanh');
      const presetDropdown = component.root
        .findAllByType(Dropdown)
        .find(dropdown => dropdown.props.label === 'Mẫu kiểm tra nhanh');
      expect(presetDropdown?.props.options).toContainEqual({
        key: 'scope-project-1',
        text: 'TEAM-NET-HN · Dự án: PROJ-CRM',
      });
      component.unmount();
    }
  );

  it('starts in quick mode and hides full ticket context fields', () => {
    const component = create(
      React.createElement(RoutingSimulatorPanel, {
        isOpen: true,
        onDismiss: jest.fn(),
        viewModel,
      })
    );

    expect(component.root.findAllByType(ChoiceGroup)).toHaveLength(1);
    expect(JSON.stringify(component.toJSON())).toContain('Kiểm tra theo quy tắc đã cấu hình');
    expect(JSON.stringify(component.toJSON())).not.toContain('Mã khách hàng');
    component.unmount();
  });

  it('shows all ticket fields in full mode and retains the selected quick context', () => {
    const component = create(
      React.createElement(RoutingSimulatorPanel, {
        isOpen: true,
        onDismiss: jest.fn(),
        viewModel,
      })
    );
    act(() => {
      viewModel.applyPreset('preset-manual');
      viewModel.setManualScopeValue('PRJ01');
      component.root.findByType(ChoiceGroup).props.onChange(undefined, { key: 'fullContext' });
    });

    expect(viewModel.context).toEqual({ projectKey: 'PRJ01' });
    const labels = component.root.findAllByType(TextField).map(field => field.props.label);
    expect(labels).toEqual(expect.arrayContaining([
      'Mã dự án',
      'Mã khách hàng',
      'Mức cam kết dịch vụ',
      'Mức độ sự cố',
    ]));
    expect(JSON.stringify(component.toJSON())).toContain(
      'Khu vực, Lĩnh vực và Chuyên môn là bắt buộc; các thuộc tính còn lại dùng để xếp hạng bổ sung.'
    );
    component.unmount();
  });

  it('applies a quick preset without running routing', () => {
    viewModel.presets = [{
      key: 'scope-project-1',
      text: 'TEAM-NET-HN · Dự án: PROJ-CRM',
      kind: 'scope',
      context: { projectKey: 'PROJ-CRM' },
    }];
    jest.spyOn(viewModel, 'loadPresets').mockResolvedValue(undefined);
    const component = create(
      React.createElement(RoutingSimulatorPanel, {
        isOpen: true,
        onDismiss: jest.fn(),
        viewModel,
      })
    );
    const presetDropdown = component.root
      .findAllByType(Dropdown)
      .find(dropdown => dropdown.props.label === 'Mẫu kiểm tra nhanh');

    expect(presetDropdown).toBeDefined();
    act(() => {
      presetDropdown?.props.onChange(undefined, { key: 'scope-project-1' });
    });

    expect(viewModel.context).toEqual({ projectKey: 'PROJ-CRM' });
    expect(mockRoutingService.suggestTeamForTicket).not.toHaveBeenCalled();
  });

  it('renders a safe preset-load error', () => {
    jest.spyOn(viewModel, 'loadPresets').mockResolvedValue(undefined);
    const component = create(
      React.createElement(RoutingSimulatorPanel, {
        isOpen: true,
        onDismiss: jest.fn(),
        viewModel,
      })
    );
    viewModel.presetErrorMessage = 'Không thể tải mẫu kiểm tra từ phạm vi nhận Ticket.';
    component.update(
      React.createElement(RoutingSimulatorPanel, {
        isOpen: true,
        onDismiss: jest.fn(),
        viewModel,
      })
    );

    expect(component.root.findAllByType(MessageBar).some((item) =>
      JSON.stringify(item.props.children).includes('Không thể tải mẫu kiểm tra từ phạm vi nhận Ticket.')
    )).toBe(true);
  });

  it('only shows the selected manual scope input and maps it to context', async () => {
    const component = create(
      React.createElement(RoutingSimulatorPanel, {
        isOpen: true,
        onDismiss: jest.fn(),
        viewModel,
      })
    );

    const presetDropdown = component.root
      .findAllByType(Dropdown)
      .find(dropdown => dropdown.props.label === 'Mẫu kiểm tra nhanh');
    act(() => {
      presetDropdown?.props.onChange(undefined, { key: 'preset-manual' });
    });

    const root = component.root;
    const textFields = root.findAllByType(TextField);
    const projectKeyInput = textFields.find((f) => f.props.label === 'Giá trị phạm vi');
    expect(projectKeyInput).toBeDefined();
    expect(textFields.some(field => field.props.label === 'Mã khách hàng')).toBe(false);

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
      React.createElement(RoutingSimulatorPanel, {
        isOpen: true,
        onDismiss: jest.fn(),
        viewModel,
      })
    );

    viewModel.applyPreset('preset-default-fallback');
    const root = component.root;
    const runButton = root.findByProps({ text: 'Chạy mô phỏng' });

    await act(async () => {
      runButton.props.onClick();
    });

    expect(mockRoutingService.suggestTeamForTicket).toHaveBeenCalled();
    expect(viewModel.result).toEqual(expectedResult);
  });

  it('displays conflict warning MessageBar when isConflict or requiresManualDispatch is true', async () => {
    const props = {
      isOpen: true,
      onDismiss: jest.fn(),
      viewModel,
    };
    const component = create(React.createElement(RoutingSimulatorPanel, props));
    viewModel.result = {
      suggestedTeam: undefined,
      rankedTeams: [],
      isConflict: true,
      requiresManualDispatch: true,
      conflictReason: 'Phát hiện 2 đội có cùng điểm ưu tiên cao nhất.',
    };

    component.update(React.createElement(RoutingSimulatorPanel, props));

    const root = component.root;
    const messageBar = root
      .findAllByType(MessageBar)
      .find(item => item.props.children === 'Phát hiện 2 đội có cùng điểm ưu tiên cao nhất.');
    expect(messageBar).toBeDefined();
    expect(messageBar!.props.children).toContain('Phát hiện 2 đội có cùng điểm ưu tiên cao nhất.');
  });

  it('displays suggested team details and ranked teams list', () => {
    const props = {
      isOpen: true,
      onDismiss: jest.fn(),
      viewModel,
    };
    const component = create(React.createElement(RoutingSimulatorPanel, props));
    viewModel.result = {
      suggestedTeam: {
        teamId: 'team-1',
        teamCode: 'L1-NORTH',
        teamName: 'L1 Support North',
        totalScore: 120,
        highestPriority: 100,
        matchedScopes: [{
          id: 'default-1',
          teamId: 'team-1',
          teamCode: 'L1-NORTH',
          scopeType: 'Default',
          priority: 100,
          isActive: true,
        }],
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
      requiresManualDispatch: true,
    };

    component.update(React.createElement(RoutingSimulatorPanel, props));

    const root = component.root;
    const detailsList = root.findByProps({ 'aria-label': 'details-list-mock' });
    expect(detailsList.props.items).toHaveLength(2);
    const fallbackMessage = root.findAllByType(MessageBar)
      .find((item) => item.props.children === 'Không có quy tắc cụ thể phù hợp; hệ thống đang đề xuất Nhóm dự phòng và yêu cầu xác nhận thủ công.');
    expect(fallbackMessage).toBeDefined();
    expect(root.findAllByType(MessageBar)
      .some((item) => item.props.children === 'Kết quả này cần điều phối và xác nhận thủ công.')).toBe(false);
    expect(JSON.stringify(component.toJSON())).toContain('Độ ưu tiên hiệu lực');
  });
});

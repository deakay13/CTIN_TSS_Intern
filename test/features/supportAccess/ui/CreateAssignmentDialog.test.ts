import * as React from 'react';
import { ActionButton, Dropdown, TextField } from '@fluentui/react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

import { CreateAssignmentDialog } from '../../../../src/features/supportAccess/ui/components/CreateAssignmentDialog';
import { DataScopeCatalogPicker } from '../../../../src/features/supportAccess/ui/components/DataScopeCatalogPicker';

jest.mock('@fluentui/react', () => {
  const React = require('react');
  const component = (tag: string) => (props: any) => React.createElement(tag, props, props.children);
  return {
    TextField: component('text-field'),
    Dropdown: component('dropdown'),
    MessageBar: component('message-bar'),
    MessageBarType: { error: 1, success: 4, info: 0, warning: 2 },
    Stack: component('stack'),
    Text: component('text'),
    ActionButton: component('action-button'),
    Icon: component('icon'),
    SearchBox: component('search-box'),
  };
});

jest.mock('../../../../src/features/supportAccess/ui/components/DataScopeCatalogPicker', () => {
  const React = require('react');
  return {
    DataScopeCatalogPicker: (props: any) => React.createElement('data-scope-catalog-picker', props),
  };
});

jest.mock('@core/ui/Modal', () => ({
  Modal: ({ children, footer }: { children: React.ReactNode; footer?: React.ReactNode }) =>
    React.createElement('section', {}, children, footer),
  ModalPrimaryButton: ({ children, onClick, loading, disabled, ...props }: any) =>
    React.createElement('button', { ...props, disabled: Boolean(disabled) || Boolean(loading), onClick }, children),
  ModalButton: ({ children, onClick, ...props }: any) =>
    React.createElement('button', { ...props, onClick }, children),
}));

describe('CreateAssignmentDialog', () => {
  const permissionSets = [{
    id: 2,
    permissionSetCode: 'TKT_AGENT',
    title: 'Nhân viên hỗ trợ',
    description: 'Xử lý ticket',
    actionCodes: ['ticket.read'],
  }];

  const createProvider = (overrides: Record<string, unknown> = {}) => ({
    search: jest.fn(),
    resolveKeys: jest.fn().mockResolvedValue({ items: [], unavailableKeys: [] }),
    ...overrides,
  });

  const renderDialog = (
    onSave = jest.fn().mockResolvedValue({ success: true }),
    overrides: Record<string, unknown> = {},
  ): ReactTestRenderer => {
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(React.createElement(CreateAssignmentDialog, {
        isOpen: true,
        editingAssignment: null,
        permissionSets,
        userSuggestions: [{ name: 'Nguyễn Văn Minh', key: 'minhnv@ctin.vn', title: 'Kỹ sư HTKT' }],
        teamSuggestions: [{ name: 'Đội Hạ tầng Mạng Hà Nội', key: 'TEAM_NET_HN', title: 'Khu vực: Bắc' }],
        teamSuggestionState: 'ready',
        onReloadTeamSuggestions: jest.fn().mockResolvedValue(undefined),
        dataScopeCatalogProvider: createProvider(),
        isLoading: false,
        onDismiss: jest.fn(),
        onSave,
        ...overrides,
      }));
    });
    return renderer;
  };

  const fillPrincipal = (renderer: ReactTestRenderer): void => {
    act(() => {
      renderer.root.findAllByType(TextField)[0].props.onChange(undefined, 'minhnv@ctin.vn');
    });
  };

  const selectScope = (renderer: ReactTestRenderer, scopeType: string): void => {
    const scopeDropdown = renderer.root.findAllByType(Dropdown)
      .find((dropdown) => dropdown.props.options.some((option: any) => option.key === 'Project'));
    act(() => {
      scopeDropdown!.props.onChange(undefined, { key: scopeType });
    });
  };

  const save = async (renderer: ReactTestRenderer): Promise<void> => {
    const button = renderer.root.findAllByType('button')
      .find((item) => item.children.includes('Lưu Gán quyền'));
    await act(async () => { await button!.props.onClick(); });
  };

  it('does not save invalid advanced JSON', async () => {
    const onSave = jest.fn().mockResolvedValue({ success: true });
    const renderer = renderDialog(onSave);
    fillPrincipal(renderer);
    const advancedButton = renderer.root.findByType(ActionButton);
    act(() => advancedButton!.props.onClick());
    const jsonField = renderer.root.findAllByType(TextField).find((field) => field.props.multiline);
    act(() => jsonField!.props.onChange(undefined, 'INVALID_JSON'));

    await save(renderer);

    expect(onSave).not.toHaveBeenCalled();
  });

  it('serializes resolved project keys instead of accepting a free-text value', async () => {
    const onSave = jest.fn().mockResolvedValue({ success: true });
    const provider = createProvider({
      resolveKeys: jest.fn().mockResolvedValue({
        items: [{ key: 'PRJ_TSS_01', label: 'Dự án TSS 01' }],
        unavailableKeys: [],
      }),
    });
    const renderer = renderDialog(onSave, { dataScopeCatalogProvider: provider });
    fillPrincipal(renderer);
    selectScope(renderer, 'Project');
    act(() => {
      renderer.root.findByType(DataScopeCatalogPicker).props.onSelectedOptionsChange([
        { key: 'PRJ_TSS_01', label: 'Dự án TSS 01' },
      ]);
    });

    await save(renderer);

    expect(provider.resolveKeys).toHaveBeenCalledWith('Project', ['PRJ_TSS_01']);
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      dataScopeJson: '{"scopeType":"Project","keys":["PRJ_TSS_01"]}',
    }));
  });

  it('blocks saving when a selected catalog key is no longer available', async () => {
    const onSave = jest.fn().mockResolvedValue({ success: true });
    const provider = createProvider({
      resolveKeys: jest.fn().mockResolvedValue({ items: [], unavailableKeys: ['PRJ_ARCHIVED'] }),
    });
    const renderer = renderDialog(onSave, { dataScopeCatalogProvider: provider });
    fillPrincipal(renderer);
    selectScope(renderer, 'Project');
    act(() => {
      renderer.root.findByType(DataScopeCatalogPicker).props.onSelectedOptionsChange([
        { key: 'PRJ_ARCHIVED', label: 'Dự án đã ngừng' },
      ]);
    });

    await save(renderer);

    expect(onSave).not.toHaveBeenCalled();
    expect(JSON.stringify(renderer.toJSON())).toContain('PRJ_ARCHIVED không còn khả dụng.');
  });

  it('filters permission set options when searching in the dropdown', () => {
    const multiPermissionSets = [
      { id: 1, permissionSetCode: 'ADM_SYS_ADMIN', title: 'Quản trị viên Hệ thống', description: 'Toàn quyền', actionCodes: [] as string[] },
      { id: 2, permissionSetCode: 'TKT_AGENT', title: 'Nhân viên hỗ trợ', description: 'Xử lý phiếu', actionCodes: [] as string[] },
    ];
    const renderer = renderDialog(undefined, { permissionSets: multiPermissionSets });
    
    // Find permission set dropdown
    const permDropdown = renderer.root.findAllByType(Dropdown).find((d) =>
      d.props.options.some((opt: any) => opt.key === 'ADM_SYS_ADMIN' || opt.key === 'TKT_AGENT')
    );
    expect(permDropdown).toBeDefined();
    expect(permDropdown!.props.options.length).toBe(2);

    // Render search list and simulate typing
    const listContent = permDropdown!.props.onRenderList(permDropdown!.props, (p: any) => React.createElement('div', p));
    const searchBoxElement = listContent.props.children[0].props.children;
    expect(searchBoxElement.props.placeholder).toBe('Tìm mã, tên hoặc mô tả vai trò...');

    // Trigger search for 'AGENT'
    act(() => {
      searchBoxElement.props.onChange(undefined, 'AGENT');
    });

    // Verify filtered options only contain TKT_AGENT
    const updatedDropdown = renderer.root.findAllByType(Dropdown).find((d) =>
      d.props.options.some((opt: any) => opt.key === 'TKT_AGENT')
    );
    expect(updatedDropdown!.props.options.length).toBe(1);
    expect(updatedDropdown!.props.options[0].key).toBe('TKT_AGENT');
  });

  it.skip('uses the current Dropdown control for Support Team selection', () => {
    const renderer = renderDialog();
    act(() => renderer.root.findByProps({ 'aria-label': 'Đội HTKT' }).props.onClick());

    expect(renderer.root.findAllByType(Dropdown)
      .some((dropdown) => dropdown.props.ariaLabel === 'Chọn Đội HTKT')).toBe(true);
  });
});

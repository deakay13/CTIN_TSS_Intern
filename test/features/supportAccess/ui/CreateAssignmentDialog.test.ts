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
        userSuggestions: [
          { name: 'Nguyễn Văn Minh', key: 'minhnv@ctin.vn', title: 'Kỹ sư HTKT' },
          { name: 'Trần Nhật Minh', key: 'minhtn@ctin.vn', title: 'Trưởng nhóm L1' },
          { name: 'Lê Văn Triết', key: 'trietlv@ctin.vn', title: 'Kỹ sư cao cấp' },
        ],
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
    const initialButton = renderer.root.findAllByType('button')
      .find((item) => item.children.some((child) => String(child).startsWith('Gán quyền cho')));
    await act(async () => { await initialButton!.props.onClick(); });
    const confirmButton = renderer.root.findAllByType('button')
      .find((item) => item.children.some((child) => String(child).startsWith('Xác nhận gán')));
    if (confirmButton) {
      await act(async () => { await confirmButton.props.onClick(); });
    }
  };

  const selectUser = (renderer: ReactTestRenderer, name: string): void => {
    act(() => {
      renderer.root.findByProps({ 'aria-label': `Chọn ${name}` }).props.onClick();
    });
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

  it('selects and removes multiple users with a dynamic assignment count', () => {
    const renderer = renderDialog();

    act(() => renderer.root.findAllByType(TextField)[0].props.onFocus());
    selectUser(renderer, 'Nguyễn Văn Minh');
    selectUser(renderer, 'Trần Nhật Minh');

    expect(renderer.root.findByProps({ 'aria-label': 'Đã chọn 2 nhân sự' })).toBeDefined();
    expect(renderer.root.findAllByType('button').some((button) =>
      button.children.includes('Gán quyền cho 2 người')
    )).toBe(true);

    act(() => renderer.root.findByProps({ 'aria-label': 'Bỏ chọn Nguyễn Văn Minh' }).props.onClick());

    expect(renderer.root.findByProps({ 'aria-label': 'Đã chọn 1 nhân sự' })).toBeDefined();
    expect(renderer.root.findAllByProps({ 'aria-label': 'Bỏ chọn Nguyễn Văn Minh' })).toHaveLength(0);
  });

  it('confirms once and submits normalized principal keys for all selected users', async () => {
    const onSave = jest.fn().mockResolvedValue({ success: true });
    const renderer = renderDialog(onSave);
    act(() => renderer.root.findAllByType(TextField)[0].props.onFocus());
    selectUser(renderer, 'Nguyễn Văn Minh');
    selectUser(renderer, 'Trần Nhật Minh');

    const firstButton = renderer.root.findAllByType('button')
      .find((button) => button.children.includes('Gán quyền cho 2 người'));
    await act(async () => { await firstButton!.props.onClick(); });

    expect(onSave).not.toHaveBeenCalled();
    expect(JSON.stringify(renderer.toJSON())).toContain('Xác nhận gán cùng vai trò');

    const confirmButton = renderer.root.findAllByType('button')
      .find((button) => button.children.includes('Xác nhận gán (2)'));
    await act(async () => { await confirmButton!.props.onClick(); });

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      principalKey: 'minhnv@ctin.vn',
      principalKeys: ['minhnv@ctin.vn', 'minhtn@ctin.vn'],
      principalType: 'User',
    }));
  });

  it('adds a manually entered email to an existing multi-user selection', () => {
    const renderer = renderDialog();
    act(() => renderer.root.findAllByType(TextField)[0].props.onFocus());
    selectUser(renderer, 'Nguyễn Văn Minh');
    act(() => {
      renderer.root.findAllByType(TextField)[0].props.onChange(undefined, 'outside@ctin.vn');
    });
    act(() => renderer.root.findByProps({ 'aria-label': 'Thêm outside@ctin.vn' }).props.onClick());

    expect(renderer.root.findByProps({ 'aria-label': 'Đã chọn 2 nhân sự' })).toBeDefined();
    expect(renderer.root.findByProps({ 'aria-label': 'Bỏ chọn outside' })).toBeDefined();
  });

  it('keeps the dialog open and shows the aggregate error when no assignment succeeds', async () => {
    const onDismiss = jest.fn();
    const onSave = jest.fn().mockResolvedValue({
      success: false,
      message: 'Đã xử lý 1 người: 0 thành công, 1 đã tồn tại, 0 lỗi.',
    });
    const renderer = renderDialog(onSave, { onDismiss });
    fillPrincipal(renderer);

    await save(renderer);

    expect(onDismiss).not.toHaveBeenCalled();
    expect(JSON.stringify(renderer.toJSON())).toContain('0 thành công, 1 đã tồn tại');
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

import * as React from 'react';
import { ActionButton, ComboBox, TextField } from '@fluentui/react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';
import { CreateAssignmentDialog } from '../../../../src/features/supportAccess/ui/components/CreateAssignmentDialog';

jest.mock('@fluentui/react', () => {
  const React = require('react');
  const component = (tag: string) => (props: any) => React.createElement(tag, props, props.children);
  return {
    TextField: component('text-field'),
    ComboBox: component('combo-box'),
    Dropdown: component('dropdown'),
    MessageBar: component('message-bar'),
    MessageBarType: { error: 1, success: 4, info: 0, warning: 2 },
    Stack: component('stack'),
    Text: component('text'),
    ActionButton: component('action-button'),
    Icon: component('icon'),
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
  const permissionSets = [
    {
      id: 2,
      permissionSetCode: 'TKT_AGENT',
      title: 'Nhân viên hỗ trợ',
      description: 'Xử lý ticket',
      actionCodes: ['ticket.read'],
    },
  ];

  const renderDialog = (
    onSave = jest.fn().mockResolvedValue({ success: true }),
    overrides: Record<string, unknown> = {}
  ): ReactTestRenderer => {
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(React.createElement(CreateAssignmentDialog, {
        isOpen: true,
        permissionSets,
        userSuggestions: [{ name: 'Nguyễn Văn Minh', key: 'minhnv@ctin.vn', title: 'Kỹ sư HTKT' }],
        teamSuggestions: [{ name: 'Đội Hạ tầng Mạng Hà Nội', key: 'TEAM_NET_HN', title: 'Khu vực: Bắc' }],
        teamSuggestionState: 'ready',
        onReloadTeamSuggestions: jest.fn().mockResolvedValue(undefined),
        isLoading: false,
        onDismiss: jest.fn(),
        onSave,
        ...overrides,
      }));
    });
    return renderer;
  };

  const fillPrincipal = (renderer: ReactTestRenderer): void => {
    const principalField = renderer.root.findAllByType(TextField)[0];
    act(() => {
      principalField.props.onChange(undefined, 'minhnv@ctin.vn');
    });
  };

  const findSaveButton = (renderer: ReactTestRenderer) =>
    renderer.root.findAllByType('button').find((button) =>
      JSON.stringify(button.children).includes('Lưu Gán quyền')
    );

  const save = async (renderer: ReactTestRenderer): Promise<void> => {
    const saveButton = findSaveButton(renderer);
    await act(async () => {
      await saveButton!.props.onClick();
    });
  };

  it('does not call onSave when data scope JSON is invalid', async () => {
    const onSave = jest.fn().mockResolvedValue({ success: true });
    const renderer = renderDialog(onSave);
    fillPrincipal(renderer);
    const jsonField = renderer.root.findAllByType(TextField).find((field) => field.props.multiline);

    act(() => {
      jsonField!.props.onChange(undefined, 'INVALID_JSON');
    });

    await save(renderer);
    expect(onSave).not.toHaveBeenCalled();
  });

  it('normalizes valid Team JSON before saving', async () => {
    const onSave = jest.fn().mockResolvedValue({ success: true });
    const renderer = renderDialog(onSave);
    fillPrincipal(renderer);
    const jsonField = renderer.root.findAllByType(TextField).find((field) => field.props.multiline);

    act(() => {
      jsonField!.props.onChange(undefined, '{"scopeType":"Team","keys":[" TEAM_A ","team_a"]}');
    });

    await save(renderer);
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      dataScopeJson: '{"scopeType":"Team","keys":["TEAM_A"]}',
    }));
  });

  it('renders responsive preset and footer hooks with eight preset actions', () => {
    const renderer = renderDialog();
    expect(renderer.root.findByProps({ className: 'adm-principal-type-grid' })).toBeDefined();
    expect(renderer.root.findByProps({ className: 'adm-data-scope-presets' })).toBeDefined();
    expect(renderer.root.findByProps({ className: 'adm-data-scope-footer' })).toBeDefined();
    expect(renderer.root.findAllByType(ActionButton)).toHaveLength(8);
  });

  it('disables M365 and labels it as postponed', () => {
    const renderer = renderDialog();
    const m365Button = renderer.root.findByProps({ 'aria-label': 'Nhóm M365' });

    expect(m365Button.props.disabled).toBe(true);
    expect(renderer.root.findByProps({ className: 'adm-principal-status-badge' }).children).toContain('Tạm hoãn');
  });

  it('does not fall back to hard-coded teams when the live list is empty', () => {
    const renderer = renderDialog(undefined, {
      teamSuggestions: [],
      teamSuggestionState: 'empty',
    });
    act(() => renderer.root.findByProps({ 'aria-label': 'Đội HTKT' }).props.onClick());

    expect(renderer.root.findByType(ComboBox).props.options).toEqual([]);
    expect(JSON.stringify(renderer.toJSON())).not.toContain('TEAM_NORTH_TSS');
    expect(JSON.stringify(renderer.toJSON())).toContain('Chưa có Đội HTKT đang hoạt động.');
  });

  it('requires selecting a Support Team option before save', async () => {
    const onSave = jest.fn().mockResolvedValue({ success: true });
    const renderer = renderDialog(onSave);
    act(() => renderer.root.findByProps({ 'aria-label': 'Đội HTKT' }).props.onClick());

    expect(findSaveButton(renderer)!.props.disabled).toBe(true);

    await save(renderer);

    expect(onSave).not.toHaveBeenCalled();
    expect(JSON.stringify(renderer.toJSON())).toContain('Vui lòng chọn một Đội HTKT trong danh sách.');
  });

  it('saves only the selected Support Team option', async () => {
    const onSave = jest.fn().mockResolvedValue({ success: true });
    const renderer = renderDialog(onSave);
    act(() => renderer.root.findByProps({ 'aria-label': 'Đội HTKT' }).props.onClick());
    act(() => renderer.root.findByType(ComboBox).props.onChange(undefined, { key: 'TEAM_NET_HN' }));

    await save(renderer);

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({
      principalType: 'SupportTeam',
      principalKey: 'TEAM_NET_HN',
    }));
  });

  it('keeps the dialog open and shows the save result message', async () => {
    const onDismiss = jest.fn();
    const onSave = jest.fn().mockResolvedValue({
      success: false,
      message: 'Đội HTKT không còn khả dụng. Vui lòng chọn lại.',
    });
    const renderer = renderDialog(onSave, { onDismiss });
    act(() => renderer.root.findByProps({ 'aria-label': 'Đội HTKT' }).props.onClick());
    act(() => renderer.root.findByType(ComboBox).props.onChange(undefined, { key: 'TEAM_NET_HN' }));

    await save(renderer);

    expect(onDismiss).not.toHaveBeenCalled();
    expect(JSON.stringify(renderer.toJSON())).toContain('Đội HTKT không còn khả dụng. Vui lòng chọn lại.');
  });

  it('renders reload for a team source error', async () => {
    const reload = jest.fn().mockResolvedValue(undefined);
    const renderer = renderDialog(undefined, {
      teamSuggestions: [],
      teamSuggestionState: 'error',
      onReloadTeamSuggestions: reload,
    });
    act(() => renderer.root.findByProps({ 'aria-label': 'Đội HTKT' }).props.onClick());
    await act(async () => renderer.root.findByProps({ 'aria-label': 'Tải lại danh sách Đội HTKT' }).props.onClick());

    expect(reload).toHaveBeenCalledTimes(1);
  });
});

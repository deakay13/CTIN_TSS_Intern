import * as React from 'react';
import { Dropdown, ResponsiveMode, setResponsiveMode } from '@fluentui/react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

import { ITeamScope } from '../../../../src/features/supportOrganization/domain/models/TeamScope';
import { TeamScopeFormDialog } from '../../../../src/features/supportOrganization/ui/components/TeamScopeFormDialog';

jest.mock('@core/ui', () => {
  const React = require('react');
  return {
    Modal: (props: any) => React.createElement('modal', props, props.children, props.footer),
    ModalPrimaryButton: (props: any) => React.createElement('modal-primary-button', props, props.children),
    ModalSecondaryButton: (props: any) => React.createElement('modal-secondary-button', props, props.children),
    useToast: () => ({ error: jest.fn(), success: jest.fn(), warning: jest.fn(), info: jest.fn() }),
  };
});

(global as any).window = {
  setTimeout,
  clearTimeout,
};
setResponsiveMode(ResponsiveMode.large);

describe('TeamScopeFormDialog', () => {
  const renderDialog = (overrides: Partial<React.ComponentProps<typeof TeamScopeFormDialog>> = {}): ReactTestRenderer => {
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(React.createElement(TeamScopeFormDialog, {
        isOpen: true,
        teamId: 'team-1',
        teamCode: 'SUP-01',
        onDismiss: jest.fn(),
        onSave: jest.fn(),
        ...overrides,
      }));
    });
    return renderer;
  };

  const selectScopeType = (renderer: ReactTestRenderer, key: string): void => {
    act(() => renderer.root.findByType(Dropdown).props.onChange(undefined, { key }));
  };

  const setPriority = (renderer: ReactTestRenderer, value: string): void => {
    act(() => renderer.root.findByProps({ 'aria-label': 'Độ ưu tiên' }).props.onChange(undefined, value));
  };

  const setScopeValue = (renderer: ReactTestRenderer, value: string): void => {
    act(() => renderer.root.findByProps({ 'aria-label': 'Mã giá trị phạm vi' }).props.onChange(undefined, value));
  };

  const save = async (renderer: ReactTestRenderer): Promise<void> => {
    await act(async () => {
      await renderer.root.findByType('modal-primary-button' as any).props.onClick();
    });
  };

  it.each([
    ['Project', '10'],
    ['Customer', '20'],
    ['Technology', '30'],
    ['Region', '50'],
    ['SLA', '60'],
    ['Severity', '60'],
    ['Default', '999'],
  ])('suggests %s priority for untouched new form', (scopeType, expected) => {
    const renderer = renderDialog();

    selectScopeType(renderer, scopeType);

    expect(renderer.root.findByProps({ 'aria-label': 'Độ ưu tiên' }).props.value).toBe(expected);
  });

  it('does not overwrite a manually edited priority when scope type changes', () => {
    const renderer = renderDialog();

    setPriority(renderer, '87');
    selectScopeType(renderer, 'Customer');

    expect(renderer.root.findByProps({ 'aria-label': 'Độ ưu tiên' }).props.value).toBe('87');
  });

  it('keeps Domain out of the supplemental scope options while retaining Specialization', () => {
    const renderer = renderDialog();
    const scopeTypeOptions = renderer.root.findByType(Dropdown).props.options;

    expect(scopeTypeOptions.map((option: any) => option.key)).not.toContain('Domain');
    expect(scopeTypeOptions.map((option: any) => option.key)).toContain('Specialization');
  });

  it('preserves an existing priority when editing and scope type changes', () => {
    const initialScope: ITeamScope = {
      id: 'scope-1',
      teamId: 'team-1',
      teamCode: 'SUP-01',
      scopeType: 'Project',
      scopeValueKey: 'PRJ-01',
      priority: 71,
      isActive: true,
    };
    const renderer = renderDialog({ initialScope });

    selectScopeType(renderer, 'Customer');

    expect(renderer.root.findByProps({ 'aria-label': 'Độ ưu tiên' }).props.value).toBe('71');
  });

  it.each([
    ['mobile', ResponsiveMode.small],
    ['tablet', ResponsiveMode.medium],
    ['desktop', ResponsiveMode.large],
  ])('keeps the form and priority validation accessible at %s responsive mode', async (_, responsiveMode) => {
    setResponsiveMode(responsiveMode);
    const renderer = renderDialog();

    expect(renderer.root.findByType('modal' as any).props.isOpen).toBe(true);
    expect(renderer.root.findByType(Dropdown).props['aria-label']).toBe('Loại phạm vi');
    expect(renderer.root.findByProps({ 'aria-label': 'Mã giá trị phạm vi' })).toBeDefined();
    expect(renderer.root.findByProps({ 'aria-label': 'Độ ưu tiên' }).props.label).toBe('Độ ưu tiên');

    setPriority(renderer, '');
    await save(renderer);

    expect(renderer.root.findByProps({ 'aria-label': 'Độ ưu tiên' }).props.errorMessage)
      .toBe('Độ ưu tiên phải là số nguyên từ 1 đến 999.');
  });

  it.each(['', '0', '-1', '1.5', '1000'])('does not save invalid priority %s', async (priority) => {
    const onSave = jest.fn();
    const renderer = renderDialog({ onSave });
    setScopeValue(renderer, 'PRJ-01');
    setPriority(renderer, priority);

    await save(renderer);

    expect(onSave).not.toHaveBeenCalled();
    expect(renderer.root.findByProps({ 'aria-label': 'Độ ưu tiên' }).props.errorMessage)
      .toBe('Độ ưu tiên phải là số nguyên từ 1 đến 999.');
  });

  it.each([1, 999])('saves valid priority %s as an integer payload', async (priority) => {
    const onSave = jest.fn();
    const renderer = renderDialog({ onSave });
    setScopeValue(renderer, 'PRJ-01');
    setPriority(renderer, String(priority));

    await save(renderer);

    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ priority }));
  });
});

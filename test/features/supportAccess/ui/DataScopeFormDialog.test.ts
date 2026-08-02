import * as React from 'react';
import { Dropdown, PrimaryButton } from '@fluentui/react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

import { DataScopeFormDialog } from '../../../../src/features/supportAccess/ui/components/DataScopeFormDialog';
import { DataScopeCatalogPicker } from '../../../../src/features/supportAccess/ui/components/DataScopeCatalogPicker';

jest.mock('@fluentui/react', () => {
  const React = require('react');
  const component = (tag: string) => (props: any) => React.createElement(tag, props, props.children);
  return {
    Dialog: component('dialog'),
    DialogType: { normal: 0 },
    DialogFooter: component('dialog-footer'),
    PrimaryButton: component('primary-button'),
    DefaultButton: component('default-button'),
    Dropdown: component('dropdown'),
    MessageBar: component('message-bar'),
    MessageBarType: { error: 1 },
    Stack: component('stack'),
  };
});

jest.mock('../../../../src/features/supportAccess/ui/components/DataScopeCatalogPicker', () => {
  const React = require('react');
  return {
    DataScopeCatalogPicker: (props: any) => React.createElement('data-scope-catalog-picker', props),
  };
});

describe('DataScopeFormDialog', () => {
  const createProvider = (overrides: Record<string, unknown> = {}) => ({
    search: jest.fn(),
    resolveKeys: jest.fn().mockResolvedValue({ items: [], unavailableKeys: [] }),
    ...overrides,
  });

  const renderDialog = (overrides: Record<string, unknown> = {}): ReactTestRenderer => {
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(React.createElement(DataScopeFormDialog, {
        isOpen: true,
        onDismiss: jest.fn(),
        onSave: jest.fn(),
        dataScopeCatalogProvider: createProvider(),
        ...overrides,
      }));
    });
    return renderer;
  };

  it('hydrates canonical customer tokens through the shared picker', async () => {
    const provider = createProvider({
      resolveKeys: jest.fn().mockResolvedValue({
        items: [{ key: 'CTIN', label: 'CTIN' }],
        unavailableKeys: [],
      }),
    });
    let renderer!: ReactTestRenderer;
    await act(async () => {
      renderer = renderDialog({
        initialJson: '{"scopeType":"Customer","keys":["CTIN"]}',
        dataScopeCatalogProvider: provider,
      });
    });

    expect(provider.resolveKeys).toHaveBeenCalledWith('Customer', ['CTIN']);
    expect(renderer.root.findByType(DataScopeCatalogPicker).props.selectedOptions)
      .toEqual([{ key: 'CTIN', label: 'CTIN' }]);
  });

  it('does not show a catalog picker for an assigned scope', () => {
    const renderer = renderDialog({ initialJson: '{"scopeType":"Assigned"}' });

    expect(renderer.root.findAllByType(DataScopeCatalogPicker)).toHaveLength(0);
  });

  it('blocks save when a selected customer key is no longer available', async () => {
    const onSave = jest.fn();
    const provider = createProvider({
      resolveKeys: jest.fn().mockResolvedValue({ items: [], unavailableKeys: ['CTIN'] }),
    });
    const renderer = renderDialog({
      initialJson: '{"scopeType":"Customer","keys":["CTIN"]}',
      dataScopeCatalogProvider: provider,
      onSave,
    });

    await act(async () => {
      await renderer.root.findByType(PrimaryButton).props.onClick();
    });

    expect(onSave).not.toHaveBeenCalled();
    expect(JSON.stringify(renderer.toJSON())).toContain('CTIN không còn khả dụng.');
  });

  it('switches keyed scopes through the existing dropdown', () => {
    const renderer = renderDialog();
    act(() => renderer.root.findByType(Dropdown).props.onChange(undefined, { key: 'Team' }));

    expect(renderer.root.findByType(DataScopeCatalogPicker).props.scopeType).toBe('Team');
  });
});

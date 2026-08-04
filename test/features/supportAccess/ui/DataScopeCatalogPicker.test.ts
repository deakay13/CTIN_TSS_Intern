import * as React from 'react';
import { ActionButton, TagPicker } from '@fluentui/react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

import { DataScopeCatalogPicker } from '../../../../src/features/supportAccess/ui/components/DataScopeCatalogPicker';

jest.mock('@fluentui/react', () => {
  const React = require('react');
  const component = (tag: string) => (props: any) => React.createElement(tag, props, props.children);
  return {
    TagPicker: component('tag-picker'),
    ActionButton: component('action-button'),
    Icon: component('icon'),
    MessageBar: component('message-bar'),
    MessageBarType: { error: 1 },
    Text: component('text'),
  };
});

describe('DataScopeCatalogPicker', () => {
  const provider = {
    search: jest.fn(),
    resolveKeys: jest.fn(),
  };

  const renderPicker = (overrides: Record<string, unknown> = {}): ReactTestRenderer => {
    let renderer!: ReactTestRenderer;
    act(() => {
      renderer = create(React.createElement(DataScopeCatalogPicker, {
        scopeType: 'Team',
        label: 'Chọn Đội HTKT',
        helperText: 'Tìm theo tên hoặc mã đội.',
        selectedOptions: [],
        provider,
        onSelectedOptionsChange: jest.fn(),
        ...overrides,
      }));
    });
    return renderer;
  };

  beforeEach(() => {
    provider.search.mockReset();
    provider.resolveKeys.mockReset();
  });

  it('does not query the catalog until the input has two trimmed characters', async () => {
    const renderer = renderPicker();
    const picker = renderer.root.findByType(TagPicker);

    await act(async () => {
      await picker.props.onResolveSuggestions(' n ', []);
    });

    expect(provider.search).not.toHaveBeenCalled();
    expect(JSON.stringify(renderer.toJSON())).toContain('Nhập ít nhất 2 ký tự để tìm theo tên hoặc mã đội.');
  });

  it('returns unselected results and continues a server-side search', async () => {
    provider.search
      .mockResolvedValueOnce({
        items: [
          { key: 'TEAM_A', label: 'Đội A' },
          { key: 'TEAM_B', label: 'Đội B' },
        ],
        continuationToken: 'next-page',
      })
      .mockResolvedValueOnce({ items: [{ key: 'TEAM_C', label: 'Đội C' }] });
    const renderer = renderPicker({ selectedOptions: [{ key: 'TEAM_A', label: 'Đội A' }] });
    const picker = renderer.root.findByType(TagPicker);

    await expect(picker.props.onResolveSuggestions('đội', [{ key: 'TEAM_A', name: 'Đội A' }]))
      .resolves.toEqual([{ key: 'TEAM_B', name: 'Đội B' }]);
    await expect(picker.props.onGetMoreResults('đội', [{ key: 'TEAM_A', name: 'Đội A' }]))
      .resolves.toEqual([{ key: 'TEAM_C', name: 'Đội C' }]);

    expect(provider.search).toHaveBeenNthCalledWith(1, 'Team', 'đội', undefined, expect.any(AbortSignal));
    expect(provider.search).toHaveBeenNthCalledWith(2, 'Team', 'đội', 'next-page', expect.any(AbortSignal));
  });

  it('deduplicates case-insensitive selected tags before notifying the parent', () => {
    const onSelectedOptionsChange = jest.fn();
    const renderer = renderPicker({ onSelectedOptionsChange });
    const picker = renderer.root.findByType(TagPicker);

    act(() => {
      picker.props.onChange([
        { key: 'TEAM_A', name: 'Đội A' },
        { key: 'team_a', name: 'Đội A trùng' },
      ]);
    });

    expect(onSelectedOptionsChange).toHaveBeenCalledWith([{ key: 'TEAM_A', label: 'Đội A' }]);
  });

  it('keeps selected tokens after a failed search and allows retry', async () => {
    provider.search.mockRejectedValueOnce(new Error('Mất kết nối')).mockResolvedValueOnce({ items: [] });
    const renderer = renderPicker({ selectedOptions: [{ key: 'TEAM_A', label: 'Đội A' }] });
    const picker = renderer.root.findByType(TagPicker);

    await act(async () => {
      await picker.props.onResolveSuggestions('đội', []);
    });

    expect(JSON.stringify(renderer.toJSON())).toContain('Không thể tải dữ liệu. Vui lòng thử lại.');
    await act(async () => {
      await renderer.root.findByType(ActionButton).props.onClick();
    });
    expect(provider.search).toHaveBeenCalledTimes(2);
    expect(renderer.root.findByType(TagPicker).props.selectedItems).toEqual([{ key: 'TEAM_A', name: 'Đội A' }]);
  });
});

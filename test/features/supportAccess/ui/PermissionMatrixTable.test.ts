import * as React from 'react';
import { act, create, ReactTestRenderer } from 'react-test-renderer';

jest.mock('@fluentui/react', () => {
  const React = require('react');
  const component = (tag: string) => (props: any) => React.createElement(tag, props, props.children);
  return {
    Checkbox: (props: any) => React.createElement('checkbox', props),
    DetailsList: ({ items, columns }: any) => React.createElement(
      'details-list',
      { items, columns },
      items.flatMap((item: any) => columns.map((column: any) => React.createElement(
        React.Fragment,
        { key: `${item.actionCode}-${column.key}` },
        column.onRender ? column.onRender(item) : item[column.fieldName],
      ))),
    ),
    DetailsListLayoutMode: { justified: 0 },
    SelectionMode: { none: 0 },
    Icon: component('icon'),
    Stack: component('stack'),
  };
});

jest.mock('@core/ui', () => {
  const React = require('react');
  return { PaginationControls: (props: any) => React.createElement('pagination-controls', props) };
});

jest.mock('../../../../src/features/supportAccess/ui/components/PermissionPreviewSourceDrawer', () => {
  const React = require('react');
  return { PermissionPreviewSourceDrawer: (props: any) => React.createElement('source-drawer', props) };
});

import { PermissionMatrixTable } from '../../../../src/features/supportAccess/ui/components/PermissionMatrixTable';
import {
  EffectiveDataScopeExpression,
  IPermissionPreviewResult,
  IPermissionPreviewRow,
} from '../../../../src/features/supportAccess/domain/models';

const scope: EffectiveDataScopeExpression = {
  isSystemAdmin: false,
  all: false,
  keyedScopes: {},
  dynamicScopes: [],
  sources: [],
  issues: [],
};

const row = (actionCode: string, decision: IPermissionPreviewRow['decision']): IPermissionPreviewRow => ({
  actionCode,
  decision,
  effectiveScope: decision === 'granted' ? { ...scope, all: true } : scope,
  sources: [],
  issues: [],
});

const result: IPermissionPreviewResult = {
  targetUser: { id: '1', email: 'hiept@ctin.vn', displayName: 'Trần Hoàng Hiệp', status: 'active' },
  principals: [],
  rows: [
    row('mdm.customer.view', 'granted'),
    row('adm.employee.read', 'denied'),
    row('ticket.create', 'indeterminate'),
  ],
  coverageWarnings: [],
};

const renderTable = (previewResult: IPermissionPreviewResult = result): ReactTestRenderer => {
  let renderer!: ReactTestRenderer;
  act(() => {
    renderer = create(React.createElement(PermissionMatrixTable, { result: previewResult }));
  });
  return renderer;
};

describe('PermissionMatrixTable', () => {
  it('shows only granted permissions by default', () => {
    const renderer = renderTable();
    const detailsList = renderer.root.findByType('details-list' as any);

    expect(detailsList.props.items.map((item: IPermissionPreviewRow) => item.actionCode))
      .toEqual(['mdm.customer.view']);
    expect(renderer.root.findAllByType('span' as any)
      .some((node) => node.children.join('') === '1 quyền được cấp')).toBe(true);
    expect(renderer.root.findByType('checkbox' as any).props.styles.root.minHeight).toBe(44);
  });

  it('shows every decision and clear incomplete-verification text on request', () => {
    const renderer = renderTable();
    const checkbox = renderer.root.findByType('checkbox' as any);

    act(() => checkbox.props.onChange(undefined, true));

    const detailsList = renderer.root.findByType('details-list' as any);
    expect(detailsList.props.items).toHaveLength(3);
    expect(JSON.stringify(renderer.toJSON())).toContain('Chưa xác minh đầy đủ');
  });

  it('keeps the all-permissions option available when no permission is granted', () => {
    const renderer = renderTable({ ...result, rows: result.rows.filter((item) => item.decision !== 'granted') });

    expect(renderer.root.findAllByType('details-list' as any)).toHaveLength(0);
    expect(renderer.root.findAllByType('checkbox' as any)).toHaveLength(1);
    expect(JSON.stringify(renderer.toJSON())).toContain('Không có quyền nào đã được cấp.');
  });
});

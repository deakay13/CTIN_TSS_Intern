import * as React from 'react';
import { DefaultButton, DetailsList, DetailsListLayoutMode, IColumn, Icon, SelectionMode, Stack } from '@fluentui/react';
import type { IPermissionPreviewResult, IPermissionPreviewRow } from '../../domain/models';
import { PermissionPreviewSourceDrawer } from './PermissionPreviewSourceDrawer';

export interface IPermissionMatrixTableProps {
  result: IPermissionPreviewResult | null;
}

const getScopeText = (row: IPermissionPreviewRow): string => {
  const scope = row.effectiveScope;
  if (scope.isSystemAdmin || scope.all) return 'Toàn quyền';
  const keyed = Object.keys(scope.keyedScopes).map((key) => `${key}: ${(scope.keyedScopes as any)[key].join(', ')}`);
  if (keyed.length) return keyed.join('; ');
  if (scope.dynamicScopes.length) return scope.dynamicScopes.join(', ');
  return 'Không có quyền';
};

const decisionStyle = (decision: IPermissionPreviewRow['decision']): React.CSSProperties => {
  if (decision === 'granted') return { background: '#dcfce7', color: '#166534', border: '1px solid #bbf7d0' };
  if (decision === 'indeterminate') return { background: '#fff7ed', color: '#9a3412', border: '1px solid #fed7aa' };
  return { background: '#fff1f2', color: '#be123c', border: '1px solid #fecdd3' };
};

export const PermissionMatrixTable: React.FC<IPermissionMatrixTableProps> = ({ result }) => {
  const [selectedRow, setSelectedRow] = React.useState<IPermissionPreviewRow | null>(null);
  const rows = result?.rows || [];
  const columns: IColumn[] = [
    { key: 'action', name: 'Mã hành động', fieldName: 'actionCode', minWidth: 160, isResizable: true },
    {
      key: 'decision', name: 'Kết quả', minWidth: 125,
      onRender: (row: IPermissionPreviewRow) => (
        <span style={{ ...decisionStyle(row.decision), borderRadius: 12, fontSize: 12, fontWeight: 600, padding: '4px 9px' }}>
          {row.decision === 'granted' ? 'Được cấp' : row.decision === 'indeterminate' ? 'Không xác định' : 'Không có quyền'}
        </span>
      ),
    },
    { key: 'scope', name: 'Phạm vi hiệu lực', minWidth: 200, onRender: (row: IPermissionPreviewRow) => getScopeText(row) },
    { key: 'sources', name: 'Nguồn gán', minWidth: 110, onRender: (row: IPermissionPreviewRow) => `${row.sources.length} nguồn` },
  ];

  if (!rows.length) {
    return <Stack horizontalAlign="center" tokens={{ childrenGap: 8 }} styles={{ root: { border: '1px solid #e2e8f0', borderRadius: 8, padding: 28 } }}>
      <Icon iconName="Search" styles={{ root: { fontSize: 26, color: '#64748b' } }} />
      <span>Chưa có dữ liệu ma trận phân quyền.</span>
    </Stack>;
  }

  return (
    <div
      className="permission-preview-matrix custom-scrollbar"
      style={{
        overflowX: 'auto',
        width: '100%',
        maxWidth: '100%',
        boxSizing: 'border-box',
        WebkitOverflowScrolling: 'touch',
      }}
    >
      <div style={{ minWidth: '600px' }}>
        <DetailsList items={rows} columns={columns} layoutMode={DetailsListLayoutMode.justified} selectionMode={SelectionMode.none} />
      </div>
      <PermissionPreviewSourceDrawer row={selectedRow} onDismiss={() => setSelectedRow(null)} />
    </div>
  );
};

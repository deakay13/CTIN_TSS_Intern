import * as React from 'react';
import { Checkbox, ConstrainMode, DetailsList, DetailsListLayoutMode, IColumn, Icon, SelectionMode, Stack } from '@fluentui/react';
import { IPermissionPreviewRow, IPermissionPreviewResult } from '../../domain/models';
import { PermissionPreviewSourceDrawer } from './PermissionPreviewSourceDrawer';
import { PaginationControls } from '@core/ui';

export interface IPermissionMatrixTableProps {
  result: IPermissionPreviewResult | null;
}

const getScopeText = (row: IPermissionPreviewRow): string => {
  if (row.decision === 'indeterminate') return 'Chưa xác minh đầy đủ';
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
  const [currentPage, setCurrentPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(10);
  const [showAllPermissions, setShowAllPermissions] = React.useState(false);
  
  const rows = result?.rows || [];
  const grantedRows = rows.filter((row) => row.decision === 'granted');
  const visibleRows = showAllPermissions ? rows : grantedRows;

  React.useEffect(() => {
    setShowAllPermissions(false);
    setCurrentPage(1);
  }, [result?.targetUser.email]);

  React.useEffect(() => {
    setCurrentPage(1);
  }, [showAllPermissions, visibleRows.length]);

  const columns: IColumn[] = [
    { key: 'action', name: 'Mã hành động', fieldName: 'actionCode', minWidth: 160, isResizable: true },
    {
      key: 'decision', name: 'Kết quả', minWidth: 125,
      onRender: (row: IPermissionPreviewRow) => (
        <span style={{ ...decisionStyle(row.decision), borderRadius: 12, fontSize: 12, fontWeight: 600, padding: '4px 9px' }}>
          {row.decision === 'granted' ? 'Được cấp' : row.decision === 'indeterminate' ? 'Chưa xác minh đầy đủ' : 'Không có quyền'}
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

  const totalItems = visibleRows.length;
  const totalPages = Math.ceil(totalItems / pageSize);
  const paginatedRows = visibleRows.slice((currentPage - 1) * pageSize, currentPage * pageSize);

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
      <Stack
        horizontal
        horizontalAlign="space-between"
        verticalAlign="center"
        wrap
        tokens={{ childrenGap: 8 }}
        styles={{ root: { marginBottom: 10 } }}
      >
        <span style={{ color: '#334155', fontSize: 13, fontWeight: 600 }}>
          {grantedRows.length} quyền được cấp
        </span>
        <Checkbox
          label="Hiển thị tất cả quyền"
          checked={showAllPermissions}
          onChange={(_, checked) => setShowAllPermissions(checked === true)}
          styles={{ root: { minHeight: 44, alignItems: 'center' } }}
        />
      </Stack>
      {!visibleRows.length ? (
        <Stack horizontalAlign="center" tokens={{ childrenGap: 8 }} styles={{ root: { border: '1px solid #e2e8f0', borderRadius: 8, padding: 28 } }}>
          <Icon iconName="Permissions" styles={{ root: { fontSize: 26, color: '#64748b' } }} />
          <span>Không có quyền nào đã được cấp.</span>
        </Stack>
      ) : (
      <div style={{ minWidth: '600px', display: 'flex', flexDirection: 'column', borderRadius: '8px', overflow: 'hidden', border: '1px solid #e2e8f0' }}>
        <DetailsList
          items={paginatedRows}
          columns={columns}
          layoutMode={DetailsListLayoutMode.justified}
          selectionMode={SelectionMode.none}
          constrainMode={ConstrainMode.unconstrained}
        />
        {visibleRows.length > 0 && (
          <PaginationControls
            currentPage={currentPage}
            totalPages={totalPages}
            pageSize={pageSize}
            totalItems={totalItems}
            onPageChange={setCurrentPage}
            onPageSizeChange={(newSize) => {
              setPageSize(newSize);
              setCurrentPage(1);
            }}
          />
        )}
      </div>
      )}
      <PermissionPreviewSourceDrawer row={selectedRow} onDismiss={() => setSelectedRow(null)} />
    </div>
  );
};

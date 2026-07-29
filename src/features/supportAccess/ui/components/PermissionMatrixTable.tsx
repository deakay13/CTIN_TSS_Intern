import * as React from 'react';
import { DetailsList, DetailsListLayoutMode, SelectionMode, IColumn } from '@fluentui/react';
import { EffectiveDataScopeExpression } from '../../domain/models';

export interface IPermissionMatrixTableProps {
  actionScopes: Record<string, EffectiveDataScopeExpression>;
}

export const PermissionMatrixTable: React.FC<IPermissionMatrixTableProps> = ({ actionScopes }) => {
  const items = Object.entries(actionScopes).map(([code, scope]) => {
    let scopeText = 'Denied';
    if (scope.isSystemAdmin || scope.all) {
      scopeText = 'All (Toàn quyền)';
    } else if (scope.keyedScopes.Region) {
      scopeText = `Region: ${scope.keyedScopes.Region.join(', ')}`;
    } else if (scope.dynamicScopes.length > 0) {
      scopeText = `Dynamic: ${scope.dynamicScopes.join(', ')}`;
    }

    return {
      key: code,
      actionCode: code,
      effectiveScopeText: scopeText,
      sourcesCount: scope.sources.length
    };
  });

  const columns: IColumn[] = [
    { key: 'col1', name: 'Action Code', fieldName: 'actionCode', minWidth: 120, maxWidth: 200, isResizable: true },
    { key: 'col2', name: 'Phạm vi Hiệu lực (Effective Scope)', fieldName: 'effectiveScopeText', minWidth: 200, isResizable: true },
    { key: 'col3', name: 'Số nguồn gán', fieldName: 'sourcesCount', minWidth: 80, maxWidth: 100 }
  ];

  return (
    <div style={{ width: '100%', overflowX: 'auto' }}>
      <DetailsList
        items={items}
        columns={columns}
        layoutMode={DetailsListLayoutMode.justified}
        selectionMode={SelectionMode.none}
      />
    </div>
  );
};

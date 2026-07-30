import * as React from 'react';
import { DetailsList, DetailsListLayoutMode, SelectionMode, IColumn, IconButton } from '@fluentui/react';
import { EffectiveDataScopeExpression } from '../../domain/models';
import { AuditHistoryPanel, AuditHistoryViewModel } from '@core/ui/AuditHistoryPanel';
import { AuditService } from '../../../../core/audit/services/AuditService';
import { MockAuditRepository } from '../../../../core/audit/repositories/mock/MockAuditRepository';

export interface IPermissionMatrixTableProps {
  actionScopes: Record<string, EffectiveDataScopeExpression>;
}

export const PermissionMatrixTable: React.FC<IPermissionMatrixTableProps> = ({ actionScopes }) => {
  const auditVM = React.useMemo(() => {
    const auditRepo = new MockAuditRepository();
    const auditService = new AuditService(auditRepo);
    return new AuditHistoryViewModel(auditService);
  }, []);

  const [auditState, setAuditState] = React.useState({
    isOpen: false,
    isLoading: false,
    versions: [],
    errorMessage: null,
    entityTitle: '',
  });

  const handleOpenAudit = async (actionCode: string) => {
    const promise = auditVM.open('TSS_PermissionSets', 1, actionCode);
    setAuditState({ ...auditVM });
    await promise;
    setAuditState({ ...auditVM });
  };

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
    { key: 'col3', name: 'Số nguồn gán', fieldName: 'sourcesCount', minWidth: 80, maxWidth: 100 },
    {
      key: 'col4',
      name: 'Action',
      minWidth: 80,
      maxWidth: 100,
      onRender: (item: { actionCode: string }) => (
        <IconButton
          aria-label={`Xem lịch sử thay đổi phân quyền ${item.actionCode}`}
          iconProps={{ iconName: 'History' }}
          title="Xem lịch sử thay đổi phân quyền"
          onClick={() => handleOpenAudit(item.actionCode)}
        />
      ),
    },
  ];

  return (
    <div style={{ width: '100%', overflowX: 'auto' }}>
      <DetailsList
        items={items}
        columns={columns}
        layoutMode={DetailsListLayoutMode.justified}
        selectionMode={SelectionMode.none}
      />
      <AuditHistoryPanel
        state={auditState}
        onDismiss={() => {
          auditVM.close();
          setAuditState({ ...auditVM });
        }}
      />
    </div>
  );
};


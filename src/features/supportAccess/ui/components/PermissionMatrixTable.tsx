import * as React from 'react';
import { DetailsList, DetailsListLayoutMode, SelectionMode, IColumn, DefaultButton, Icon } from '@fluentui/react';
import { EffectiveDataScopeExpression } from '../../domain/models';
import { AuditHistoryPanel, AuditHistoryViewModel } from '@core/ui/AuditHistoryPanel';
import { AuditService } from '../../../../core/audit/services/AuditService';
import { MockAuditRepository } from '../../../../core/audit/repositories/mock/MockAuditRepository';

export interface IPermissionMatrixTableProps {
  actionScopes: Record<string, EffectiveDataScopeExpression>;
}

interface IPermissionTableItem {
  key: string;
  actionCode: string;
  scopeType: 'all' | 'keyed' | 'dynamic' | 'denied';
  effectiveScopeText: string;
  sourcesCount: number;
  issuesCount: number;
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

  const items: IPermissionTableItem[] = Object.entries(actionScopes).map(([code, scope]) => {
    let scopeType: IPermissionTableItem['scopeType'] = 'denied';
    let scopeText = 'Không có quyền';

    if (scope.isSystemAdmin || scope.all) {
      scopeType = 'all';
      scopeText = 'Toàn quyền (Quản trị hệ thống)';
    } else {
      const keyedParts = Object.entries(scope.keyedScopes)
        .filter(([, keys]) => Boolean(keys && keys.length > 0))
        .map(([type, keys]) => `${type}=${(keys || []).join(', ')}`);
      if (keyedParts.length > 0) {
        scopeType = 'keyed';
        scopeText = `Phạm vi theo khóa: ${keyedParts.join('; ')}`;
      } else if (scope.dynamicScopes.length > 0) {
        scopeType = 'dynamic';
        scopeText = `Phạm vi động: ${scope.dynamicScopes.join(', ')}`;
      }
    }

    if (scope.issues && scope.issues.length > 0) {
      scopeText = `${scopeText} - ${scope.issues.length} lỗi cấu hình`;
    }

    return {
      key: code,
      actionCode: code,
      scopeType,
      effectiveScopeText: scopeText,
      sourcesCount: scope.sources ? scope.sources.length : 0,
      issuesCount: scope.issues ? scope.issues.length : 0,
    };
  });

  const columns: IColumn[] = [
    {
      key: 'col1',
      name: 'Mã Hành động',
      fieldName: 'actionCode',
      minWidth: 140,
      maxWidth: 220,
      isResizable: true,
      onRender: (item: IPermissionTableItem) => (
        <span style={{ fontWeight: 600, color: '#0f172a', fontSize: '13px' }}>
          {item.actionCode}
        </span>
      ),
    },
    {
      key: 'col2',
      name: 'Phạm vi Hiệu lực',
      fieldName: 'effectiveScopeText',
      minWidth: 240,
      isResizable: true,
      onRender: (item: IPermissionTableItem) => {
        let bg = '#ffe4e6';
        let color = '#be123c';
        let border = '#fecdd3';

        if (item.scopeType === 'all') {
          bg = '#dcfce7';
          color = '#15803d';
          border = '#bbf7d0';
        } else if (item.scopeType === 'keyed') {
          bg = '#e0f2fe';
          color = '#0369a1';
          border = '#bae6fd';
        } else if (item.scopeType === 'dynamic') {
          bg = '#f3e8ff';
          color = '#6b21a8';
          border = '#e9d5ff';
        }

        return (
          <span
            style={{
              backgroundColor: bg,
              color: color,
              border: `1px solid ${border}`,
              fontSize: '11px',
              fontWeight: 600,
              padding: '3px 10px',
              borderRadius: '12px',
              display: 'inline-block',
              lineHeight: '14px',
            }}
          >
            {item.effectiveScopeText}
          </span>
        );
      },
    },
    {
      key: 'col3',
      name: 'Số nguồn gán',
      fieldName: 'sourcesCount',
      minWidth: 100,
      maxWidth: 120,
      onRender: (item: IPermissionTableItem) => (
        <span
          style={{
            backgroundColor: item.sourcesCount > 0 ? '#eff6ff' : '#f1f5f9',
            color: item.sourcesCount > 0 ? '#1d4ed8' : '#64748b',
            fontSize: '11px',
            fontWeight: 600,
            padding: '2px 8px',
            borderRadius: '10px',
            display: 'inline-block',
          }}
        >
          {item.sourcesCount} nguồn
        </span>
      ),
    },
    {
      key: 'col4',
      name: 'Thao tác',
      minWidth: 100,
      maxWidth: 120,
      onRender: (item: IPermissionTableItem) => (
        <DefaultButton
          text="Lịch sử"
          iconProps={{ iconName: 'History' }}
          disabled={item.sourcesCount === 0}
          onClick={() => handleOpenAudit(item.actionCode)}
          styles={{
            root: {
              height: '28px',
              padding: '0 8px',
              borderRadius: '6px',
              borderColor: '#cbd5e1',
              fontSize: '12px',
              fontWeight: 600,
            },
            label: {
              color: '#0078d4',
            },
            icon: {
              color: '#0078d4',
              fontSize: '12px',
            },
          }}
        />
      ),
    },
  ];

  return (
    <div style={{ width: '100%' }}>
      {items.length === 0 ? (
        <div
          style={{
            padding: '32px 24px',
            textAlign: 'center',
            backgroundColor: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '10px',
            margin: '12px 0',
          }}
        >
          <Icon iconName="Search" style={{ fontSize: '28px', color: '#94a3b8', marginBottom: '8px' }} />
          <div style={{ fontSize: '14px', fontWeight: 600, color: '#334155', marginBottom: '4px' }}>
            Chưa có dữ liệu ma trận phân quyền
          </div>
          <div style={{ fontSize: '12px', color: '#64748b' }}>
            Nhập email tài khoản nhân viên ở trên và bấm nút "Kiểm tra" để tải ma trận phân quyền.
          </div>
        </div>
      ) : (
        <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '8px' }}>
          <DetailsList
            items={items}
            columns={columns}
            layoutMode={DetailsListLayoutMode.justified}
            selectionMode={SelectionMode.none}
          />
        </div>
      )}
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

import * as React from 'react';
import {
  Panel,
  PanelType,
  Stack,
  MessageBar,
  MessageBarType,
  DetailsList,
  SelectionMode,
  IColumn,
  DefaultButton,
  IconButton
} from '@fluentui/react';
import { DataScopeManagerViewModel } from '../viewmodels/DataScopeManagerViewModel';
import { AuditHistoryPanel, AuditHistoryViewModel } from '@core/ui/AuditHistoryPanel';
import { AuditService } from '../../../../core/audit/services/AuditService';
import { MockAuditRepository } from '../../../../core/audit/repositories/mock/MockAuditRepository';

const CANCEL_BUTTON_STYLES = {
  root: {
    borderRadius: '6px',
    height: '34px',
    fontSize: '13px',
    borderColor: '#d1d5db',
    color: '#374151',
    fontWeight: 500 as const,
    transition: 'all 0.15s ease-in-out',
    selectors: {
      ':hover': {
        backgroundColor: '#f3f4f6',
        borderColor: '#9ca3af',
        color: '#111827',
      },
    },
  },
};

export interface IDataScopePreviewPanelProps {
  isOpen: boolean;
  onDismiss: () => void;
  viewModel: DataScopeManagerViewModel;
}

export const DataScopePreviewPanel: React.FC<IDataScopePreviewPanelProps> = ({
  isOpen,
  onDismiss,
  viewModel
}) => {
  const [, forceUpdate] = React.useReducer(x => x + 1, 0);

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

  const handleOpenAudit = async () => {
    const promise = auditVM.open('TSS_PermissionAssignments', 1, 'Phễu Lọc Phạm vi Dữ liệu');
    setAuditState({ ...auditVM });
    await promise;
    setAuditState({ ...auditVM });
  };

  const filteredTickets = viewModel.getFilteredTickets();
  const odataFilter = viewModel.getODataFilterString();

  const columns: IColumn[] = [
    { key: 'ticketNumber', name: 'Mã Ticket', fieldName: 'ticketNumber', minWidth: 90, maxWidth: 110 },
    { key: 'region', name: 'Khu vực', fieldName: 'region', minWidth: 80, maxWidth: 100 },
    { key: 'projectKey', name: 'Dự án', fieldName: 'projectKey', minWidth: 100, maxWidth: 120 },
    { key: 'createdById', name: 'Người tạo', fieldName: 'createdById', minWidth: 120 }
  ];

  return (
    <>
      <Panel
        isOpen={isOpen}
        onDismiss={onDismiss}
        headerText="Xem trước Phễu Lọc Phạm vi Dữ liệu (Data Scope Preview)"
        type={PanelType.custom}
        customWidth="520px"
        className="data-scope-preview-panel"
        isBlocking={false}
        closeButtonAriaLabel="Đóng"
      >
        <style>{`
          .data-scope-preview-panel .ms-Panel-main {
            width: 520px !important;
          }
          @media (max-width: 768px) {
            .data-scope-preview-panel .ms-Panel-main {
              width: 100% !important;
            }
          }
          @media (min-width: 769px) and (max-width: 1024px) {
            .data-scope-preview-panel .ms-Panel-main {
              width: 60% !important;
            }
          }
          @media (min-width: 1025px) {
            .data-scope-preview-panel .ms-Panel-main {
              width: 520px !important;
            }
          }
        `}</style>

        <Stack tokens={{ childrenGap: 16 }} style={{ paddingTop: '12px' }}>
          <Stack horizontal horizontalAlign="space-between" verticalAlign="center">
            <MessageBar messageBarType={MessageBarType.info} style={{ flexGrow: 1, marginRight: '8px' }}>
              Tài khoản kiểm thử: <strong>{viewModel.selectedUserContext.userEmail}</strong>
            </MessageBar>
            <IconButton
              iconProps={{ iconName: 'History' }}
              title="Xem lịch sử Data Scope"
              aria-label="Xem lịch sử Data Scope"
              onClick={handleOpenAudit}
            />
          </Stack>

          <div style={{ padding: '12px', backgroundColor: '#f3f2f1', borderRadius: '4px' }}>
            <h4 style={{ margin: '0 0 8px 0', fontSize: '13px', color: '#323130' }}>Chuỗi OData $filter sinh ra:</h4>
            <code style={{ fontSize: '12px', color: '#0078d4', wordBreak: 'break-all' }}>
              {odataFilter || '(Trống - Xem toàn bộ)'}
            </code>
          </div>

          <Stack tokens={{ childrenGap: 8 }}>
            <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 600 }}>
              Ticket hiển thị ({filteredTickets.length} / {viewModel.mockTickets.length})
            </h4>
            <DetailsList
              items={filteredTickets}
              columns={columns}
              selectionMode={SelectionMode.none}
              compact
            />
          </Stack>

          <DefaultButton text="Cập nhật" iconProps={{ iconName: 'Refresh' }} onClick={() => forceUpdate()} styles={CANCEL_BUTTON_STYLES} />
        </Stack>
      </Panel>

      <AuditHistoryPanel
        state={auditState}
        onDismiss={() => {
          auditVM.close();
          setAuditState({ ...auditVM });
        }}
      />
    </>
  );
};

export default DataScopePreviewPanel;


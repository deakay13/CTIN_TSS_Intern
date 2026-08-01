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
  IconButton,
  Icon,
} from '@fluentui/react';
import { DataScopeManagerViewModel } from '../viewmodels/DataScopeManagerViewModel';
import { PermissionAssignment } from '../../domain/models';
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
  assignments: PermissionAssignment[];
}

export const DataScopePreviewPanel: React.FC<IDataScopePreviewPanelProps> = ({
  isOpen,
  onDismiss,
  assignments
}) => {
  const [, forceUpdate] = React.useReducer(x => x + 1, 0);
  const [isMaximized, setIsMaximized] = React.useState<boolean>(false);
  const viewModel = React.useMemo(
    () => new DataScopeManagerViewModel(assignments),
    [assignments]
  );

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
  const logicalFilter = viewModel.getLogicalFilterDescription();
  const issues = viewModel.getIssues();

  const columns: IColumn[] = [
    { key: 'ticketNumber', name: 'Mã Ticket', fieldName: 'ticketNumber', minWidth: 90, maxWidth: 110 },
    { key: 'regionKey', name: 'Khu vực', fieldName: 'regionKey', minWidth: 80, maxWidth: 100 },
    { key: 'projectKey', name: 'Dự án', fieldName: 'projectKey', minWidth: 100, maxWidth: 120 },
    { key: 'createdByEmail', name: 'Người tạo', fieldName: 'createdByEmail', minWidth: 120 }
  ];

  return (
    <>
      <Panel
        isOpen={isOpen}
        onDismiss={onDismiss}
        type={PanelType.custom}
        customWidth={isMaximized ? '96vw' : '640px'}
        className="data-scope-preview-panel"
        isBlocking={false}
        hasCloseButton={false}
        onRenderHeader={() => (
          <Stack
            horizontal
            horizontalAlign="space-between"
            verticalAlign="center"
            style={{
              padding: '18px 24px',
              borderBottom: '1px solid #e2e8f0',
              backgroundColor: '#ffffff',
            }}
          >
            <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 10 }}>
              <div
                style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '8px',
                  backgroundColor: '#eff6fc',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#0078d4',
                }}
              >
                <Icon iconName="Filter" style={{ fontSize: '18px' }} />
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 700, color: '#0f172a' }}>
                  Xem trước Phễu Lọc Phạm vi Dữ liệu
                </h2>
                <span style={{ fontSize: '12px', color: '#64748b' }}>
                  Đánh giá phạm vi dữ liệu bằng dữ liệu mô phỏng.
                </span>
              </div>
            </Stack>
            <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }}>
              <IconButton
                iconProps={{ iconName: isMaximized ? 'BackToWindow' : 'FullWidth' }}
                title={isMaximized ? 'Thu nhỏ Panel' : 'Phóng to Panel'}
                ariaLabel={isMaximized ? 'Thu nhỏ Panel' : 'Phóng to Panel'}
                onClick={() => setIsMaximized(!isMaximized)}
                styles={{
                  root: { color: '#0078d4', borderRadius: '6px', backgroundColor: '#f1f5f9' },
                  rootHovered: { backgroundColor: '#e2e8f0', color: '#106ebe' },
                }}
              />
              <IconButton
                iconProps={{ iconName: 'Cancel' }}
                title="Đóng Panel"
                ariaLabel="Đóng"
                onClick={onDismiss}
                styles={{
                  root: { color: '#64748b', borderRadius: '6px' },
                  rootHovered: { backgroundColor: '#f1f5f9', color: '#0f172a' },
                }}
              />
            </Stack>
          </Stack>
        )}
      >
        <style>{`
          .data-scope-preview-panel .ms-Panel-main {
            width: ${isMaximized ? '96vw !important' : 'min(720px, 92vw) !important'};
          }
          @media (max-width: 768px) {
            .data-scope-preview-panel .ms-Panel-main {
              width: 100% !important;
            }
          }
          @media (min-width: 1025px) {
            .data-scope-preview-panel .ms-Panel-main {
              width: ${isMaximized ? '96vw !important' : '640px !important'};
            }
          }
          /* Custom Modern Sleek Scrollbar */
          .data-scope-preview-panel *::-webkit-scrollbar {
            height: 6px !important;
            width: 6px !important;
          }
          .data-scope-preview-panel *::-webkit-scrollbar-track {
            background: #f8fafc !important;
            border-radius: 4px !important;
          }
          .data-scope-preview-panel *::-webkit-scrollbar-thumb {
            background: #cbd5e1 !important;
            border-radius: 4px !important;
          }
          .data-scope-preview-panel *::-webkit-scrollbar-thumb:hover {
            background: #94a3b8 !important;
          }
          .data-scope-preview-panel code {
            overflow-wrap: anywhere;
            word-break: break-word;
          }
        `}</style>

        <Stack tokens={{ childrenGap: 16 }} style={{ paddingTop: '12px' }}>
          <Stack horizontal horizontalAlign="space-between" verticalAlign="center">
            <MessageBar messageBarType={MessageBarType.info} style={{ flexGrow: 1, marginRight: '8px' }}>
              Tài khoản kiểm thử: <strong>{viewModel.selectedUserContext.userEmail}</strong>
              <br />
              Dữ liệu Ticket bên dưới là dữ liệu mô phỏng; chưa kết nối truy vấn TKT production.
            </MessageBar>
            <IconButton
              iconProps={{ iconName: 'History' }}
              title="Xem lịch sử Data Scope"
              aria-label="Xem lịch sử Data Scope"
              onClick={handleOpenAudit}
            />
          </Stack>

          {issues.length > 0 && (
            <MessageBar messageBarType={MessageBarType.warning}>
              Có {issues.length} gán quyền có cấu hình không hợp lệ: {issues.map((issue) => issue.assignmentId).join(', ')}.
            </MessageBar>
          )}

          <div style={{ padding: '12px', backgroundColor: '#f3f2f1', borderRadius: '4px' }}>
            <h4 style={{ margin: '0 0 8px 0', fontSize: '13px', color: '#323130' }}>Biểu thức lọc logic mô phỏng:</h4>
            <code style={{ fontSize: '12px', color: '#0078d4', wordBreak: 'break-all' }}>
              {logicalFilter}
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

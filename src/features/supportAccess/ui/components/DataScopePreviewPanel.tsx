import * as React from 'react';
import {
  DetailsList,
  Dropdown,
  Icon,
  IconButton,
  IColumn,
  IDropdownOption,
  MessageBar,
  MessageBarType,
  Panel,
  PanelType,
  SelectionMode,
  Stack,
  Text,
  TextField,
} from '@fluentui/react';
import { useIsMobile } from '@core/hooks';
import { formatTeamRegionText } from '@features/supportOrganization/constants';
import { PermissionAssignment } from '../../domain/models';
import { IDataScopePreviewTicket } from '../../domain/evaluators/TicketDataScopeFilterEngine';
import { DataScopeManagerViewModel } from '../viewmodels/DataScopeManagerViewModel';

const formatAssignmentOption = (assignment: PermissionAssignment): string =>
  `${assignment.principalKey} · ${assignment.permissionSetCode || 'Chưa có tập quyền'}`;

const formatScopeJson = (dataScopeJson: string): string => {
  try {
    return JSON.stringify(JSON.parse(dataScopeJson), null, 2);
  } catch {
    return dataScopeJson || '—';
  }
};

const getPrincipalTypeLabel = (assignment: PermissionAssignment): string => {
  switch (assignment.principalType) {
    case 'User': return 'Cá nhân';
    case 'M365Group': return 'Nhóm M365';
    case 'SupportTeam': return 'Đội HTKT';
    default: return assignment.principalType;
  }
};

const getPrincipalTypeIcon = (principalType: string): string => {
  switch (principalType) {
    case 'User': return 'Contact';
    case 'SupportTeam': return 'Group';
    case 'M365Group': return 'People';
    default: return 'Contact';
  }
};

const getPrincipalTypeBadgeStyle = (principalType: string): { bg: string; color: string } => {
  switch (principalType) {
    case 'User': return { bg: '#eff6fc', color: '#0078d4' };
    case 'SupportTeam': return { bg: '#f3e8ff', color: '#6b21a8' };
    case 'M365Group': return { bg: '#f0fdf4', color: '#15803d' };
    default: return { bg: '#f1f5f9', color: '#475569' };
  }
};

const onRenderOption = (option?: IDropdownOption): JSX.Element | null => {
  if (!option || !option.data) return option ? <span>{option.text}</span> : null;
  const assignment: PermissionAssignment = option.data;
  const iconName = getPrincipalTypeIcon(assignment.principalType);
  const code = assignment.permissionSetCode || 'Chưa có tập quyền';

  return (
    <Stack horizontal verticalAlign="center" horizontalAlign="space-between" style={{ width: '100%', padding: '4px 0' }}>
      <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }}>
        <Icon iconName={iconName} style={{ color: '#0078d4', fontSize: '15px' }} />
        <Text style={{ fontWeight: 500, color: '#0f172a', fontSize: '13px' }}>{assignment.principalKey}</Text>
      </Stack>
      <span
        style={{
          backgroundColor: '#f1f5f9',
          color: '#0078d4',
          borderRadius: '4px',
          padding: '2px 8px',
          fontSize: '11px',
          fontWeight: 600,
          border: '1px solid #e2e8f0',
        }}
      >
        {code}
      </span>
    </Stack>
  );
};

const onRenderTitle = (options?: IDropdownOption[]): JSX.Element | null => {
  const option = options && options[0];
  if (!option || !option.data) return option ? <span>{option.text}</span> : null;
  const assignment: PermissionAssignment = option.data;
  const iconName = getPrincipalTypeIcon(assignment.principalType);
  const code = assignment.permissionSetCode || 'Chưa có tập quyền';

  return (
    <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }} style={{ height: '100%' }}>
      <Icon iconName={iconName} style={{ color: '#0078d4', fontSize: '15px' }} />
      <span style={{ fontWeight: 500, color: '#0f172a', fontSize: '13px' }}>{assignment.principalKey}</span>
      <span
        style={{
          backgroundColor: '#eff6fc',
          color: '#0078d4',
          borderRadius: '4px',
          padding: '2px 8px',
          fontSize: '11px',
          fontWeight: 600,
          border: '1px solid #c7e0f4',
          marginLeft: '4px',
        }}
      >
        {code}
      </span>
    </Stack>
  );
};

export interface IDataScopePreviewPanelProps {
  isOpen: boolean;
  onDismiss: () => void;
  assignments: PermissionAssignment[];
  initialAssignmentId?: number | string;
  defaultTestUserEmail?: string;
  focusTarget?: HTMLElement | null;
}

export const DataScopePreviewPanel: React.FC<IDataScopePreviewPanelProps> = ({
  isOpen,
  onDismiss,
  assignments,
  initialAssignmentId,
  defaultTestUserEmail = '',
  focusTarget,
}) => {
  const isMobile = useIsMobile();
  const [isMaximized, setIsMaximized] = React.useState(false);
  const [selectedAssignmentId, setSelectedAssignmentId] = React.useState<string | undefined>();
  const [testUserEmail, setTestUserEmail] = React.useState('');

  React.useEffect(() => {
    if (!isOpen) {
      setSelectedAssignmentId(undefined);
      setTestUserEmail('');
      return;
    }
    setSelectedAssignmentId(initialAssignmentId === undefined ? undefined : String(initialAssignmentId));
  }, [initialAssignmentId, isOpen]);

  const selectedAssignment = React.useMemo(
    () => assignments.find((assignment) => String(assignment.id) === selectedAssignmentId) || null,
    [assignments, selectedAssignmentId],
  );
  const defaultUserForAssignment = selectedAssignment?.principalType === 'User'
    ? selectedAssignment.principalKey
    : defaultTestUserEmail;

  React.useEffect(() => {
    if (isOpen) setTestUserEmail(defaultUserForAssignment);
  }, [defaultUserForAssignment, isOpen, selectedAssignmentId]);

  const viewModel = React.useMemo(
    () => new DataScopeManagerViewModel(selectedAssignment, testUserEmail),
    [selectedAssignment, testUserEmail],
  );
  const filteredTickets = viewModel.getFilteredTickets();
  const issues = viewModel.getIssues();

  const assignmentOptions: IDropdownOption[] = assignments.map((assignment) => ({
    key: String(assignment.id),
    text: formatAssignmentOption(assignment),
    data: assignment,
  }));
  const columns: IColumn[] = [
    { key: 'ticketNumber', name: 'Mã Ticket', fieldName: 'ticketNumber', minWidth: 100, maxWidth: 120 },
    {
      key: 'regionKey',
      name: 'Khu vực',
      fieldName: 'regionKey',
      minWidth: 90,
      maxWidth: 110,
      onRender: (item: IDataScopePreviewTicket) => formatTeamRegionText(item.regionKey),
    },
    { key: 'projectKey', name: 'Dự án', fieldName: 'projectKey', minWidth: 110, maxWidth: 140 },
    {
      key: 'userRoleRelation',
      name: 'Tài khoản liên quan',
      minWidth: 210,
      onRender: (item: IDataScopePreviewTicket) => {
        const userEmail = (testUserEmail || defaultUserForAssignment || '').trim().toLowerCase();
        const createdBy = (item.createdByEmail || '').trim().toLowerCase();
        const assignee = (item.primaryAssigneeEmail || '').trim().toLowerCase();
        const participants = (item.participantEmails || []).map((e) => e.trim().toLowerCase());

        let relationLabel = `Người tạo: ${item.createdByEmail}`;
        if (userEmail && createdBy === userEmail) {
          relationLabel = `Người tạo: ${item.createdByEmail}`;
        } else if (userEmail && assignee === userEmail) {
          relationLabel = `Xử lý chính: ${item.primaryAssigneeEmail}`;
        } else if (userEmail && participants.includes(userEmail)) {
          relationLabel = `Tham gia: ${item.participantEmails.join(', ')}`;
        }

        console.log(
          '[DATA_SCOPE_DEBUG] DataScopePreviewPanel column userRoleRelation render:',
          JSON.stringify({
            ticketNumber: item.ticketNumber,
            userEmail,
            relationLabel,
            createdByEmail: item.createdByEmail,
            primaryAssigneeEmail: item.primaryAssigneeEmail,
            participantEmails: item.participantEmails,
          })
        );

        return (
          <span style={{ fontSize: '13px', color: '#334155', fontWeight: 500 }}>
            {relationLabel}
          </span>
        );
      },
    },
  ];

  const renderTicketCard = (ticket: IDataScopePreviewTicket): JSX.Element => {
    const userEmail = (testUserEmail || defaultUserForAssignment || '').trim().toLowerCase();
    const createdBy = (ticket.createdByEmail || '').trim().toLowerCase();
    const assignee = (ticket.primaryAssigneeEmail || '').trim().toLowerCase();
    const participants = (ticket.participantEmails || []).map((e) => e.trim().toLowerCase());

    let relationLabel = `Người tạo: ${ticket.createdByEmail}`;
    if (userEmail && createdBy === userEmail) {
      relationLabel = `Người tạo: ${ticket.createdByEmail}`;
    } else if (userEmail && assignee === userEmail) {
      relationLabel = `Xử lý chính: ${ticket.primaryAssigneeEmail}`;
    } else if (userEmail && participants.includes(userEmail)) {
      relationLabel = `Tham gia: ${ticket.participantEmails.join(', ')}`;
    }

    return (
      <div
        key={String(ticket.id)}
        style={{
          border: '1px solid #e2e8f0',
          borderRadius: '8px',
          padding: '12px',
          background: '#ffffff',
        }}
      >
        <Stack tokens={{ childrenGap: 6 }}>
          <Text style={{ fontWeight: 600 }}>{ticket.ticketNumber}</Text>
          <Text variant="small">Khu vực: {formatTeamRegionText(ticket.regionKey) || '—'}</Text>
          <Text variant="small">Dự án: {ticket.projectKey || '—'}</Text>
          <Text variant="small">{relationLabel}</Text>
        </Stack>
      </div>
    );
  };

  return (
    <Panel
      isOpen={isOpen}
      onDismiss={onDismiss}
      type={PanelType.custom}
      customWidth={isMaximized ? '96vw' : '640px'}
      className="data-scope-preview-panel"
      isBlocking={false}
      hasCloseButton={false}
      elementToFocusOnDismiss={focusTarget}
      onRenderHeader={() => (
        <Stack
          horizontal
          horizontalAlign="space-between"
          verticalAlign="center"
          style={{ padding: '18px 24px', borderBottom: '1px solid #e2e8f0', backgroundColor: '#ffffff' }}
        >
          <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 10 }}>
            <div
              style={{
                width: '34px', height: '34px', borderRadius: '8px', backgroundColor: '#eff6fc',
                display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0078d4',
              }}
            >
              <Icon iconName="Filter" style={{ fontSize: '18px' }} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 700, color: '#0f172a' }}>
                Xem trước Phễu Lọc Phạm vi Dữ liệu
              </h2>
              <span style={{ fontSize: '12px', color: '#64748b' }}>
                Đánh giá từng gán quyền bằng dữ liệu mô phỏng.
              </span>
            </div>
          </Stack>
          <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }}>
            <IconButton
              iconProps={{ iconName: isMaximized ? 'BackToWindow' : 'FullWidth' }}
              title={isMaximized ? 'Thu nhỏ bảng xem trước' : 'Phóng to bảng xem trước'}
              ariaLabel={isMaximized ? 'Thu nhỏ bảng xem trước' : 'Phóng to bảng xem trước'}
              onClick={() => setIsMaximized((value) => !value)}
              styles={{ root: { minWidth: 36, minHeight: 36, color: '#0078d4', borderRadius: '6px', backgroundColor: '#f1f5f9' } }}
            />
            <IconButton
              iconProps={{ iconName: 'Cancel' }}
              title="Đóng bảng xem trước"
              ariaLabel="Đóng bảng xem trước"
              onClick={onDismiss}
              styles={{ root: { minWidth: 36, minHeight: 36, color: '#64748b', borderRadius: '6px' } }}
            />
          </Stack>
        </Stack>
      )}
    >
      <style>{`
        .data-scope-preview-panel .ms-Panel-main { width: ${isMaximized ? '96vw !important' : 'min(720px, 92vw) !important'}; }
        @media (max-width: 768px) {
          .data-scope-preview-panel .ms-Panel-main { width: 100% !important; }
          .data-scope-preview-panel .ms-Panel-content { padding-left: 16px; padding-right: 16px; }
        }
        @media (min-width: 1025px) {
          .data-scope-preview-panel .ms-Panel-main { width: ${isMaximized ? '96vw !important' : '640px !important'}; }
        }
        .data-scope-preview-panel code { overflow-wrap: anywhere; word-break: break-word; }
      `}</style>

      <Stack tokens={{ childrenGap: 16 }} style={{ paddingTop: '12px' }}>
        <MessageBar messageBarType={MessageBarType.info}>
          Danh sách Ticket bên dưới là dữ liệu mô phỏng, chưa kết nối truy vấn Ticket production.
        </MessageBar>

        <Dropdown
          label="Chọn gán quyền cần xem"
          placeholder="Chọn một gán quyền"
          options={assignmentOptions}
          selectedKey={selectedAssignmentId}
          onChange={(_, option) => setSelectedAssignmentId(option ? String(option.key) : undefined)}
          onRenderOption={onRenderOption}
          onRenderTitle={onRenderTitle}
          calloutProps={{
            styles: {
              root: {
                boxShadow: '0 8px 24px rgba(15, 23, 42, 0.14)',
                borderRadius: '8px',
                border: '1px solid #e2e8f0',
                marginTop: '4px',
              },
            },
          }}
          disabled={assignments.length === 0}
          styles={{
            dropdown: { maxWidth: '100%', borderRadius: '6px' },
            title: { display: 'flex', alignItems: 'center', height: '36px' },
          }}
        />

        {!selectedAssignment ? (
          <MessageBar messageBarType={MessageBarType.info}>
            {assignments.length === 0
              ? 'Chưa có gán quyền nào để mô phỏng.'
              : 'Hãy chọn một gán quyền để xem phễu lọc riêng của bản ghi đó.'}
          </MessageBar>
        ) : (
          <>
            <div
              style={{
                padding: '14px 16px',
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: '8px',
                boxShadow: '0 1px 3px rgba(0,0,0,0.02)',
              }}
            >
              <Stack tokens={{ childrenGap: 12 }}>
                <Stack horizontal horizontalAlign="space-between" verticalAlign="center" wrap tokens={{ childrenGap: 12 }}>
                  <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 10 }}>
                    <div
                      style={{
                        width: '36px',
                        height: '36px',
                        borderRadius: '8px',
                        backgroundColor: '#ffffff',
                        border: '1px solid #cbd5e1',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#0078d4',
                      }}
                    >
                      <Icon iconName={getPrincipalTypeIcon(selectedAssignment.principalType)} style={{ fontSize: '18px' }} />
                    </div>
                    <div>
                      <Text style={{ fontSize: '14px', fontWeight: 700, color: '#0f172a', display: 'block' }}>
                        {selectedAssignment.principalKey}
                      </Text>
                      <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 6 }} style={{ marginTop: '2px' }}>
                        <span
                          style={{
                            backgroundColor: getPrincipalTypeBadgeStyle(selectedAssignment.principalType).bg,
                            color: getPrincipalTypeBadgeStyle(selectedAssignment.principalType).color,
                            borderRadius: '12px',
                            padding: '2px 8px',
                            fontSize: '11px',
                            fontWeight: 600,
                          }}
                        >
                          {getPrincipalTypeLabel(selectedAssignment)}
                        </span>
                      </Stack>
                    </div>
                  </Stack>

                  <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 14 }}>
                    <Stack verticalAlign="end">
                      <span style={{ fontSize: '11px', color: '#64748b', marginBottom: '2px' }}>Tập quyền</span>
                      <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 4 }}>
                        <Icon iconName="Shield" style={{ color: '#0078d4', fontSize: '13px' }} />
                        <Text style={{ fontWeight: 600, color: '#0f172a', fontSize: '13px' }}>
                          {selectedAssignment.permissionSetCode || 'Chưa có tập quyền'}
                        </Text>
                      </Stack>
                    </Stack>

                    <span
                      style={{
                        backgroundColor: selectedAssignment.isActive ? '#dcfce7' : '#fee2e2',
                        color: selectedAssignment.isActive ? '#15803d' : '#b91c1c',
                        borderRadius: '12px',
                        padding: '4px 10px',
                        fontSize: '12px',
                        fontWeight: 600,
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px',
                      }}
                    >
                      <span
                        style={{
                          width: '6px',
                          height: '6px',
                          borderRadius: '50%',
                          backgroundColor: selectedAssignment.isActive ? '#16a34a' : '#dc2626',
                        }}
                      />
                      {selectedAssignment.isActive ? 'Hoạt động' : 'Đã ngưng'}
                    </span>
                  </Stack>
                </Stack>
              </Stack>
            </div>

            {!selectedAssignment.isActive && (
              <MessageBar messageBarType={MessageBarType.warning}>
                Gán quyền này đã ngưng hoạt động nên phễu lọc bị từ chối.
              </MessageBar>
            )}

            {issues.length > 0 && (
              <MessageBar messageBarType={MessageBarType.warning}>
                Cấu hình phạm vi dữ liệu không hợp lệ: {issues.map((issue) => issue.message).join(' ')}
              </MessageBar>
            )}

            {viewModel.hasDynamicScope() && selectedAssignment.principalType === 'User' && (
              <MessageBar messageBarType={MessageBarType.info}>
                Tài khoản kiểm thử: <strong>{testUserEmail || 'Chưa có tài khoản hợp lệ'}</strong>
              </MessageBar>
            )}

            {viewModel.isTestUserEmailRequired() && (
              <TextField
                label="Tài khoản kiểm thử"
                value={testUserEmail}
                type="email"
                ariaLabel="Tài khoản kiểm thử"
                placeholder="Nhập Email hoặc UPN"
                errorMessage={testUserEmail && !viewModel.isTestUserEmailValid() ? 'Email hoặc UPN không đúng định dạng.' : undefined}
                onChange={(_, value) => setTestUserEmail(value || '')}
              />
            )}

            {viewModel.hasDynamicScope() && !viewModel.isTestUserEmailValid() && (
              <MessageBar messageBarType={MessageBarType.warning}>
                Cần nhập tài khoản kiểm thử hợp lệ để mô phỏng phạm vi dữ liệu động.
              </MessageBar>
            )}

            <div style={{ padding: '12px', backgroundColor: '#f3f2f1', borderRadius: '4px' }}>
              <h4 style={{ margin: '0 0 8px 0', fontSize: '13px', color: '#323130' }}>Biểu thức lọc logic mô phỏng:</h4>
              <code style={{ fontSize: '12px', color: '#0078d4' }}>{viewModel.getLogicalFilterDescription()}</code>
            </div>

            <div style={{ padding: '12px', backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '4px' }}>
              <h4 style={{ margin: '0 0 8px 0', fontSize: '13px', color: '#323130' }}>Cấu hình phạm vi dữ liệu:</h4>
              <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: '12px', color: '#334155' }}>
                {formatScopeJson(selectedAssignment.dataScopeJson)}
              </pre>
            </div>

            <Stack tokens={{ childrenGap: 8 }}>
              <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 600 }}>
                Ticket hiển thị ({filteredTickets.length} / {viewModel.mockTickets.length})
              </h4>
              {isMobile ? (
                <Stack tokens={{ childrenGap: 8 }}>
                  {filteredTickets.length > 0
                    ? filteredTickets.map(renderTicketCard)
                    : <Text variant="small">Không có Ticket mô phỏng phù hợp.</Text>}
                </Stack>
              ) : (
                <div style={{ overflowX: 'auto', maxWidth: '100%' }}>
                  <DetailsList
                    items={filteredTickets}
                    columns={columns}
                    selectionMode={SelectionMode.none}
                    compact
                  />
                </div>
              )}
            </Stack>
          </>
        )}
      </Stack>
    </Panel>
  );
};

export default DataScopePreviewPanel;

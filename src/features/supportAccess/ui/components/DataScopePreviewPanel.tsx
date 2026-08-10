import * as React from 'react';
import {
  Callout,
  DetailsList,
  DirectionalHint,
  Icon,
  IconButton,
  IColumn,
  ITextFieldStyles,
  MessageBar,
  MessageBarType,
  Panel,
  PanelType,
  PrimaryButton,
  SearchBox,
  SelectionMode,
  Spinner,
  SpinnerSize,
  Stack,
  Text,
  TextField,
} from '@fluentui/react';

import { useIsMobile } from '@core/hooks';
import { formatTeamRegionText } from '@features/supportOrganization/constants';

import type { IDataScopePreviewTicket } from '../../domain/evaluators/TicketDataScopeFilterEngine';
import type { PermissionAssignment } from '../../domain/models';
import type { DataScopePreviewService } from '../../services/DataScopePreviewService';
import { useDataScopePreviewVM } from '../viewmodels/useDataScopePreviewVM';


const customTextFieldStyles: Partial<ITextFieldStyles> = {
  fieldGroup: {
    height: '38px',
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    backgroundColor: '#ffffff',
    transition: 'all 0.15s ease-in-out',
    selectors: {
      ':hover': {
        borderColor: '#0078d4',
        backgroundColor: '#f8fafc',
      },
      ':focus-within': {
        borderColor: '#0078d4',
        boxShadow: '0 0 0 3px rgba(0, 120, 212, 0.15)',
      },
      ':after': {
        display: 'none',
      },
    },
  },
  field: {
    fontSize: '13px',
    color: '#0f172a',
    padding: '0 12px',
  },
};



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

const normalizeEmail = (value?: string): string => (value || '').trim().toLowerCase();

const getRelationLabel = (ticket: IDataScopePreviewTicket, testUserEmail: string): string => {
  const userEmail = normalizeEmail(testUserEmail);
  let label = ticket.createdByEmail ? `Người tạo: ${ticket.createdByEmail}` : 'Không có tài khoản liên quan';

  if (userEmail && normalizeEmail(ticket.createdByEmail) === userEmail) {
    label = `Người tạo: ${ticket.createdByEmail}`;
  } else if (userEmail && normalizeEmail(ticket.primaryAssigneeEmail) === userEmail) {
    label = `Xử lý chính: ${ticket.primaryAssigneeEmail}`;
  } else if ((ticket.participantEmails || []).some((email) => normalizeEmail(email) === userEmail)) {
    label = `Tham gia: ${(ticket.participantEmails || []).join(', ')}`;
  }

  console.log(
    '[DATA_SCOPE_PREVIEW_DEBUG] DataScopePreviewPanel getRelationLabel:',
    JSON.stringify(
      {
        ticketNumber: ticket.ticketNumber,
        projectKey: ticket.projectKey,
        regionKey: ticket.regionKey,
        testUserEmail,
        createdByEmail: ticket.createdByEmail,
        primaryAssigneeEmail: ticket.primaryAssigneeEmail,
        participantEmails: ticket.participantEmails,
        computedLabel: label,
      },
      null,
      2
    )
  );

  return label;
};

const TicketCard: React.FC<{ ticket: IDataScopePreviewTicket; testUserEmail: string }> = ({ ticket, testUserEmail }) => (
  <div style={{ border: '1px solid #e2e8f0', borderRadius: 8, padding: 12, background: '#ffffff' }}>
    <Stack tokens={{ childrenGap: 6 }}>
      <Text style={{ fontWeight: 600 }}>{ticket.ticketNumber}</Text>
      <Text variant="small">Khu vực: {formatTeamRegionText(ticket.regionKey) || '—'}</Text>
      <Text variant="small">Dự án: {ticket.projectKey || '—'}</Text>
      <Text variant="small">{getRelationLabel(ticket, testUserEmail)}</Text>
    </Stack>
  </div>
);

export interface IDataScopePreviewPanelProps {
  isOpen: boolean;
  onDismiss: () => void;
  assignments: PermissionAssignment[];
  initialAssignmentId?: number | string;
  defaultTestUserEmail?: string;
  focusTarget?: HTMLElement | null;
  previewService?: DataScopePreviewService;
  resolvePrincipalName?: (key: string, type: string) => string | undefined;
}

export const DataScopePreviewPanel: React.FC<IDataScopePreviewPanelProps> = ({
  isOpen,
  onDismiss,
  assignments,
  initialAssignmentId,
  defaultTestUserEmail = '',
  focusTarget,
  previewService,
  resolvePrincipalName,
}) => {
  const isMobile = useIsMobile();
  const [isMaximized, setIsMaximized] = React.useState(false);
  const [selectedAssignmentId, setSelectedAssignmentId] = React.useState<string | undefined>();
  const [testUserEmail, setTestUserEmail] = React.useState('');
  const [dropdownSearch, setDropdownSearch] = React.useState('');

  React.useEffect(() => {
    if (!isOpen) {
      setSelectedAssignmentId(undefined);
      setTestUserEmail('');
      setDropdownSearch('');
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

  const preview = useDataScopePreviewVM(isOpen, selectedAssignment, testUserEmail, previewService);




  const filteredAssignments = React.useMemo(() => {
    if (!dropdownSearch.trim()) return assignments;
    const q = dropdownSearch.trim().toLowerCase();
    return assignments.filter((assignment) => {
      const resolvedName = resolvePrincipalName ? resolvePrincipalName(assignment.principalKey, assignment.principalType) : undefined;
      const nameMatch = resolvedName && resolvedName.toLowerCase().includes(q);
      const keyMatch = assignment.principalKey.toLowerCase().includes(q);
      const setMatch = (assignment.permissionSetCode || '').toLowerCase().includes(q);
      return Boolean(nameMatch || keyMatch || setMatch);
    });
  }, [assignments, dropdownSearch, resolvePrincipalName]);

  const [isDropdownOpen, setIsDropdownOpen] = React.useState(false);
  const dropdownTriggerRef = React.useRef<HTMLDivElement>(null);

  const handleDropdownSelect = React.useCallback((assignment: PermissionAssignment) => {
    setSelectedAssignmentId(String(assignment.id));
    setDropdownSearch('');
    setIsDropdownOpen(false);
  }, []);

  const selectedAssignmentForDropdown = React.useMemo(
    () => assignments.find((a) => String(a.id) === selectedAssignmentId),
    [assignments, selectedAssignmentId]
  );

  const renderDropdownTrigger = () => {
    const sa = selectedAssignmentForDropdown;
    const resolvedName = sa && resolvePrincipalName ? resolvePrincipalName(sa.principalKey, sa.principalType) : undefined;
    const displayName = sa ? (resolvedName ? `${resolvedName} (${sa.principalKey})` : sa.principalKey) : null;
    return (
      <div
        ref={dropdownTriggerRef}
        role="combobox"
        aria-expanded={isDropdownOpen}
        aria-haspopup="listbox"
        aria-label="Chọn gán quyền cần xem"
        onClick={() => !isDropdownOpen && assignments.length > 0 && setIsDropdownOpen(true)}
        style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          height: 42, padding: '0 36px 0 14px', position: 'relative',
          borderRadius: 8, border: `1px solid ${isDropdownOpen ? '#0078d4' : '#cbd5e1'}`,
          backgroundColor: '#ffffff', cursor: assignments.length === 0 ? 'not-allowed' : 'pointer',
          opacity: assignments.length === 0 ? 0.6 : 1,
          boxShadow: isDropdownOpen ? '0 0 0 3px rgba(0, 120, 212, 0.15)' : undefined,
          transition: 'border-color 0.15s ease-in-out, box-shadow 0.15s ease-in-out',
        }}
      >
        {sa ? (
          <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }} style={{ flex: 1, minWidth: 0 }}>
            <Icon iconName={getPrincipalTypeIcon(sa.principalType)} style={{ color: '#0078d4', fontSize: 15, flexShrink: 0 }} />
            <span style={{ fontWeight: 500, color: '#0f172a', fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{displayName}</span>
            <span style={{ backgroundColor: '#eff6fc', color: '#0078d4', borderRadius: 4, padding: '2px 8px', fontSize: 11, fontWeight: 600, border: '1px solid #c7e0f4', flexShrink: 0 }}>
              {sa.permissionSetCode || 'Chưa có tập quyền'}
            </span>
          </Stack>
        ) : (
          <span style={{ color: '#64748b', fontSize: 13 }}>Chọn một gán quyền</span>
        )}
        <Icon
          iconName="ChevronDown"
          style={{
            position: 'absolute', right: 12, top: '50%', transform: `translateY(-50%) rotate(${isDropdownOpen ? 180 : 0}deg)`,
            color: '#64748b', fontSize: 12, transition: 'transform 0.15s ease',
          }}
        />
      </div>
    );
  };

  const renderAssignmentCallout = () => (
    <Callout
      target={dropdownTriggerRef}
      isBeakVisible={false}
      onDismiss={() => { setIsDropdownOpen(false); setDropdownSearch(''); }}
      directionalHint={DirectionalHint.bottomLeftEdge}
      directionalHintFixed
      calloutWidth={dropdownTriggerRef.current?.clientWidth}
      styles={{
        calloutMain: {
          borderRadius: 8,
          border: '1px solid #e2e8f0',
          boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1), 0 8px 10px -6px rgba(0,0,0,0.05)',
          overflow: 'hidden',
        },
      }}
    >
      {/* Search box */}
      <div style={{ padding: '8px 10px', borderBottom: '1px solid #e2e8f0', backgroundColor: '#ffffff' }}>
        <SearchBox
          placeholder="Tìm kiếm nhân viên, email hoặc tập quyền..."
          value={dropdownSearch}
          autoFocus
          onChange={(_, v) => setDropdownSearch(v || '')}
          onClear={() => setDropdownSearch('')}
          styles={{
            root: {
              height: 34, borderRadius: 6, border: '1px solid #cbd5e1', backgroundColor: '#f8fafc',
              selectors: { ':after': { display: 'none' }, ':hover': { borderColor: '#0078d4', backgroundColor: '#ffffff' }, ':focus-within': { borderColor: '#0078d4', backgroundColor: '#ffffff', boxShadow: '0 0 0 2px rgba(0,120,212,0.15)' } },
            },
            iconContainer: { height: 32 },
            field: { fontSize: 13, color: '#0f172a' },
          }}
        />
      </div>
      {/* Options list */}
      <div
        role="listbox"
        style={{
          maxHeight: 300, overflowY: 'auto',
          scrollbarWidth: 'thin' as const, scrollbarColor: '#cbd5e1 transparent',
        }}
      >
        {filteredAssignments.length === 0 ? (
          <div style={{ padding: '12px 16px', color: '#64748b', fontSize: 13 }}>Không có kết quả phù hợp.</div>
        ) : filteredAssignments.map((assignment) => {
          const resolvedName = resolvePrincipalName ? resolvePrincipalName(assignment.principalKey, assignment.principalType) : undefined;
          const isSelected = String(assignment.id) === selectedAssignmentId;
          return (
            <div
              key={String(assignment.id)}
              role="option"
              aria-selected={isSelected}
              onClick={() => handleDropdownSelect(assignment)}
              style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '8px 14px', cursor: 'pointer', minHeight: 48,
                backgroundColor: isSelected ? '#eff6fc' : '#ffffff',
                borderLeft: isSelected ? '3px solid #0078d4' : '3px solid transparent',
                transition: 'background 0.1s ease',
              }}
              onMouseEnter={(e) => { if (!isSelected) (e.currentTarget as HTMLDivElement).style.backgroundColor = '#f8fafc'; }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLDivElement).style.backgroundColor = isSelected ? '#eff6fc' : '#ffffff'; }}
            >
              <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 10 }} style={{ flex: 1, minWidth: 0 }}>
                <Icon iconName={getPrincipalTypeIcon(assignment.principalType)} style={{ color: '#0078d4', fontSize: 16, flexShrink: 0 }} />
                <Stack tokens={{ childrenGap: 2 }} style={{ minWidth: 0 }}>
                  <Text style={{ fontWeight: 600, color: '#0f172a', fontSize: 13, lineHeight: '18px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {resolvedName || assignment.principalKey}
                  </Text>
                  {resolvedName && (
                    <Text style={{ fontSize: 11, color: '#64748b', fontFamily: 'monospace', lineHeight: '14px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {assignment.principalKey}
                    </Text>
                  )}
                </Stack>
              </Stack>
              <span style={{ backgroundColor: '#f1f5f9', color: '#0078d4', borderRadius: 4, padding: '3px 8px', fontSize: 11, fontWeight: 600, border: '1px solid #e2e8f0', whiteSpace: 'nowrap', marginLeft: 8, flexShrink: 0 }}>
                {assignment.permissionSetCode || 'Chưa có tập quyền'}
              </span>
            </div>
          );
        })}
      </div>
    </Callout>
  );
  const columns = React.useMemo<IColumn[]>(() => [
    { key: 'ticketNumber', name: 'Mã Ticket', fieldName: 'ticketNumber', minWidth: 100, maxWidth: 140 },
    {
      key: 'regionKey', name: 'Khu vực', fieldName: 'regionKey', minWidth: 90, maxWidth: 110,
      onRender: (item: IDataScopePreviewTicket) => formatTeamRegionText(item.regionKey),
    },
    { key: 'projectKey', name: 'Dự án', fieldName: 'projectKey', minWidth: 110, maxWidth: 140 },
    {
      key: 'userRoleRelation', name: 'Tài khoản liên quan', minWidth: 210,
      onRender: (item: IDataScopePreviewTicket) => (
        <span style={{ fontSize: 13, color: '#334155', fontWeight: 500 }}>
          {getRelationLabel(item, testUserEmail)}
        </span>
      ),
    },
  ], [testUserEmail]);

  const canQuery = Boolean(previewService && selectedAssignment && preview.evaluation?.canLoad);
  const showUnavailable = Boolean(selectedAssignment && !previewService);
  const principalBadgeStyle = selectedAssignment ? getPrincipalTypeBadgeStyle(selectedAssignment.principalType) : undefined;

  return (
    <Panel
      isOpen={isOpen}
      onDismiss={onDismiss}
      type={PanelType.custom}
      customWidth={isMaximized ? '96vw' : '640px'}
      className="data-scope-preview-panel"
      isLightDismiss
      hasCloseButton={false}
      elementToFocusOnDismiss={focusTarget}
      onRenderHeader={() => (
        <Stack horizontal horizontalAlign="space-between" verticalAlign="center" style={{ padding: '18px 24px', borderBottom: '1px solid #e2e8f0', backgroundColor: '#ffffff' }}>
          <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 10 }}>
            <div style={{ width: 34, height: 34, borderRadius: 8, backgroundColor: '#eff6fc', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0078d4' }}>
              <Icon iconName="Filter" style={{ fontSize: 18 }} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#0f172a' }}>Xem trước Phễu Lọc Phạm vi Dữ liệu</h2>
              <span style={{ fontSize: 12, color: '#64748b' }}>Đối chiếu từng gán quyền với dữ liệu Ticket thực tế.</span>
            </div>
          </Stack>
          <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }}>
            <IconButton
              iconProps={{ iconName: isMaximized ? 'BackToWindow' : 'FullWidth' }}
              title={isMaximized ? 'Thu nhỏ bảng xem trước' : 'Phóng to bảng xem trước'}
              ariaLabel={isMaximized ? 'Thu nhỏ bảng xem trước' : 'Phóng to bảng xem trước'}
              onClick={() => setIsMaximized((value) => !value)}
              styles={{ root: { minWidth: 36, minHeight: 36, color: '#0078d4', borderRadius: 6, backgroundColor: '#f1f5f9' } }}
            />
            <IconButton iconProps={{ iconName: 'Cancel' }} title="Đóng bảng xem trước" ariaLabel="Đóng bảng xem trước" onClick={onDismiss} />
          </Stack>
        </Stack>
      )}
    >
      <style>{`
        .data-scope-preview-panel .ms-Panel-main { width: ${isMaximized ? '96vw !important' : 'min(720px, 92vw) !important'}; }
        @media (max-width: 768px) { .data-scope-preview-panel .ms-Panel-main { width: 100% !important; } .data-scope-preview-panel .ms-Panel-content { padding-left: 16px; padding-right: 16px; } }
        @media (min-width: 769px) and (max-width: 1024px) { .data-scope-preview-panel .ms-Panel-main { width: min(720px, 92vw) !important; } }
        @media (min-width: 1025px) { .data-scope-preview-panel .ms-Panel-main { width: ${isMaximized ? '96vw !important' : '640px !important'}; } }
        .data-scope-preview-panel code { overflow-wrap: anywhere; word-break: break-word; }

        /* Custom scrollbar mỏng 6px chuẩn /knowledge-ingestion cho Dropdown Callout */
        .ms-Dropdown-callout,
        .ms-Dropdown-callout [data-is-scrollable="true"],
        .ms-Dropdown-items {
          scrollbar-width: thin;
          scrollbar-color: #cbd5e1 transparent;
        }
        .ms-Dropdown-callout [data-is-scrollable="true"]::-webkit-scrollbar,
        .ms-Dropdown-items::-webkit-scrollbar {
          width: 6px !important;
          height: 6px !important;
        }
        .ms-Dropdown-callout [data-is-scrollable="true"]::-webkit-scrollbar-button,
        .ms-Dropdown-items::-webkit-scrollbar-button {
          display: none !important;
          height: 0 !important;
          width: 0 !important;
        }
        .ms-Dropdown-callout [data-is-scrollable="true"]::-webkit-scrollbar-track,
        .ms-Dropdown-items::-webkit-scrollbar-track {
          background: transparent !important;
        }
        .ms-Dropdown-callout [data-is-scrollable="true"]::-webkit-scrollbar-thumb,
        .ms-Dropdown-items::-webkit-scrollbar-thumb {
          background: #cbd5e1 !important;
          border-radius: 4px !important;
        }
        .ms-Dropdown-callout [data-is-scrollable="true"]::-webkit-scrollbar-thumb:hover,
        .ms-Dropdown-items::-webkit-scrollbar-thumb:hover {
          background: #94a3b8 !important;
        }
      `}</style>
      <Stack tokens={{ childrenGap: 16 }} style={{ paddingTop: 12 }}>
        <MessageBar messageBarType={MessageBarType.info}>
          Danh sách Ticket bên dưới được truy vấn trực tiếp từ SharePoint theo gán quyền đã chọn.
        </MessageBar>
        {/* Custom dropdown with search */}
        <div>
          <label style={{ display: 'block', fontSize: 13, fontWeight: 600, color: '#1e293b', marginBottom: 6 }}>Chọn gán quyền cần xem</label>
          {renderDropdownTrigger()}
          {isDropdownOpen && renderAssignmentCallout()}
        </div>
        {!selectedAssignment ? (
          <MessageBar messageBarType={MessageBarType.info}>
            {assignments.length === 0 ? 'Chưa có gán quyền nào để xem trước.' : 'Hãy chọn một gán quyền để xem phạm vi dữ liệu của bản ghi đó.'}
          </MessageBar>
        ) : (
          <>
            <div style={{ padding: '14px 16px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: 8 }}>
              <Stack horizontal horizontalAlign="space-between" verticalAlign="center" wrap tokens={{ childrenGap: 12 }}>
                <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 10 }}>
                  <Icon iconName={getPrincipalTypeIcon(selectedAssignment.principalType)} style={{ color: '#0078d4', fontSize: 18 }} />
                  <div>
                    <Text style={{ fontSize: 14, fontWeight: 700, color: '#0f172a', display: 'block' }}>{selectedAssignment.principalKey}</Text>
                    <span style={{ backgroundColor: principalBadgeStyle?.bg, color: principalBadgeStyle?.color, borderRadius: 12, padding: '2px 8px', fontSize: 11, fontWeight: 600 }}>{getPrincipalTypeLabel(selectedAssignment)}</span>
                  </div>
                </Stack>
                <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 14 }}>
                  <Stack verticalAlign="end"><span style={{ fontSize: 11, color: '#64748b' }}>Tập quyền</span><Text style={{ fontWeight: 600, fontSize: 13 }}>{selectedAssignment.permissionSetCode || 'Chưa có tập quyền'}</Text></Stack>
                  <span style={{ backgroundColor: selectedAssignment.isActive ? '#dcfce7' : '#fee2e2', color: selectedAssignment.isActive ? '#15803d' : '#b91c1c', borderRadius: 12, padding: '4px 10px', fontSize: 12, fontWeight: 600 }}>{selectedAssignment.isActive ? 'Hoạt động' : 'Đã ngưng'}</span>
                </Stack>
              </Stack>
            </div>
            {!selectedAssignment.isActive && <MessageBar messageBarType={MessageBarType.warning}>Gán quyền này đã ngưng hoạt động nên không thể truy vấn Ticket.</MessageBar>}
            {preview.evaluation?.issues.length ? <MessageBar messageBarType={MessageBarType.warning}>Cấu hình phạm vi dữ liệu không hợp lệ: {preview.evaluation.issues.map((issue: { message: string }) => issue.message).join(' ')}</MessageBar> : null}
            {preview.evaluation?.hasDynamicScope && selectedAssignment.principalType === 'User' && <MessageBar messageBarType={MessageBarType.info}>Tài khoản kiểm thử: <strong>{testUserEmail || 'Chưa có tài khoản hợp lệ'}</strong></MessageBar>}
            {preview.evaluation?.isTestUserEmailRequired && <TextField label="Tài khoản kiểm thử" value={testUserEmail} type="email" ariaLabel="Tài khoản kiểm thử" placeholder="Nhập email hoặc UPN" errorMessage={testUserEmail && !preview.evaluation.isTestUserEmailValid ? 'Email hoặc UPN không đúng định dạng.' : undefined} onChange={(_, value) => setTestUserEmail(value || '')} styles={customTextFieldStyles} />}
            {preview.evaluation?.hasDynamicScope && !preview.evaluation.isTestUserEmailValid && <MessageBar messageBarType={MessageBarType.warning}>Cần nhập tài khoản kiểm thử hợp lệ để truy vấn phạm vi dữ liệu động.</MessageBar>}
            <div style={{ padding: 12, backgroundColor: '#f3f2f1', borderRadius: 4 }}><h4 style={{ margin: '0 0 8px', fontSize: 13 }}>Biểu thức lọc phạm vi áp dụng:</h4><code style={{ fontSize: 12, color: '#0078d4' }}>{preview.evaluation?.logicalFilterDescription || 'KHÔNG KHẢ DỤNG'}</code></div>
            <div style={{ padding: 12, backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: 4 }}><h4 style={{ margin: '0 0 8px', fontSize: 13 }}>Cấu hình phạm vi dữ liệu:</h4><pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontSize: 12, color: '#334155' }}>{formatScopeJson(selectedAssignment.dataScopeJson)}</pre></div>
            {showUnavailable && <MessageBar messageBarType={MessageBarType.warning}>Dữ liệu Ticket thật chỉ khả dụng khi hệ thống đang kết nối SharePoint.</MessageBar>}
            {preview.errorMessage && <MessageBar messageBarType={MessageBarType.error} actions={<PrimaryButton text="Thử lại" onClick={preview.reload} disabled={!canQuery || preview.isLoading} />}>{preview.errorMessage}</MessageBar>}
            {preview.isLoading && <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }}><Spinner size={SpinnerSize.small} /><Text variant="small">Đang tải Ticket từ SharePoint...</Text></Stack>}
            <Stack tokens={{ childrenGap: 8 }}>
              <h4 style={{ margin: 0, fontSize: 14, fontWeight: 600 }}>Đã tải {preview.items.length} Ticket phù hợp</h4>
              {!preview.isLoading && canQuery && preview.items.length === 0 && !preview.errorMessage && <Text variant="small">Không có Ticket thật phù hợp.</Text>}
              {isMobile ? <Stack tokens={{ childrenGap: 8 }}>{preview.items.map((ticket: IDataScopePreviewTicket) => <TicketCard key={String(ticket.id)} ticket={ticket} testUserEmail={testUserEmail} />)}</Stack> : <div className="custom-scrollbar" style={{ overflowX: 'auto', maxWidth: '100%' }}><DetailsList items={[...preview.items]} columns={columns} selectionMode={SelectionMode.none} compact /></div>}
              {preview.hasMore && <PrimaryButton text="Tải thêm" onClick={preview.loadMore} disabled={preview.isLoading || !canQuery} styles={{ root: { alignSelf: 'flex-start', boxShadow: '0 1px 3px rgba(0, 120, 212, 0.3)' } }} />}
            </Stack>
          </>
        )}
      </Stack>
    </Panel>
  );
};

export default DataScopePreviewPanel;

import * as React from 'react';
import {
  DetailsList,
  SelectionMode,
  IColumn,
  PrimaryButton,
  IconButton,
  MessageBar,
  MessageBarType,
  Stack,
  Icon,
  Text,
  SearchBox,
  ISearchBoxStyles,
  Dropdown,
  IDropdownOption,
} from '@fluentui/react';
import type { WebPartContext } from '@microsoft/sp-webpart-base';
import { ITeamScope, SCOPE_TYPE_LABELS } from '../../domain/models/TeamScope';
import { TeamScopeFormDialog } from './TeamScopeFormDialog';
import { AuditHistoryPanel, AuditHistoryViewModel } from '@core/ui/AuditHistoryPanel';
import { AuditService } from '../../../../core/audit/services/AuditService';
import { MockAuditRepository } from '../../../../core/audit/repositories/mock/MockAuditRepository';
import { SharePointAuditRepository } from '../../../../core/audit/repositories/sharepoint/SharePointAuditRepository';
import { ConfirmDialog } from '@core/ui/fields';
import type { TeamScopeReferenceService } from '../../services/TeamScopeReferenceService';
import { toSupportDataAccessMessage } from '@features/supportCore';

export interface ITeamScopeListPanelProps {
  context?: WebPartContext;
  referenceService?: TeamScopeReferenceService;
  teamId: string;
  teamCode: string;
  scopes: ITeamScope[];
  onAddScope: (scope: Omit<ITeamScope, 'id'> & { id?: string }) => Promise<void> | void;
  onDeleteScope: (scopeId: string) => Promise<void> | void;
}

const PRIMARY_BUTTON_STYLES = {
  root: {
    borderRadius: '6px',
    height: '32px',
    fontSize: '13px',
    fontWeight: '600',
    boxShadow: '0 2px 4px rgba(0, 120, 212, 0.15)',
    transition: 'all 0.15s ease-in-out',
    selectors: {
      ':hover': {
        boxShadow: '0 4px 8px rgba(0, 120, 212, 0.25)',
      },
    },
  },
};

const SEARCH_BOX_STYLES: ISearchBoxStyles = {
  root: {
    borderRadius: '8px',
    border: '1px solid #cbd5e1',
    height: '36px',
    backgroundColor: '#ffffff',
    boxShadow: '0 1px 2px 0 rgba(15, 23, 42, 0.04)',
    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
    selectors: {
      ':hover': {
        borderColor: '#0078d4',
        boxShadow: '0 2px 4px -1px rgba(0, 120, 212, 0.1)',
      },
      ':focus-within': {
        borderColor: '#0078d4',
        boxShadow: '0 0 0 3px rgba(0, 120, 212, 0.16)',
      },
      '::after': {
        display: 'none',
      },
    },
  },
  field: {
    fontSize: '13.5px',
    color: '#1e293b',
    selectors: {
      '::placeholder': {
        color: '#94a3b8',
        opacity: 1,
      },
    },
  },
  iconContainer: {
    color: '#0078d4',
    fontSize: '15px',
  },
  clearButton: {
    selectors: {
      '.ms-Button': {
        color: '#94a3b8',
      },
      '.ms-Button:hover': {
        color: '#e11d48',
        backgroundColor: '#ffe4e6',
        borderRadius: '4px',
      },
    },
  },
};

const DROPDOWN_STYLES = {
  title: {
    borderRadius: '8px',
    height: '36px',
    lineHeight: '34px',
    border: '1px solid #cbd5e1',
    backgroundColor: '#ffffff',
    fontSize: '13.5px',
    color: '#1e293b',
    boxShadow: '0 1px 2px 0 rgba(15, 23, 42, 0.04)',
    transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
    selectors: {
      ':hover': {
        borderColor: '#0078d4',
        backgroundColor: '#f8fafc',
      },
    },
  },
  caretDownWrapper: {
    height: '34px',
    lineHeight: '34px',
    color: '#0078d4',
  },
  dropdown: {
    selectors: {
      ':focus .ms-Dropdown-title': {
        borderColor: '#0078d4',
        boxShadow: '0 0 0 3px rgba(0, 120, 212, 0.16)',
        borderRadius: '8px',
      },
    },
  },
};

function getPriorityBadgeStyle(priority: number): {
  bg: string;
  color: string;
  border: string;
} {
  if (priority <= 10) {
    return {
      bg: '#f3e8ff',
      color: '#6b21a8',
      border: '#e9d5ff',
    };
  }
  if (priority <= 20) {
    return {
      bg: '#fff7ed',
      color: '#c2410c',
      border: '#ffedd5',
    };
  }
  if (priority <= 30) {
    return {
      bg: '#eff6ff',
      color: '#1d4ed8',
      border: '#dbeafe',
    };
  }
  return {
    bg: '#f8fafc',
    color: '#475569',
    border: '#e2e8f0',
  };
}

export const TeamScopeListPanel: React.FC<ITeamScopeListPanelProps> = ({
  context,
  referenceService,
  teamId,
  teamCode,
  scopes,
  onAddScope,
  onDeleteScope,
}) => {
  const [isDialogOpen, setIsDialogOpen] = React.useState<boolean>(false);
  const [editingScope, setEditingScope] = React.useState<ITeamScope | undefined>(undefined);
  const [deletingScope, setDeletingScope] = React.useState<ITeamScope | undefined>(undefined);
  const [isDeleting, setIsDeleting] = React.useState<boolean>(false);
  const [conflictWarning, setConflictWarning] = React.useState<string | undefined>(undefined);

  // Search, Filter and Pagination states
  const [searchQuery, setSearchQuery] = React.useState<string>('');
  const [selectedScopeType, setSelectedScopeType] = React.useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = React.useState<string>('ALL');
  const [currentPage, setCurrentPage] = React.useState<number>(1);
  const [pageSize, setPageSize] = React.useState<number>(10);

  // Domain scopes are legacy group-profile data. Keep them in the model for
  // backward compatibility, but never expose them as editable supplemental
  // rules because current coverage comes from the capability matrix.
  const supplementaryScopes = React.useMemo(
    () => scopes.filter((scope) => scope.scopeType !== 'Domain'),
    [scopes],
  );

  // Reset pagination to page 1 on filter changes
  React.useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedScopeType, selectedStatus]);

  const auditRepo = React.useMemo(() => {
    return context ? new SharePointAuditRepository(context) : new MockAuditRepository();
  }, [context]);

  const auditVM = React.useMemo(() => {
    const auditService = new AuditService(auditRepo);
    return new AuditHistoryViewModel(auditService);
  }, [auditRepo]);

  const [auditState, setAuditState] = React.useState({
    isOpen: false,
    isLoading: false,
    versions: [],
    errorMessage: null,
    entityTitle: '',
  });

  const handleOpenAudit = async (item: ITeamScope) => {
    const fieldDictionary: Record<string, string> = {
      ScopeType: 'Loại phạm vi',
      ScopeValueKey: 'Giá trị phạm vi',
      Priority: 'Độ ưu tiên',
      TeamId: 'Mã nhóm hỗ trợ',
      IsActive: 'Trạng thái (Kích hoạt)'
    };

    const promise = auditVM.open(
      'TSS_TeamScopes', 
      Number(item.id), 
      item.scopeValueKey || item.scopeType,
      fieldDictionary
    );
    
    setAuditState({ ...auditVM });
    await promise;
    setAuditState({ ...auditVM });
  };

  const columns: IColumn[] = [
    {
      key: 'scopeType',
      name: 'Loại phạm vi',
      fieldName: 'scopeType',
      minWidth: 85,
      maxWidth: 120,
      isResizable: true,
      onRender: (item: ITeamScope) => {
        const label = SCOPE_TYPE_LABELS[item.scopeType] || item.scopeType;
        return (
          <span
            style={{
              fontSize: '12px',
              padding: '2px 8px',
              borderRadius: '4px',
              backgroundColor: '#f0f6ff',
              color: '#004578',
              fontWeight: 600,
              border: '1px solid #cce3ff',
              display: 'inline-block',
            }}
          >
            {label}
          </span>
        );
      },
    },
    {
      key: 'scopeValueKey',
      name: 'Mã giá trị',
      fieldName: 'scopeValueKey',
      minWidth: 90,
      maxWidth: 150,
      isResizable: true,
      onRender: (item: ITeamScope) => (
        <span style={{ fontFamily: 'Segoe UI, monospace', fontWeight: 600, color: '#201f1e' }}>
          {item.scopeValueKey || '-'}
        </span>
      ),
    },
    {
      key: 'priority',
      name: 'Độ ưu tiên',
      fieldName: 'priority',
      minWidth: 95,
      maxWidth: 130,
      isResizable: true,
      onRender: (item: ITeamScope) => {
        const styleInfo = getPriorityBadgeStyle(item.priority);
        return (
          <span
            title={`Độ ưu tiên ${item.priority}. Số nhỏ hơn có ưu tiên cao hơn.`}
            style={{
              fontSize: '11px',
              padding: '2px 8px',
              borderRadius: '6px',
              fontWeight: 700,
              backgroundColor: styleInfo.bg,
              color: styleInfo.color,
              border: `1px solid ${styleInfo.border}`,
              display: 'inline-block',
              boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
            }}
          >
            Ưu tiên {item.priority}
          </span>
        );
      },
    },
    {
      key: 'isActive',
      name: 'Trạng thái',
      fieldName: 'isActive',
      minWidth: 85,
      maxWidth: 110,
      isResizable: true,
      onRender: (item: ITeamScope) => (
        <span
          style={{
            fontSize: '11px',
            padding: '2px 8px',
            borderRadius: '10px',
            fontWeight: 600,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            backgroundColor: item.isActive ? '#e6f4ea' : '#f3f2f1',
            color: item.isActive ? '#137333' : '#5f6368',
          }}
        >
          <span
            style={{
              width: '6px',
              height: '6px',
              borderRadius: '50%',
              backgroundColor: item.isActive ? '#137333' : '#5f6368',
            }}
          />
          {item.isActive ? 'Hoạt động' : 'Tạm dừng'}
        </span>
      ),
    },
    {
      key: 'actions',
      name: 'Thao tác',
      minWidth: 80,
      maxWidth: 100,
      onRender: (item: ITeamScope) => (
        <Stack horizontal tokens={{ childrenGap: 0 }}>
          <IconButton
            aria-label={`Chỉnh sửa scope ${item.id}`}
            iconProps={{ iconName: 'Edit' }}
            title="Chỉnh sửa scope"
            styles={{
              root: { color: '#0078d4', borderRadius: '4px', width: 28, height: 28 },
              rootHovered: { backgroundColor: '#eff6fc' },
            }}
            onClick={() => {
              setEditingScope(item);
              setIsDialogOpen(true);
            }}
          />
          <IconButton
            aria-label={`Xem lịch sử thay đổi scope ${item.id}`}
            iconProps={{ iconName: 'History' }}
            title="Xem lịch sử thay đổi scope"
            styles={{
              root: { color: '#605e5c', borderRadius: '4px', width: 28, height: 28 },
              rootHovered: { backgroundColor: '#f3f2f1' },
            }}
            onClick={() => handleOpenAudit(item)}
          />
          <IconButton
            aria-label={`Xóa scope ${item.id}`}
            iconProps={{ iconName: 'Delete' }}
            title="Xóa scope"
            styles={{
              root: { color: '#a4262c', borderRadius: '4px', width: 28, height: 28 },
              rootHovered: { backgroundColor: '#fde7e9', color: '#a4262c' },
            }}
            onClick={() => setDeletingScope(item)}
          />
        </Stack>
      ),
    },
  ];

  const handleSaveScope = async (scope: Omit<ITeamScope, 'id'> & { id?: string }) => {
    setConflictWarning(undefined);
    try {
      await onAddScope(scope);
      setIsDialogOpen(false);
      setEditingScope(undefined);
    } catch (error) {
      const msg = toSupportDataAccessMessage(error, 'Không thể lưu phạm vi nhóm hỗ trợ.', 'Nhóm và năng lực');
      setConflictWarning(msg);
      throw error;
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingScope) return;
    setConflictWarning(undefined);
    try {
      setIsDeleting(true);
      await onDeleteScope(deletingScope.id);
      setDeletingScope(undefined);
    } catch (error) {
      const msg = toSupportDataAccessMessage(error, 'Không thể xóa phạm vi nhóm hỗ trợ.', 'Nhóm và năng lực');
      setConflictWarning(msg);
    } finally {
      setIsDeleting(false);
    }
  };

  const sortedScopes = React.useMemo(() => {
    const list = [...supplementaryScopes].sort((a, b) => {
      const timeA = a.modifiedDate ? new Date(a.modifiedDate).getTime() : 0;
      const timeB = b.modifiedDate ? new Date(b.modifiedDate).getTime() : 0;
      return timeB - timeA;
    });
    return list;
  }, [supplementaryScopes]);

  // Unique Scope Types for Filter Dropdown with Vietnamese labels
  const scopeTypeOptions: IDropdownOption[] = React.useMemo(() => {
    const types = Array.from(new Set(supplementaryScopes.map((s) => s.scopeType).filter(Boolean)));
    return [
      { key: 'ALL', text: 'Tất cả loại' },
      ...types.map((type) => ({
        key: type,
        text: SCOPE_TYPE_LABELS[type] || type,
      })),
    ];
  }, [supplementaryScopes]);

  const statusOptions: IDropdownOption[] = [
    { key: 'ALL', text: 'Tất cả trạng thái' },
    { key: 'ACTIVE', text: 'Hoạt động' },
    { key: 'INACTIVE', text: 'Tạm dừng' },
  ];

  // Filtered scopes based on Search & Dropdowns
  const filteredScopes = React.useMemo(() => {
    return sortedScopes.filter((scope) => {
      const typeLabel = SCOPE_TYPE_LABELS[scope.scopeType] || scope.scopeType;
      const matchesSearch =
        !searchQuery ||
        scope.scopeType.toLowerCase().includes(searchQuery.toLowerCase()) ||
        typeLabel.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (scope.scopeValueKey && scope.scopeValueKey.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesType = selectedScopeType === 'ALL' || scope.scopeType === selectedScopeType;
      const matchesStatus =
        selectedStatus === 'ALL' ||
        (selectedStatus === 'ACTIVE' && scope.isActive) ||
        (selectedStatus === 'INACTIVE' && !scope.isActive);

      return matchesSearch && matchesType && matchesStatus;
    });
  }, [sortedScopes, searchQuery, selectedScopeType, selectedStatus]);

  // Paginated Scopes computation
  const totalPages = Math.max(1, Math.ceil(filteredScopes.length / pageSize));
  const paginatedScopes = React.useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredScopes.slice(start, start + pageSize);
  }, [filteredScopes, currentPage, pageSize]);

  const pageSizeOptions: IDropdownOption[] = [
    { key: 5, text: '5 dòng / trang' },
    { key: 10, text: '10 dòng / trang' },
    { key: 20, text: '20 dòng / trang' },
    { key: 50, text: '50 dòng / trang' },
  ];

  return (
    <Stack tokens={{ childrenGap: 12 }} style={{ width: '100%' }}>
      {/* Header Summary & Search/Filter Toolbar */}
      <Stack tokens={{ childrenGap: 12 }}>
        <Stack horizontal horizontalAlign="space-between" verticalAlign="center" wrap tokens={{ childrenGap: 8 }}>
          <Text styles={{ root: { fontSize: '13px', color: '#605e5c' } }}>
            Đang áp dụng <b>{filteredScopes.length}</b> quy tắc bổ sung cho nhóm này.
          </Text>
          {supplementaryScopes.length > 0 && (
            <PrimaryButton
              aria-label="Thêm phạm vi nhận Ticket"
              text="Thêm phạm vi nhận Ticket"
              iconProps={{ iconName: 'Add' }}
              onClick={() => {
                setEditingScope(undefined);
                setIsDialogOpen(true);
              }}
              styles={PRIMARY_BUTTON_STYLES}
            />
          )}
        </Stack>

        {/* CommandBar Toolbar (SearchBox & Filters with responsive flex) */}
        {supplementaryScopes.length > 0 && (
          <Stack horizontal wrap verticalAlign="center" tokens={{ childrenGap: 8 }} style={{ width: '100%' }}>
            <div style={{ flex: '1 1 180px', minWidth: '150px' }}>
              <SearchBox
                placeholder="Tìm theo mã hoặc loại..."
                value={searchQuery}
                onChange={(_, newValue) => setSearchQuery(newValue || '')}
                onClear={() => setSearchQuery('')}
                styles={SEARCH_BOX_STYLES}
              />
            </div>
            <div style={{ width: '130px', flexShrink: 0 }}>
              <Dropdown
                selectedKey={selectedScopeType}
                options={scopeTypeOptions}
                onChange={(_, option) => setSelectedScopeType(String(option?.key || 'ALL'))}
                styles={DROPDOWN_STYLES}
              />
            </div>
            <div style={{ width: '140px', flexShrink: 0 }}>
              <Dropdown
                selectedKey={selectedStatus}
                options={statusOptions}
                onChange={(_, option) => setSelectedStatus(String(option?.key || 'ALL'))}
                styles={DROPDOWN_STYLES}
              />
            </div>
          </Stack>
        )}
      </Stack>

      {conflictWarning && (
        <MessageBar
          messageBarType={MessageBarType.warning}
          onDismiss={() => setConflictWarning(undefined)}
        >
          {conflictWarning}
        </MessageBar>
      )}

      {/* Empty State vs DetailsList */}
      {supplementaryScopes.length === 0 ? (
        <Stack
          horizontalAlign="center"
          verticalAlign="center"
          tokens={{ childrenGap: 12 }}
          style={{
            padding: '36px 20px',
            backgroundColor: '#faf9f8',
            borderRadius: '8px',
            border: '1px dashed #c8c6c4',
            textAlign: 'center',
          }}
        >
          <div
            style={{
              width: '44px',
              height: '44px',
              borderRadius: '50%',
              backgroundColor: '#eff6fc',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Icon iconName="BranchMerge" style={{ fontSize: '20px', color: '#0078d4' }} />
          </div>
          <Text variant="mediumPlus" styles={{ root: { fontWeight: 600, color: '#323130' } }}>
            Chưa có quy tắc bổ sung nào cho nhóm này
          </Text>
          <Text
            styles={{
              root: {
                fontSize: '13px',
                color: '#605e5c',
                maxWidth: '460px',
                lineHeight: '1.5',
              },
            }}
          >
            Có thể thêm Chuyên môn hoặc các tiêu chí bổ sung như Dự án, Khách hàng, Công nghệ, Khu vực, SLA và Mức độ sự cố để xếp hạng đề xuất nhóm.
          </Text>
          <PrimaryButton
            text="Tạo quy tắc bổ sung đầu tiên"
            iconProps={{ iconName: 'Add' }}
            onClick={() => {
              setEditingScope(undefined);
              setIsDialogOpen(true);
            }}
            styles={{ ...PRIMARY_BUTTON_STYLES, root: { marginTop: '8px' } }}
          />
        </Stack>
      ) : filteredScopes.length === 0 ? (
        <Stack
          horizontalAlign="center"
          verticalAlign="center"
          tokens={{ childrenGap: 8 }}
          style={{
            padding: '24px 16px',
            backgroundColor: '#faf9f8',
            borderRadius: '6px',
            border: '1px solid #f3f2f1',
            textAlign: 'center',
          }}
        >
          <Icon iconName="SearchIssue" style={{ fontSize: '20px', color: '#605e5c' }} />
          <Text styles={{ root: { color: '#605e5c', fontSize: '13px' } }}>
            Không tìm thấy quy tắc nhận Ticket phù hợp với bộ lọc hiện tại.
          </Text>
        </Stack>
      ) : (
        <Stack tokens={{ childrenGap: 8 }}>
          <div className="custom-scrollbar" style={{ overflowX: 'auto', width: '100%', maxWidth: '100%', boxSizing: 'border-box', WebkitOverflowScrolling: 'touch' }}>
            <DetailsList
              items={paginatedScopes}
              columns={columns}
              selectionMode={SelectionMode.none}
              onShouldVirtualize={() => false}
              compact
            />
          </div>

          {/* Pagination Footer */}
          {filteredScopes.length > 0 && (
            <Stack
              horizontal
              horizontalAlign="space-between"
              verticalAlign="center"
              wrap
              tokens={{ childrenGap: 8 }}
              style={{
                paddingTop: '8px',
                borderTop: '1px solid #f3f2f1',
                fontSize: '12px',
                color: '#605e5c',
              }}
            >
              <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 12 }}>
                <Text styles={{ root: { fontSize: '12px', color: '#605e5c' } }}>
                  Hiển thị <b>{Math.min((currentPage - 1) * pageSize + 1, filteredScopes.length)}</b> -{' '}
                  <b>{Math.min(currentPage * pageSize, filteredScopes.length)}</b> trong tổng số <b>{filteredScopes.length}</b> quy tắc
                </Text>
                {filteredScopes.length > 5 && (
                  <Dropdown
                    selectedKey={pageSize}
                    options={pageSizeOptions}
                    onChange={(_, option) => {
                      if (option) {
                        setPageSize(Number(option.key));
                        setCurrentPage(1);
                      }
                    }}
                    styles={{
                      root: { width: 120 },
                      title: { height: 28, lineHeight: '26px', fontSize: '12px', borderRadius: '4px', border: '1px solid #d2d0ce' },
                      caretDownWrapper: { height: 26, lineHeight: '26px' },
                    }}
                  />
                )}
              </Stack>

              {totalPages > 1 && (
                <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 4 }}>
                  <IconButton
                    iconProps={{ iconName: 'ChevronLeft' }}
                    title="Trang trước"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                    styles={{ root: { width: 28, height: 28 } }}
                  />
                  <Text styles={{ root: { fontSize: '12px', fontWeight: 600, color: '#323130', padding: '0 4px' } }}>
                    Trang {currentPage} / {totalPages}
                  </Text>
                  <IconButton
                    iconProps={{ iconName: 'ChevronRight' }}
                    title="Trang sau"
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                    styles={{ root: { width: 28, height: 28 } }}
                  />
                </Stack>
              )}
            </Stack>
          )}
        </Stack>
      )}

      <TeamScopeFormDialog
        isOpen={isDialogOpen}
        teamId={teamId}
        teamCode={teamCode}
        initialScope={editingScope}
        referenceService={referenceService}
        onDismiss={() => {
          setIsDialogOpen(false);
          setEditingScope(undefined);
        }}
        onSave={handleSaveScope}
      />

      <AuditHistoryPanel
        state={auditState}
        onDismiss={() => {
          auditVM.close();
          setAuditState({ ...auditVM });
        }}
      />

      {deletingScope && (
        <ConfirmDialog
          open={Boolean(deletingScope)}
          title="Xác nhận xóa quy tắc phạm vi"
          subText={`Bạn có chắc chắn muốn xóa quy tắc phạm vi "${
            SCOPE_TYPE_LABELS[deletingScope.scopeType] || deletingScope.scopeType
          }${deletingScope.scopeValueKey ? ' (' + deletingScope.scopeValueKey + ')' : ''}" thuộc nhóm ${teamCode}? Thao tác này không thể hoàn tác.`}
          confirmLabel={isDeleting ? 'Đang xóa...' : 'Xóa quy tắc'}
          cancelLabel="Hủy bỏ"
          confirmDisabled={isDeleting}
          cancelDisabled={isDeleting}
          onConfirm={handleConfirmDelete}
          onCancel={() => setDeletingScope(undefined)}
        />
      )}
    </Stack>
  );

};

export default TeamScopeListPanel;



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
} from '@fluentui/react';
import { ITeamScope } from '../../domain/models/TeamScope';
import { TeamScopeFormDialog } from './TeamScopeFormDialog';
import { AuditHistoryPanel, AuditHistoryViewModel } from '@core/ui/AuditHistoryPanel';
import { AuditService } from '../../../../core/audit/services/AuditService';
import { MockAuditRepository } from '../../../../core/audit/repositories/mock/MockAuditRepository';

export interface ITeamScopeListPanelProps {
  teamId: string;
  teamCode: string;
  scopes: ITeamScope[];
  onAddScope: (scope: Omit<ITeamScope, 'id'> & { id?: string }) => Promise<void> | void;
  onDeleteScope: (scopeId: string) => Promise<void> | void;
}

const PRIMARY_BUTTON_STYLES = {
  root: {
    borderRadius: '6px',
    height: '34px',
    fontSize: '13px',
    boxShadow: '0 2px 4px rgba(0, 120, 212, 0.2)',
    transition: 'all 0.15s ease-in-out',
    selectors: {
      ':hover': {
        boxShadow: '0 4px 8px rgba(0, 120, 212, 0.3)',
      },
    },
  },
};

export const TeamScopeListPanel: React.FC<ITeamScopeListPanelProps> = ({
  teamId,
  teamCode,
  scopes,
  onAddScope,
  onDeleteScope,
}) => {
  const [isDialogOpen, setIsDialogOpen] = React.useState<boolean>(false);
  const [editingScope, setEditingScope] = React.useState<ITeamScope | undefined>(undefined);
  const [conflictWarning, setConflictWarning] = React.useState<string | undefined>(undefined);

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

  const handleOpenAudit = async (item: ITeamScope) => {
    const promise = auditVM.open('TSS_TeamScopes', Number(item.id), item.scopeValueKey || item.scopeType);
    setAuditState({ ...auditVM });
    await promise;
    setAuditState({ ...auditVM });
  };

  const columns: IColumn[] = [
    {
      key: 'scopeType',
      name: 'Scope Type',
      fieldName: 'scopeType',
      minWidth: 100,
      maxWidth: 120,
      isResizable: true,
      onRender: (item: ITeamScope) => <span>{item.scopeType}</span>,
    },
    {
      key: 'scopeValueKey',
      name: 'Master Data Key',
      fieldName: 'scopeValueKey',
      minWidth: 140,
      maxWidth: 200,
      isResizable: true,
      onRender: (item: ITeamScope) => <span>{item.scopeValueKey || '-'}</span>,
    },
    {
      key: 'priority',
      name: 'Priority',
      fieldName: 'priority',
      minWidth: 80,
      maxWidth: 100,
      isResizable: true,
      onRender: (item: ITeamScope) => <span>{item.priority}</span>,
    },
    {
      key: 'isActive',
      name: 'Status',
      fieldName: 'isActive',
      minWidth: 100,
      maxWidth: 120,
      isResizable: true,
      onRender: (item: ITeamScope) => (
        <span
          style={{
            fontSize: '11px',
            padding: '2px 8px',
            borderRadius: '10px',
            fontWeight: 600,
            backgroundColor: item.isActive ? '#e6f4ea' : '#fce8e6',
            color: item.isActive ? '#137333' : '#c5221f',
          }}
        >
          {item.isActive ? 'Active' : 'Inactive'}
        </span>
      ),
    },
    {
      key: 'actions',
      name: 'Actions',
      minWidth: 100,
      maxWidth: 120,
      onRender: (item: ITeamScope) => (
        <Stack horizontal tokens={{ childrenGap: 4 }}>
          <IconButton
            aria-label={`Xem lịch sử thay đổi scope ${item.id}`}
            iconProps={{ iconName: 'History' }}
            title="Xem lịch sử thay đổi scope"
            onClick={() => handleOpenAudit(item)}
          />
          <IconButton
            aria-label={`Xóa scope ${item.id}`}
            iconProps={{ iconName: 'Delete' }}
            title="Xóa scope"
            onClick={() => handleDelete(item.id)}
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
      const msg = error instanceof Error ? error.message : String(error);
      setConflictWarning(msg);
    }
  };

  const handleDelete = async (scopeId: string) => {
    setConflictWarning(undefined);
    try {
      await onDeleteScope(scopeId);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      setConflictWarning(msg);
    }
  };

  return (
    <Stack tokens={{ childrenGap: 12 }}>
      <Stack horizontal horizontalAlign="space-between" verticalAlign="center">
        <h4 style={{ margin: 0, fontSize: '15px', fontWeight: 600 }}>Quy tắc Scope định tuyến</h4>
        <PrimaryButton
          aria-label="Thêm quy tắc Scope"
          text="Thêm quy tắc Scope"
          iconProps={{ iconName: 'Add' }}
          onClick={() => {
            setEditingScope(undefined);
            setIsDialogOpen(true);
          }}
          styles={PRIMARY_BUTTON_STYLES}
        />
      </Stack>

      {conflictWarning && (
        <MessageBar
          messageBarType={MessageBarType.warning}
          onDismiss={() => setConflictWarning(undefined)}
        >
          {conflictWarning}
        </MessageBar>
      )}

      {scopes.length === 0 ? (
        <div style={{ color: '#605e5c', padding: '16px 0', textAlign: 'center', fontSize: '13px' }}>
          Chưa có quy tắc scope nào cho nhóm này.
        </div>
      ) : (
        <DetailsList
          items={scopes}
          columns={columns}
          selectionMode={SelectionMode.none}
          onShouldVirtualize={() => false}
          compact
        />
      )}

      <TeamScopeFormDialog
        isOpen={isDialogOpen}
        teamId={teamId}
        teamCode={teamCode}
        initialScope={editingScope}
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
    </Stack>
  );
};

export default TeamScopeListPanel;


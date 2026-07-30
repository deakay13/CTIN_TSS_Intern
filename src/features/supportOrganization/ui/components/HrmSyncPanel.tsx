import * as React from 'react';
import {
  Panel,
  PanelType,
  SearchBox,
  Dropdown,
  IDropdownOption,
  PrimaryButton,
  DetailsList,
  SelectionMode,
  IColumn,
  MessageBar,
  MessageBarType,
  Spinner,
  SpinnerSize,
  Stack,
  Icon,
  IconButton,
} from '@fluentui/react';
import { TssEmployeeViewModel } from '../viewModels/TssEmployeeViewModel';
import { IHrmEmployeeSnapshot } from '../../domain/models';
import { TSS_ROLES, TssRole } from '../../constants';

export interface IHrmSyncPanelProps {
  viewModel: TssEmployeeViewModel;
  isOpen: boolean;
  onClose: () => void;
}

const TSS_ROLE_OPTIONS: IDropdownOption[] = [
  { key: TSS_ROLES.SUPPORT_AGENT, text: 'Cán bộ hỗ trợ' },
  { key: TSS_ROLES.COORDINATOR, text: 'Điều phối viên' },
  { key: TSS_ROLES.MANAGER, text: 'Quản lý' },
  { key: TSS_ROLES.SYSTEM_ADMIN, text: 'Quản trị hệ thống' },
  { key: TSS_ROLES.EMPLOYEE, text: 'Nhân viên' },
];

const SEARCH_BOX_STYLES = {
  root: {
    borderRadius: '6px',
    border: '1px solid #cbd5e1',
    height: '38px',
    backgroundColor: '#ffffff',
    boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
    transition: 'all 0.15s ease-in-out',
    selectors: {
      ':hover': {
        borderColor: '#94a3b8',
      },
      ':focus-within': {
        borderColor: '#0078d4',
        boxShadow: '0 0 0 2px rgba(0, 120, 212, 0.15)',
      },
      '::after': {
        borderRadius: '6px',
        borderWidth: '2px',
      },
    },
  },
  iconContainer: {
    color: '#0078d4',
  },
  input: {
    fontSize: '13px',
    color: '#0f172a',
  },
};

const DROPDOWN_STYLES = {
  root: {
    width: '100%',
  },
  title: {
    borderRadius: '6px',
    border: '1px solid #cbd5e1',
    height: '32px',
    lineHeight: '30px',
    backgroundColor: '#ffffff',
    fontSize: '12px',
    color: '#334155',
    boxShadow: '0 1px 2px rgba(0, 0, 0, 0.02)',
    transition: 'all 0.15s ease-in-out',
    selectors: {
      ':hover': {
        borderColor: '#0078d4',
        backgroundColor: '#f8fafc',
      },
      ':focus': {
        borderColor: '#0078d4',
      },
    },
  },
  caretDownWrapper: {
    height: '30px',
    lineHeight: '30px',
    color: '#64748b',
  },
  dropdownOptionText: {
    fontSize: '12px',
  },
};

export const HrmSyncPanel: React.FC<IHrmSyncPanelProps> = ({
  viewModel,
  isOpen,
  onClose,
}) => {
  const [, forceUpdate] = React.useReducer((x) => x + 1, 0);
  const [selectedRoles, setSelectedRoles] = React.useState<Record<string, TssRole>>({});
  const [allocatedIds, setAllocatedIds] = React.useState<Record<string, boolean>>({});
  const [isMaximized, setIsMaximized] = React.useState<boolean>(false);

  // Automatically load initial HRM employee list when panel opens
  React.useEffect(() => {
    if (isOpen) {
      void viewModel.searchHrm(viewModel.hrmSearchQuery || '').then(() => forceUpdate());
    }
  }, [isOpen, viewModel]);

  const handleSearch = async (_: unknown, newValue?: string) => {
    await viewModel.searchHrm(newValue || '');
    forceUpdate();
  };

  const handleRoleChange = (employeeId: string, roleKey: TssRole) => {
    setSelectedRoles((prev) => ({ ...prev, [employeeId]: roleKey }));
  };

  const handleAllocate = async (employeeId: string) => {
    const role = selectedRoles[employeeId] || TSS_ROLES.SUPPORT_AGENT;
    await viewModel.allocateHrmEmployee(employeeId, role);
    if (!viewModel.errorMessage) {
      setAllocatedIds((prev) => ({ ...prev, [employeeId]: true }));
    }
    forceUpdate();
  };

  const handleDismiss = () => {
    viewModel.closeSyncPanel();
    onClose();
  };

  const columns: IColumn[] = React.useMemo(
    () => [
      {
        key: 'employeeId',
        name: 'Mã NV',
        fieldName: 'employeeId',
        minWidth: 65,
        maxWidth: 85,
        isResizable: true,
        onRender: (item: IHrmEmployeeSnapshot) => (
          <span
            style={{
              fontFamily: 'monospace',
              fontSize: '11px',
              fontWeight: 600,
              color: '#0284c7',
              backgroundColor: '#f0f9ff',
              padding: '2px 6px',
              borderRadius: '4px',
              border: '1px solid #e0f2fe',
            }}
          >
            {item.employeeId}
          </span>
        ),
      },
      {
        key: 'displayName',
        name: 'Họ và tên',
        fieldName: 'displayName',
        minWidth: 120,
        maxWidth: 150,
        isResizable: true,
        onRender: (item: IHrmEmployeeSnapshot) => (
          <span style={{ fontWeight: 600, color: '#0f172a', fontSize: '13px' }}>
            {item.displayName}
          </span>
        ),
      },
      {
        key: 'jobTitle',
        name: 'Chức danh',
        fieldName: 'jobTitle',
        minWidth: 100,
        maxWidth: 130,
        isResizable: true,
        onRender: (item: IHrmEmployeeSnapshot) => (
          <span style={{ color: '#475569', fontSize: '12px' }}>
            {item.jobTitle}
          </span>
        ),
      },
      {
        key: 'departmentName',
        name: 'Phòng ban',
        fieldName: 'departmentName',
        minWidth: 110,
        maxWidth: 140,
        isResizable: true,
        onRender: (item: IHrmEmployeeSnapshot) => (
          <span style={{ color: '#334155', fontSize: '12px', fontWeight: 500 }}>
            {item.departmentName}
          </span>
        ),
      },
      {
        key: 'tssRoleSelect',
        name: 'Chọn Vai trò',
        minWidth: 150,
        maxWidth: 180,
        onRender: (item: IHrmEmployeeSnapshot) => {
          const currentRole = selectedRoles[item.employeeId] || TSS_ROLES.SUPPORT_AGENT;
          return (
            <Dropdown
              selectedKey={currentRole}
              options={TSS_ROLE_OPTIONS}
              onChange={(_, option) => {
                if (option) {
                  handleRoleChange(item.employeeId, option.key as TssRole);
                }
              }}
              styles={DROPDOWN_STYLES}
            />
          );
        },
      },
      {
        key: 'actions',
        name: 'Thao tác',
        minWidth: 105,
        maxWidth: 125,
        onRender: (item: IHrmEmployeeSnapshot) => {
          const isAllocated = allocatedIds[item.employeeId];
          return (
            <PrimaryButton
              text={isAllocated ? 'Đã phân bổ' : 'Phân bổ TSS'}
              iconProps={{ iconName: isAllocated ? 'CheckMark' : 'Add' }}
              onClick={() => handleAllocate(item.employeeId)}
              disabled={viewModel.isAllocating || isAllocated}
              styles={{
                root: {
                  height: '30px',
                  fontSize: '12px',
                  borderRadius: '6px',
                  padding: '0 10px',
                  backgroundColor: isAllocated ? '#107c41' : '#0078d4',
                  borderColor: isAllocated ? '#107c41' : '#0078d4',
                  transition: 'all 0.15s ease-in-out',
                },
                rootHovered: {
                  backgroundColor: isAllocated ? '#0b5a2f' : '#106ebe',
                  borderColor: isAllocated ? '#0b5a2f' : '#106ebe',
                },
              }}
            />
          );
        },
      },
    ],
    [selectedRoles, allocatedIds, viewModel.isAllocating]
  );

  return (
    <Panel
      isOpen={isOpen}
      onDismiss={handleDismiss}
      type={PanelType.custom}
      customWidth={isMaximized ? '96vw' : '760px'}
      className="hrm-sync-panel"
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
              <Icon iconName="PeopleAdd" style={{ fontSize: '18px' }} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 700, color: '#0f172a' }}>
                Tìm kiếm & Phân bổ Nhân sự từ HRM
              </h2>
              <span style={{ fontSize: '12px', color: '#64748b' }}>
                Tra cứu danh sách nhân sự thuộc TTTK và gán quyền phân bổ vào hệ thống TSS.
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
              onClick={handleDismiss}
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
        .hrm-sync-panel .ms-Panel-main {
          width: ${isMaximized ? '96vw !important' : '760px !important'};
          max-width: 100vw !important;
        }
        @media (max-width: 768px) {
          .hrm-sync-panel .ms-Panel-main {
            width: 100% !important;
          }
        }
        /* Custom Modern Sleek Scrollbar */
        .hrm-sync-panel *::-webkit-scrollbar {
          height: 6px !important;
          width: 6px !important;
        }
        .hrm-sync-panel *::-webkit-scrollbar-track {
          background: #f8fafc !important;
          border-radius: 4px !important;
        }
        .hrm-sync-panel *::-webkit-scrollbar-thumb {
          background: #cbd5e1 !important;
          border-radius: 4px !important;
        }
        .hrm-sync-panel *::-webkit-scrollbar-thumb:hover {
          background: #94a3b8 !important;
        }
      `}</style>

      <Stack tokens={{ childrenGap: 16 }} style={{ padding: '20px 24px' }}>
        {viewModel.errorMessage && (
          <MessageBar messageBarType={MessageBarType.error} isMultiline={false}>
            {viewModel.errorMessage}
          </MessageBar>
        )}

        <SearchBox
          placeholder="Nhập tên, mã nhân sự hoặc email để tìm kiếm từ HRM..."
          value={viewModel.hrmSearchQuery}
          onChange={handleSearch}
          styles={SEARCH_BOX_STYLES}
        />

        {viewModel.isSearchingHrm && (
          <Spinner label="Đang tìm kiếm nhân sự từ HRM..." style={{ margin: '12px 0' }} />
        )}

        {viewModel.isAllocating && (
          <Spinner size={SpinnerSize.small} label="Đang thực hiện phân bổ nhân sự..." />
        )}

        <div
          style={{
            border: '1px solid #e2e8f0',
            borderRadius: '8px',
            overflow: 'hidden',
            backgroundColor: '#ffffff',
            boxShadow: '0 1px 2px rgba(0, 0, 0, 0.02)',
          }}
        >
          {viewModel.hrmResults.length === 0 && !viewModel.isSearchingHrm ? (
            <div style={{ padding: '36px 16px', textAlign: 'center', color: '#64748b', fontSize: '13px' }}>
              <Icon iconName="SearchIssue" style={{ fontSize: '28px', marginBottom: '8px', color: '#94a3b8', display: 'block' }} />
              <div style={{ fontWeight: 600, color: '#334155' }}>Không tìm thấy nhân sự phù hợp</div>
              <div style={{ fontSize: '12px', color: '#64748b', marginTop: '4px' }}>
                Vui lòng nhập từ khóa tìm kiếm hoặc kiểm tra lại thông tin mã NV/email.
              </div>
            </div>
          ) : (
            <DetailsList
              items={viewModel.hrmResults}
              columns={columns}
              selectionMode={SelectionMode.none}
              isHeaderVisible={true}
            />
          )}
        </div>
      </Stack>
    </Panel>
  );
};

export default HrmSyncPanel;

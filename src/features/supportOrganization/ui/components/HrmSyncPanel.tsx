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
  { key: TSS_ROLES.SUPPORT_AGENT, text: 'Cán bộ hỗ trợ (SupportAgent)' },
  { key: TSS_ROLES.COORDINATOR, text: 'Điều phối viên (Coordinator)' },
  { key: TSS_ROLES.MANAGER, text: 'Quản lý (Manager)' },
  { key: TSS_ROLES.SYSTEM_ADMIN, text: 'Quản trị hệ thống (SystemAdmin)' },
  { key: TSS_ROLES.EMPLOYEE, text: 'Nhân viên (Employee)' },
];

export const HrmSyncPanel: React.FC<IHrmSyncPanelProps> = ({
  viewModel,
  isOpen,
  onClose,
}) => {
  const [, forceUpdate] = React.useReducer((x) => x + 1, 0);
  const [selectedRoles, setSelectedRoles] = React.useState<Record<string, TssRole>>({});
  const [allocatedIds, setAllocatedIds] = React.useState<Record<string, boolean>>({});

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
        minWidth: 80,
        maxWidth: 100,
        isResizable: true,
      },
      {
        key: 'displayName',
        name: 'Họ và tên',
        fieldName: 'displayName',
        minWidth: 140,
        maxWidth: 180,
        isResizable: true,
      },
      {
        key: 'jobTitle',
        name: 'Chức danh',
        fieldName: 'jobTitle',
        minWidth: 120,
        maxWidth: 160,
        isResizable: true,
      },
      {
        key: 'departmentName',
        name: 'Phòng ban',
        fieldName: 'departmentName',
        minWidth: 140,
        maxWidth: 200,
        isResizable: true,
      },
      {
        key: 'tssRoleSelect',
        name: 'Chọn Vai trò TSS',
        minWidth: 180,
        maxWidth: 220,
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
              styles={{ root: { width: '100%' } }}
            />
          );
        },
      },
      {
        key: 'actions',
        name: 'Thao tác',
        minWidth: 140,
        maxWidth: 160,
        onRender: (item: IHrmEmployeeSnapshot) => {
          const isAllocated = allocatedIds[item.employeeId];
          return (
            <PrimaryButton
              text={isAllocated ? 'Đã phân bổ' : 'Phân bổ vào TSS'}
              onClick={() => handleAllocate(item.employeeId)}
              disabled={viewModel.isAllocating || isAllocated}
              styles={{
                root: {
                  height: '28px',
                  fontSize: '12px',
                  backgroundColor: isAllocated ? '#107c41' : undefined,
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
      headerText="Tìm kiếm & Phân bổ Nhân sự từ HRM"
      type={PanelType.medium}
      closeButtonAriaLabel="Close"
    >
      <Stack tokens={{ childrenGap: 16 }} style={{ paddingTop: '12px' }}>
        {viewModel.errorMessage && (
          <MessageBar messageBarType={MessageBarType.error}>
            {viewModel.errorMessage}
          </MessageBar>
        )}

        <SearchBox
          placeholder="Nhập tên, mã NV hoặc email để tìm kiếm từ HRM..."
          value={viewModel.hrmSearchQuery}
          onChange={handleSearch}
        />

        {viewModel.isSearchingHrm && (
          <Spinner label="Đang tìm kiếm nhân sự từ HRM..." />
        )}

        {viewModel.isAllocating && (
          <Spinner size={SpinnerSize.small} label="Đang thực hiện phân bổ nhân sự..." />
        )}

        <DetailsList
          items={viewModel.hrmResults}
          columns={columns}
          selectionMode={SelectionMode.none}
          isHeaderVisible={true}
        />
      </Stack>
    </Panel>
  );
};

export default HrmSyncPanel;

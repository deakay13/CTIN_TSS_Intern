import * as React from 'react';
import {
  SearchBox,
  Dropdown,
  IDropdownOption,
  PrimaryButton,
  DefaultButton,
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
import { ITssEmployee } from '../../domain/models';
import { TSS_ROLES } from '../../constants';

export interface ITssEmployeeListPanelProps {
  viewModel: TssEmployeeViewModel;
  onOpenSyncPanel?: () => void;
}

const ROLE_OPTIONS: IDropdownOption[] = [
  { key: 'ALL', text: 'Tất cả vai trò' },
  { key: TSS_ROLES.SYSTEM_ADMIN, text: 'Quản trị hệ thống (SystemAdmin)' },
  { key: TSS_ROLES.COORDINATOR, text: 'Điều phối viên (Coordinator)' },
  { key: TSS_ROLES.SUPPORT_AGENT, text: 'Cán bộ hỗ trợ (SupportAgent)' },
  { key: TSS_ROLES.MANAGER, text: 'Quản lý (Manager)' },
  { key: TSS_ROLES.EMPLOYEE, text: 'Nhân viên (Employee)' },
];

const STATUS_OPTIONS: IDropdownOption[] = [
  { key: 'ALL', text: 'Tất cả trạng thái' },
  { key: 'Active', text: 'Hoạt động' },
  { key: 'Inactive', text: 'Ngừng hoạt động' },
];

export const TssEmployeeListPanel: React.FC<ITssEmployeeListPanelProps> = ({
  viewModel,
  onOpenSyncPanel,
}) => {
  const [, forceUpdate] = React.useReducer((x) => x + 1, 0);

  React.useEffect(() => {
    void viewModel.loadEmployees().then(() => forceUpdate());
  }, [viewModel]);

  const handleSearchChange = (_: unknown, newValue?: string) => {
    viewModel.setSearchQuery(newValue || '');
    forceUpdate();
  };

  const handleRoleChange = (_: unknown, option?: IDropdownOption) => {
    if (option) {
      viewModel.setRoleFilter(String(option.key));
      forceUpdate();
    }
  };

  const handleStatusChange = (_: unknown, option?: IDropdownOption) => {
    if (option) {
      viewModel.setStatusFilter(String(option.key));
      forceUpdate();
    }
  };

  const handleOpenSync = () => {
    viewModel.openSyncPanel();
    if (onOpenSyncPanel) {
      onOpenSyncPanel();
    }
    forceUpdate();
  };

  const handleToggleStatus = React.useCallback(async (employeeId: string) => {
    await viewModel.toggleEmployeeStatus(employeeId);
    forceUpdate();
  }, [viewModel]);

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
        maxWidth: 200,
        isResizable: true,
      },
      {
        key: 'email',
        name: 'Email',
        fieldName: 'email',
        minWidth: 160,
        maxWidth: 220,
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
        key: 'tssRole',
        name: 'Vai trò TSS',
        fieldName: 'tssRole',
        minWidth: 120,
        maxWidth: 150,
        isResizable: true,
      },
      {
        key: 'status',
        name: 'Trạng thái',
        minWidth: 100,
        maxWidth: 120,
        onRender: (item: ITssEmployee) => (
          <span
            style={{
              padding: '2px 8px',
              borderRadius: '12px',
              fontSize: '12px',
              fontWeight: 600,
              backgroundColor: item.status === 'Active' ? '#e6f4ea' : '#fce8e6',
              color: item.status === 'Active' ? '#137333' : '#c5221f',
            }}
          >
            {item.status === 'Active' ? 'Hoạt động' : 'Ngừng HD'}
          </span>
        ),
      },
      {
        key: 'actions',
        name: 'Thao tác',
        minWidth: 120,
        maxWidth: 150,
        onRender: (item: ITssEmployee) => (
          <DefaultButton
            size={0}
            text={item.status === 'Active' ? 'Vô hiệu hóa' : 'Kích hoạt'}
            onClick={() => handleToggleStatus(item.id || item.employeeId)}
            styles={{
              root: {
                height: '28px',
                fontSize: '12px',
                color: item.status === 'Active' ? '#a80000' : '#107c41',
                borderColor: item.status === 'Active' ? '#fde7e9' : '#dff6dd',
              },
            }}
          />
        ),
      },
    ],
    [handleToggleStatus]
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', padding: '16px 0' }}>
      <Stack horizontal horizontalAlign="space-between" verticalAlign="center" wrap tokens={{ childrenGap: 12 }}>
        <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 600, color: '#323130' }}>
          Quản lý Nhân sự TSS
        </h2>
        <PrimaryButton
          text="Phân bổ Nhân sự mới"
          iconProps={{ iconName: 'Add' }}
          onClick={handleOpenSync}
        />
      </Stack>

      {viewModel.errorMessage && (
        <MessageBar messageBarType={MessageBarType.error} isMultiline={false}>
          {viewModel.errorMessage}
        </MessageBar>
      )}

      <Stack horizontal tokens={{ childrenGap: 12 }} wrap verticalAlign="end">
        <div style={{ flex: '1 1 240px' }}>
          <SearchBox
            placeholder="Tìm theo Mã NV, Tên, Email..."
            value={viewModel.searchQuery}
            onChange={handleSearchChange}
          />
        </div>
        <div style={{ width: '200px' }}>
          <Dropdown
            label="Filter Vai trò"
            selectedKey={viewModel.roleFilter}
            options={ROLE_OPTIONS}
            onChange={handleRoleChange}
          />
        </div>
        <div style={{ width: '180px' }}>
          <Dropdown
            label="Filter Trạng thái"
            selectedKey={viewModel.statusFilter}
            options={STATUS_OPTIONS}
            onChange={handleStatusChange}
          />
        </div>
      </Stack>

      {viewModel.isLoading ? (
        <Spinner size={SpinnerSize.large} label="Đang tải danh sách nhân sự..." />
      ) : (
        <DetailsList
          items={viewModel.filteredEmployees}
          columns={columns}
          selectionMode={SelectionMode.none}
          isHeaderVisible={true}
        />
      )}
    </div>
  );
};

export default TssEmployeeListPanel;

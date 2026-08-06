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
  Icon,
  Stack,
} from '@fluentui/react';
import { TssEmployeeViewModel } from '../viewModels/TssEmployeeViewModel';
import { ITssEmployee } from '../../domain/models';
import { TSS_ROLES } from '../../constants';
import { HrmSyncPanel } from './HrmSyncPanel';
import { useIsMobile } from '@core/hooks';
import { TssEmployeeCardList } from './TssEmployeeCardList';

export interface ITssEmployeeListPanelProps {
  viewModel: TssEmployeeViewModel;
  onOpenSyncPanel?: () => void;
}

const ROLE_OPTIONS: IDropdownOption[] = [
  { key: 'ALL', text: 'Tất cả vai trò' },
  { key: TSS_ROLES.SYSTEM_ADMIN, text: 'Quản trị hệ thống' },
  { key: TSS_ROLES.COORDINATOR, text: 'Điều phối viên' },
  { key: TSS_ROLES.SUPPORT_AGENT, text: 'Cán bộ hỗ trợ' },
  { key: TSS_ROLES.MANAGER, text: 'Quản lý' },
  { key: TSS_ROLES.EMPLOYEE, text: 'Nhân viên' },
];

const STATUS_OPTIONS: IDropdownOption[] = [
  { key: 'ALL', text: 'Tất cả trạng thái' },
  { key: 'Active', text: 'Hoạt động' },
  { key: 'Inactive', text: 'Ngừng hoạt động' },
];

const SPIN_ANIMATION_STYLE = `
@keyframes tssSpin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}
.tss-spin-icon {
  animation: tssSpin 1s linear infinite !important;
}
.custom-scrollbar::-webkit-scrollbar,
.custom-scrollbar *::-webkit-scrollbar {
  width: 5px !important;
  height: 5px !important;
}
.custom-scrollbar::-webkit-scrollbar-track,
.custom-scrollbar *::-webkit-scrollbar-track {
  background: transparent !important;
  border-radius: 4px !important;
}
.custom-scrollbar::-webkit-scrollbar-thumb,
.custom-scrollbar *::-webkit-scrollbar-thumb {
  background: #cbd5e1 !important;
  border-radius: 4px !important;
  transition: background 0.2s ease !important;
}
.custom-scrollbar::-webkit-scrollbar-thumb:hover,
.custom-scrollbar *::-webkit-scrollbar-thumb:hover {
  background: #0078d4 !important;
}
.custom-scrollbar,
.custom-scrollbar * {
  scrollbar-width: thin !important;
  scrollbar-color: #cbd5e1 transparent !important;
}
`;

export const TssEmployeeListPanel: React.FC<ITssEmployeeListPanelProps> = ({
  viewModel,
  onOpenSyncPanel,
}) => {
  const isMobile = useIsMobile();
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

  const handleToggleStatus = React.useCallback(
    async (employeeId: string) => {
      console.log(
        '[TssEmployeeListPanel] handleToggleStatus:CLICK',
        JSON.stringify({
          timestamp: new Date().toISOString(),
          employeeId,
          currentTogglingId: viewModel.togglingEmployeeId,
        })
      );

      // 1. Khởi chạy toggle status promise
      const togglePromise = viewModel.toggleEmployeeStatus(employeeId);
      // 2. Ép React re-render NGAY LẬP TỨC để nút bấm chuyển sang icon xoay & disabled
      forceUpdate();

      try {
        await togglePromise;
      } finally {
        console.log(
          '[TssEmployeeListPanel] handleToggleStatus:COMPLETED',
          JSON.stringify({
            timestamp: new Date().toISOString(),
            employeeId,
            errorMessage: viewModel.errorMessage,
          })
        );
        // 3. Ép React re-render lại khi hoàn tất để khôi phục trạng thái nút bấm
        forceUpdate();
      }
    },
    [viewModel]
  );

  const renderRoleBadge = (role: string) => {
    let text = role;
    let bg = '#f1f5f9';
    let color = '#334155';
    let border = '#cbd5e1';

    switch (role) {
      case TSS_ROLES.SUPPORT_AGENT:
      case 'SupportAgent':
        text = 'Cán bộ hỗ trợ';
        bg = '#eff6ff';
        color = '#1d4ed8';
        border = '#bfdbfe';
        break;
      case TSS_ROLES.COORDINATOR:
      case 'Coordinator':
        text = 'Điều phối viên';
        bg = '#faf5ff';
        color = '#7e22ce';
        border = '#e9d5ff';
        break;
      case TSS_ROLES.MANAGER:
      case 'Manager':
        text = 'Quản lý';
        bg = '#fffbeb';
        color = '#b45309';
        border = '#fde68a';
        break;
      case TSS_ROLES.SYSTEM_ADMIN:
      case 'SystemAdmin':
        text = 'Quản trị hệ thống';
        bg = '#f1f5f9';
        color = '#0f172a';
        border = '#cbd5e1';
        break;
      case TSS_ROLES.EMPLOYEE:
      case 'Employee':
        text = 'Nhân viên';
        bg = '#f8fafc';
        color = '#475569';
        border = '#e2e8f0';
        break;
    }

    return (
      <span
        style={{
          display: 'inline-block',
          padding: '3px 10px',
          borderRadius: '6px',
          fontSize: '12px',
          fontWeight: 600,
          backgroundColor: bg,
          color: color,
          border: `1px solid ${border}`,
        }}
      >
        {text}
      </span>
    );
  };

  const columns: IColumn[] = React.useMemo(
    () => [
      {
        key: 'employeeId',
        name: 'Mã NV',
        fieldName: 'employeeId',
        minWidth: 85,
        maxWidth: 105,
        isResizable: true,
        onRender: (item: ITssEmployee) => (
          <span
            style={{
              fontFamily: 'Segoe UI, monospace',
              fontWeight: 600,
              fontSize: '12px',
              color: '#334155',
              backgroundColor: '#f1f5f9',
              padding: '2px 7px',
              borderRadius: '4px',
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
        minWidth: 150,
        maxWidth: 200,
        isResizable: true,
        onRender: (item: ITssEmployee) => (
          <span style={{ fontWeight: 600, color: '#0f172a', fontSize: '13px' }}>
            {item.displayName}
          </span>
        ),
      },
      {
        key: 'email',
        name: 'Email',
        fieldName: 'email',
        minWidth: 160,
        maxWidth: 210,
        isResizable: true,
        onRender: (item: ITssEmployee) => (
          <span style={{ color: '#64748b', fontSize: '13px' }}>
            {item.email}
          </span>
        ),
      },
      {
        key: 'jobTitle',
        name: 'Chức danh',
        fieldName: 'jobTitle',
        minWidth: 140,
        maxWidth: 180,
        isResizable: true,
        onRender: (item: ITssEmployee) => (
          <span style={{ color: '#334155', fontSize: '13px' }}>
            {item.jobTitle || '---'}
          </span>
        ),
      },
      {
        key: 'departmentName',
        name: 'Phòng ban',
        fieldName: 'departmentName',
        minWidth: 140,
        maxWidth: 190,
        isResizable: true,
        onRender: (item: ITssEmployee) => (
          <span style={{ color: '#475569', fontSize: '13px', fontWeight: 500 }}>
            {item.departmentName || '---'}
          </span>
        ),
      },
      {
        key: 'tssRole',
        name: 'Vai trò TSS',
        minWidth: 140,
        maxWidth: 170,
        isResizable: true,
        onRender: (item: ITssEmployee) => {
          const role = item.tssRole || TSS_ROLES.SUPPORT_AGENT;

          console.log(
            '[TSS_ROLE_DEBUG] TssEmployeeListPanel rendering row:',
            JSON.stringify({
              id: item.id,
              employeeId: item.employeeId,
              displayName: item.displayName,
              itemTssRole: item.tssRole,
              computedRole: role,
            })
          );
          let label = 'Cán bộ hỗ trợ';
          let iconName = 'Contact';
          let bg = '#f1f5f9';
          let color = '#475569';
          let border = '#cbd5e1';

          if (role === TSS_ROLES.COORDINATOR) {
            label = 'Điều phối viên';
            iconName = 'Org';
            bg = '#eff6ff';
            color = '#1d4ed8';
            border = '#bfdbfe';
          } else if (role === TSS_ROLES.MANAGER) {
            label = 'Quản lý';
            iconName = 'Permissions';
            bg = '#faf5ff';
            color = '#6b21a8';
            border = '#e9d5ff';
          } else if (role === TSS_ROLES.SYSTEM_ADMIN) {
            label = 'Quản trị hệ thống';
            iconName = 'Shield';
            bg = '#fff7ed';
            color = '#c2410c';
            border = '#fed7aa';
          }

          return (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '3px 10px',
                borderRadius: '12px',
                fontSize: '12px',
                fontWeight: 600,
                backgroundColor: bg,
                color: color,
                border: `1px solid ${border}`,
              }}
            >
              <Icon iconName={iconName} style={{ fontSize: '12px', color: color }} />
              {label}
            </span>
          );
        },
      },
      {
        key: 'status',
        name: 'Trạng thái',
        minWidth: 110,
        maxWidth: 130,
        onRender: (item: ITssEmployee) => {
          const isActive = item.status === 'Active';
          return (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '3px 10px',
                borderRadius: '12px',
                fontSize: '12px',
                fontWeight: 600,
                backgroundColor: isActive ? '#f0fdf4' : '#fff1f2',
                color: isActive ? '#15803d' : '#be123c',
                border: `1px solid ${isActive ? '#bbf7d0' : '#fecdd3'}`,
              }}
            >
              <span
                style={{
                  width: '6px',
                  height: '6px',
                  borderRadius: '50%',
                  backgroundColor: isActive ? '#22c55e' : '#f43f5e',
                }}
              />
              {isActive ? 'Hoạt động' : 'Ngừng HD'}
            </span>
          );
        },
      },
      {
        key: 'actions',
        name: 'Thao tác',
        minWidth: 130,
        maxWidth: 150,
        onRender: (item: ITssEmployee) => {
          const isActive = item.status === 'Active';
          const targetId = item.id || item.employeeId;
          const isToggling = viewModel.togglingEmployeeId === targetId;

          return (
            <DefaultButton
              text={isActive ? 'Ngừng phân bổ' : 'Kích hoạt'}
              disabled={isToggling}
              iconProps={{
                iconName: isToggling ? 'Refresh' : (isActive ? 'BlockContact' : 'CheckMark'),
                className: isToggling ? 'tss-spin-icon' : undefined,
              }}
              onClick={() => handleToggleStatus(targetId)}
              styles={{
                root: {
                  height: '30px',
                  fontSize: '12px',
                  fontWeight: 600,
                  borderRadius: '6px',
                  color: '#ffffff',
                  backgroundColor: isActive ? '#e11d48' : '#0078d4',
                  borderColor: isActive ? '#e11d48' : '#0078d4',
                  boxShadow: isActive ? '0 2px 4px rgba(225, 29, 72, 0.2)' : '0 2px 4px rgba(0, 120, 212, 0.2)',
                  transition: 'all 0.15s ease-in-out',
                  opacity: isToggling ? 0.75 : 1,
                  cursor: isToggling ? 'wait' : 'pointer',
                },
                rootDisabled: {
                  backgroundColor: isActive ? '#e11d48 !important' : '#0078d4 !important',
                  borderColor: isActive ? '#e11d48 !important' : '#0078d4 !important',
                  color: '#ffffff !important',
                  opacity: 0.75,
                },
                rootHovered: {
                  backgroundColor: isActive ? '#be123c' : '#106ebe',
                  color: '#ffffff',
                  borderColor: isActive ? '#be123c' : '#106ebe',
                  boxShadow: isActive ? '0 4px 6px rgba(225, 29, 72, 0.3)' : '0 4px 6px rgba(0, 120, 212, 0.3)',
                },
                icon: {
                  color: '#ffffff !important',
                },
                iconDisabled: {
                  color: '#ffffff !important',
                },
              }}
            />
          );
        },
      },
    ],
    [handleToggleStatus, viewModel.togglingEmployeeId]
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <style>{SPIN_ANIMATION_STYLE}</style>
      {/* Top Header Card */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          paddingBottom: '12px',
          borderBottom: '1px solid #f1f5f9',
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 600, color: '#0f172a' }}>
            Quản lý Nhân sự TSS
          </h2>
          <span style={{ fontSize: '12px', color: '#64748b' }}>
            Danh sách nhân sự đã được phân bổ vào TSS. Cho phép tra cứu, phân bổ mới từ HRM hoặc kích hoạt / ngừng phân bổ hỗ trợ.
          </span>
        </div>
        <PrimaryButton
          text="Phân bổ Nhân sự mới"
          iconProps={{ iconName: 'Add' }}
          onClick={handleOpenSync}
          styles={{
            root: {
              borderRadius: '6px',
              height: '36px',
              backgroundColor: '#0078d4',
              borderColor: '#0078d4',
              boxShadow: '0 2px 4px rgba(0, 120, 212, 0.2)',
              fontWeight: 600,
              fontSize: '13px',
              selectors: {
                ':hover': {
                  backgroundColor: '#106ebe',
                  borderColor: '#106ebe',
                },
              },
            },
          }}
        />
      </div>

      {viewModel.errorMessage && (
        <MessageBar messageBarType={MessageBarType.error} isMultiline={false} onDismiss={() => { viewModel.errorMessage = undefined; forceUpdate(); }}>
          {viewModel.errorMessage}
        </MessageBar>
      )}

      {/* Toolbar / Filters Panel */}
      <Stack
        horizontal
        tokens={{ childrenGap: 16 }}
        wrap
        verticalAlign="center"
        style={{
          padding: '12px 16px',
          backgroundColor: '#f8fafc',
          borderRadius: '8px',
          border: '1px solid #e2e8f0',
        }}
      >
        <div style={{ flex: '1 1 280px' }}>
          <SearchBox
            placeholder="Tìm theo Mã NV, Họ tên, Email, Phòng ban..."
            value={viewModel.searchQuery}
            onChange={handleSearchChange}
            styles={{
              root: {
                borderRadius: '6px',
                borderColor: '#cbd5e1',
                height: '34px',
              },
            }}
          />
        </div>
        <div style={{ width: '200px' }}>
          <Dropdown
            ariaLabel="Vai trò TSS"
            selectedKey={viewModel.roleFilter}
            options={ROLE_OPTIONS}
            onChange={handleRoleChange}
            styles={{
              root: { height: '34px' },
              title: { height: '34px', lineHeight: '32px', borderRadius: '6px', borderColor: '#cbd5e1' },
            }}
          />
        </div>
        <div style={{ width: '180px' }}>
          <Dropdown
            ariaLabel="Trạng thái"
            selectedKey={viewModel.statusFilter}
            options={STATUS_OPTIONS}
            onChange={handleStatusChange}
            styles={{
              root: { height: '34px' },
              title: { height: '34px', lineHeight: '32px', borderRadius: '6px', borderColor: '#cbd5e1' },
            }}
          />
        </div>
      </Stack>

      {/* Data Table */}
      {viewModel.isLoading ? (
        <div style={{ padding: '40px 0', textAlign: 'center' }}>
          <Spinner size={SpinnerSize.large} label="Đang tải danh sách nhân sự TSS..." />
        </div>
      ) : viewModel.filteredEmployees.length === 0 ? (
        <div
          style={{
            textAlign: 'center',
            padding: '40px 20px',
            backgroundColor: '#f8fafc',
            borderRadius: '8px',
            border: '1px dashed #cbd5e1',
            color: '#64748b',
          }}
        >
          <Icon iconName="ContactList" style={{ fontSize: '32px', color: '#94a3b8', marginBottom: '8px' }} />
          <div style={{ fontSize: '14px', fontWeight: 600, color: '#334155' }}>Không tìm thấy nhân sự TSS nào</div>
          <div style={{ fontSize: '12px', marginTop: '4px' }}>Thử thay đổi từ khóa tìm kiếm hoặc mở "Phân bổ Nhân sự mới" từ HRM.</div>
        </div>
      ) : isMobile ? (
        <TssEmployeeCardList employees={viewModel.filteredEmployees} />
      ) : (
        <div className="custom-scrollbar" style={{ borderRadius: '8px', overflow: 'hidden', border: '1px solid #e2e8f0' }}>
          <DetailsList
            items={viewModel.filteredEmployees}
            columns={columns}
            selectionMode={SelectionMode.none}
            isHeaderVisible={true}
          />
        </div>
      )}

      {/* HRM Sync Panel Modal */}
      {viewModel.isSyncPanelOpen && (
        <HrmSyncPanel
          isOpen={viewModel.isSyncPanelOpen}
          onClose={() => {
            viewModel.closeSyncPanel();
            void viewModel.loadEmployees().then(() => forceUpdate());
          }}
          viewModel={viewModel}
        />
      )}
    </div>
  );
};

export default TssEmployeeListPanel;


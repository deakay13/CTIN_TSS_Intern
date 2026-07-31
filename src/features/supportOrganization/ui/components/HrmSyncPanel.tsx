import * as React from 'react';
import {
  Panel,
  PanelType,
  SearchBox,
  Dropdown,
  IDropdownOption,
  PrimaryButton,
  DefaultButton,
  DetailsList,
  DetailsRow,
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

const SPIN_ANIMATION_STYLE = `
@keyframes tssSpin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}
.tss-spin-icon {
  animation: tssSpin 1s linear infinite !important;
}
`;

export const HrmSyncPanel: React.FC<IHrmSyncPanelProps> = ({
  viewModel,
  isOpen,
  onClose,
}) => {
  const [, forceUpdate] = React.useReducer((x) => x + 1, 0);
  const [selectedRoles, setSelectedRoles] = React.useState<Record<string, TssRole>>({});
  const [allocatedIds, setAllocatedIds] = React.useState<Record<string, boolean>>({});
  const [isMaximized, setIsMaximized] = React.useState<boolean>(false);
  const [selectedHrmIds, setSelectedHrmIds] = React.useState<Set<string>>(new Set());
  const [bulkRole, setBulkRole] = React.useState<TssRole>(TSS_ROLES.SUPPORT_AGENT);
  const [successMessage, setSuccessMessage] = React.useState<string | undefined>(undefined);
  const [recentlyUpdatedIds, setRecentlyUpdatedIds] = React.useState<
    Record<string, { roleName: string; timestamp: number }>
  >({});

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
    setSuccessMessage(undefined);
    console.log(
      '[HrmSyncPanel] handleAllocate:CLICK',
      JSON.stringify({
        timestamp: new Date().toISOString(),
        employeeId,
        role,
      })
    );

    const allocatePromise = viewModel.allocateHrmEmployee(employeeId, role);
    forceUpdate();

    try {
      await allocatePromise;
      if (!viewModel.errorMessage) {
        setAllocatedIds((prev) => ({ ...prev, [employeeId]: true }));

        const empObj = viewModel.hrmResults.find((h) => h.employeeId === employeeId);
        const empName = empObj?.displayName || employeeId;
        const roleTitle =
          role === TSS_ROLES.SUPPORT_AGENT
            ? 'Cán bộ hỗ trợ'
            : role === TSS_ROLES.COORDINATOR
            ? 'Điều phối viên'
            : role === TSS_ROLES.MANAGER
            ? 'Quản lý'
            : role === TSS_ROLES.SYSTEM_ADMIN
            ? 'Quản trị hệ thống'
            : 'Nhân viên';

        setRecentlyUpdatedIds((prev) => ({
          ...prev,
          [employeeId]: { roleName: roleTitle, timestamp: Date.now() },
        }));

        setSuccessMessage(
          `✓ Đã cập nhật thành công vai trò "${roleTitle}" cho nhân sự ${empName}.`
        );
      }
    } finally {
      console.log(
        '[HrmSyncPanel] handleAllocate:COMPLETED',
        JSON.stringify({
          timestamp: new Date().toISOString(),
          employeeId,
          errorMessage: viewModel.errorMessage,
        })
      );
      forceUpdate();
    }
  };

  const handleBulkAllocate = async () => {
    const selectedList = Array.from(selectedHrmIds);
    if (selectedList.length === 0) return;
    setSuccessMessage(undefined);

    console.log(
      '[HrmSyncPanel] handleBulkAllocate:CLICK',
      JSON.stringify({
        timestamp: new Date().toISOString(),
        count: selectedList.length,
        bulkRole,
      })
    );

    const bulkPromise = viewModel.bulkAllocateHrmEmployees(
      selectedList,
      bulkRole,
      () => {
        forceUpdate();
      }
    );
    forceUpdate();

    try {
      const { successCount, failCount } = await bulkPromise;
      console.log(
        '[HrmSyncPanel] handleBulkAllocate:RESULT',
        JSON.stringify({
          timestamp: new Date().toISOString(),
          successCount,
          failCount,
          viewModelErrorMessage: viewModel.errorMessage,
        })
      );

      if (successCount > 0) {
        const roleTitle =
          bulkRole === TSS_ROLES.SUPPORT_AGENT
            ? 'Cán bộ hỗ trợ'
            : bulkRole === TSS_ROLES.COORDINATOR
            ? 'Điều phối viên'
            : bulkRole === TSS_ROLES.MANAGER
            ? 'Quản lý'
            : bulkRole === TSS_ROLES.SYSTEM_ADMIN
            ? 'Quản trị hệ thống'
            : 'Nhân viên';

        const updatedMap: Record<string, { roleName: string; timestamp: number }> = {};
        const allocMap: Record<string, boolean> = {};

        selectedList.forEach((id) => {
          allocMap[id] = true;
          updatedMap[id] = { roleName: roleTitle, timestamp: Date.now() };
        });

        setAllocatedIds((prev) => ({ ...prev, ...allocMap }));
        setRecentlyUpdatedIds((prev) => ({ ...prev, ...updatedMap }));
        setSelectedHrmIds(new Set());
        setSuccessMessage(
          `✓ Đã cập nhật thành công vai trò "${roleTitle}" cho ${successCount} nhân sự được chọn.`
        );
      }
    } finally {
      console.log(
        '[HrmSyncPanel] handleBulkAllocate:COMPLETED',
        JSON.stringify({
          timestamp: new Date().toISOString(),
          count: selectedList.length,
          errorMessageOnCompletion: viewModel.errorMessage,
        })
      );
      forceUpdate();
    }
  };

  const handleSelectAllUnallocated = () => {
    const unallocated = viewModel.hrmResults
      .filter(
        (h) =>
          !viewModel.employees.some(
            (e) => e.employeeId.toLowerCase() === h.employeeId.toLowerCase() && e.status === 'Active'
          ) && !allocatedIds[h.employeeId]
      )
      .map((h) => h.employeeId);

    if (selectedHrmIds.size === unallocated.length && unallocated.length > 0) {
      setSelectedHrmIds(new Set());
    } else {
      setSelectedHrmIds(new Set(unallocated));
    }
  };

  const handleDismiss = () => {
    viewModel.closeSyncPanel();
    onClose();
  };

  const columns: IColumn[] = React.useMemo(
    () => [
      {
        key: 'select',
        name: '',
        minWidth: 32,
        maxWidth: 36,
        onRenderHeader: () => {
          const unallocated = viewModel.hrmResults.filter(
            (h) =>
              !viewModel.employees.some(
                (e) => e.employeeId.toLowerCase() === h.employeeId.toLowerCase() && e.status === 'Active'
              ) && !allocatedIds[h.employeeId]
          );
          const allSelected = unallocated.length > 0 && selectedHrmIds.size === unallocated.length;
          return (
            <input
              type="checkbox"
              checked={allSelected}
              onChange={handleSelectAllUnallocated}
              disabled={unallocated.length === 0 || viewModel.isAllocating}
              title="Chọn tất cả nhân sự chưa phân bổ"
              style={{ cursor: 'pointer', width: '16px', height: '16px', margin: 0 }}
            />
          );
        },
        onRender: (item: IHrmEmployeeSnapshot) => {
          const isAllocated =
            !!allocatedIds[item.employeeId] ||
            viewModel.employees.some(
              (emp) =>
                (emp.employeeId.toLowerCase() === item.employeeId.toLowerCase() ||
                  (emp.upn && item.upn && emp.upn.toLowerCase() === item.upn.toLowerCase())) &&
                emp.status === 'Active'
            );

          if (isAllocated) return null;

          const isChecked = selectedHrmIds.has(item.employeeId);
          return (
            <input
              type="checkbox"
              checked={isChecked}
              disabled={viewModel.isAllocating}
              onChange={() => {
                setSelectedHrmIds((prev) => {
                  const next = new Set(prev);
                  if (next.has(item.employeeId)) next.delete(item.employeeId);
                  else next.add(item.employeeId);
                  return next;
                });
              }}
              style={{ cursor: 'pointer', width: '16px', height: '16px', margin: 0 }}
            />
          );
        },
      },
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
          const tssEmployee = viewModel.employees.find(
            (emp) =>
              (emp.employeeId.toLowerCase() === item.employeeId.toLowerCase() ||
                (emp.upn && item.upn && emp.upn.toLowerCase() === item.upn.toLowerCase()) ||
                (emp.email && item.email && emp.email.toLowerCase() === item.email.toLowerCase())) &&
              emp.status === 'Active'
          );
          const currentTssRole = tssEmployee ? tssEmployee.tssRole : undefined;
          const currentRole = selectedRoles[item.employeeId] || currentTssRole || TSS_ROLES.SUPPORT_AGENT;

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
          const isAllocatingThis = viewModel.allocatingEmployeeId === item.employeeId;
          const tssEmployee = viewModel.employees.find(
            (emp) =>
              (emp.employeeId.toLowerCase() === item.employeeId.toLowerCase() ||
                (emp.upn && item.upn && emp.upn.toLowerCase() === item.upn.toLowerCase()) ||
                (emp.email && item.email && emp.email.toLowerCase() === item.email.toLowerCase())) &&
              emp.status === 'Active'
          );
          const isAllocated = !!tssEmployee || !!allocatedIds[item.employeeId];
          const currentTssRole = tssEmployee ? tssEmployee.tssRole : undefined;
          const userSelectedRole = selectedRoles[item.employeeId];
          const isRoleChanged = isAllocated && !!userSelectedRole && !!currentTssRole && userSelectedRole !== currentTssRole;

          const isRecentlyUpdated = !!recentlyUpdatedIds[item.employeeId] && !isRoleChanged;

          let btnText = isAllocated ? (isRecentlyUpdated ? 'Đã cập nhật' : 'Đã phân bổ') : 'Phân bổ TSS';
          let iconName = isAllocated ? 'CheckMark' : 'Add';
          let bgColor = isAllocated ? '#107c41' : '#0078d4';
          let hoverBgColor = isAllocated ? '#0b5a2f' : '#106ebe';
          let isBtnDisabled = viewModel.isAllocating || isAllocatingThis || (isAllocated && !isRoleChanged);

          if (isRoleChanged) {
            btnText = 'Cập nhật Vai trò';
            iconName = 'Edit';
            bgColor = '#d97706';
            hoverBgColor = '#b45309';
          }

          if (isAllocatingThis) {
            iconName = 'Refresh';
          }

          return (
            <PrimaryButton
              text={btnText}
              iconProps={{
                iconName,
                className: isAllocatingThis ? 'tss-spin-icon' : undefined,
              }}
              onClick={() => handleAllocate(item.employeeId)}
              disabled={isBtnDisabled}
              styles={{
                root: {
                  height: '30px',
                  fontSize: '12px',
                  borderRadius: '6px',
                  padding: '0 10px',
                  backgroundColor: bgColor,
                  borderColor: bgColor,
                  opacity: isAllocatingThis ? 0.75 : 1,
                  cursor: isAllocatingThis ? 'wait' : 'pointer',
                  transition: 'all 0.15s ease-in-out',
                },
                rootHovered: {
                  backgroundColor: hoverBgColor,
                  borderColor: hoverBgColor,
                },
                rootDisabled: {
                  backgroundColor: `${bgColor} !important`,
                  borderColor: `${bgColor} !important`,
                  color: '#ffffff !important',
                  opacity: 0.75,
                },
                icon: { color: '#ffffff !important' },
                iconDisabled: { color: '#ffffff !important' },
              }}
            />
          );
        },
      },
    ],
    [
      selectedRoles,
      allocatedIds,
      recentlyUpdatedIds,
      viewModel.isAllocating,
      viewModel.allocatingEmployeeId,
      viewModel.employees,
      selectedHrmIds,
      viewModel.hrmResults,
    ]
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
        <>
          <style>{SPIN_ANIMATION_STYLE}</style>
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
        </>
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
          <MessageBar
            messageBarType={MessageBarType.error}
            isMultiline={true}
            onDismiss={() => {
              viewModel.errorMessage = undefined;
              forceUpdate();
            }}
          >
            {viewModel.errorMessage}
          </MessageBar>
        )}

        {successMessage && (
          <MessageBar
            messageBarType={MessageBarType.success}
            isMultiline={false}
            onDismiss={() => setSuccessMessage(undefined)}
          >
            {successMessage}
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

        {selectedHrmIds.size > 0 && (
          <Stack
            horizontal
            horizontalAlign="space-between"
            verticalAlign="center"
            style={{
              padding: '10px 16px',
              backgroundColor: '#eff6fc',
              border: '1px solid #bae6fd',
              borderRadius: '8px',
              animation: 'fadeInUpStagger 0.2s ease-out',
            }}
          >
            <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 12 }}>
              <span style={{ fontSize: '13px', fontWeight: 600, color: '#0369a1' }}>
                <Icon iconName="CheckMark" style={{ marginRight: '6px' }} />
                Đã chọn {selectedHrmIds.size} nhân sự chưa phân bổ
              </span>
              <div style={{ width: '160px' }}>
                <Dropdown
                  selectedKey={bulkRole}
                  options={TSS_ROLE_OPTIONS}
                  onChange={(_, opt) => opt && setBulkRole(opt.key as TssRole)}
                  styles={DROPDOWN_STYLES}
                />
              </div>
            </Stack>

            <Stack horizontal tokens={{ childrenGap: 8 }}>
              <PrimaryButton
                text={
                  viewModel.bulkAllocationProgress
                    ? `Đang phân bổ (${viewModel.bulkAllocationProgress.current}/${viewModel.bulkAllocationProgress.total})...`
                    : `Phân bổ hàng loạt (${selectedHrmIds.size})`
                }
                iconProps={{
                  iconName: viewModel.bulkAllocationProgress ? 'Refresh' : 'PeopleAdd',
                  className: viewModel.bulkAllocationProgress ? 'tss-spin-icon' : undefined,
                }}
                onClick={handleBulkAllocate}
                disabled={viewModel.isAllocating}
                styles={{
                  root: {
                    height: '32px',
                    fontSize: '12px',
                    borderRadius: '6px',
                    backgroundColor: '#0078d4',
                    borderColor: '#0078d4',
                  },
                }}
              />
              <DefaultButton
                text="Bỏ chọn tất cả"
                onClick={() => setSelectedHrmIds(new Set())}
                disabled={viewModel.isAllocating}
                styles={{
                  root: {
                    height: '32px',
                    fontSize: '12px',
                    borderRadius: '6px',
                  },
                }}
              />
            </Stack>
          </Stack>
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
              onRenderRow={(props) => {
                if (!props) return null;
                const emp = props.item as IHrmEmployeeSnapshot;
                const isRecentlyUpdated = !!recentlyUpdatedIds[emp.employeeId];
                const customStyles = isRecentlyUpdated
                  ? { root: { backgroundColor: '#f0fdf4 !important', transition: 'background-color 0.5s ease-in-out' } }
                  : undefined;
                return <DetailsRow {...props} styles={customStyles} />;
              }}
            />
          )}
        </div>
      </Stack>
    </Panel>
  );
};

export default HrmSyncPanel;

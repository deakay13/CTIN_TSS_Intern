import * as React from 'react';
import {
  SearchBox,
  Dropdown,
  IDropdownOption,
  ISearchBoxStyles,
  PrimaryButton,
  DefaultButton,
  Spinner,
  SpinnerSize,
  Icon,
  Stack,
  MessageBar,
  MessageBarType,
} from '@fluentui/react';
import { TssEmployeeViewModel } from '../viewModels/TssEmployeeViewModel';
import { ITssEmployee } from '../../domain/models';
import { useIsMobile } from '@core/hooks';
import { useToast } from '@core/ui/Toast';
import { DataTable, Column } from '@core/ui';
import { ConfirmDialog } from '@core/ui/fields';
import { TssEmployeeCardList } from './TssEmployeeCardList';

export interface ITssEmployeeListPanelProps {
  viewModel: TssEmployeeViewModel;
}

const STATUS_OPTIONS: IDropdownOption[] = [
  { key: 'ALL', text: 'Tất cả trạng thái' },
  { key: 'Active', text: 'Hoạt động' },
  { key: 'Inactive', text: 'Ngừng hoạt động' },
];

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
}) => {
  const isMobile = useIsMobile();
  const toast = useToast();
  const [, forceUpdate] = React.useReducer((x) => x + 1, 0);
  const [isSyncConfirmationOpen, setIsSyncConfirmationOpen] = React.useState(false);

  React.useEffect(() => {
    void viewModel.loadEmployees().then(() => forceUpdate());
  }, [viewModel]);

  React.useEffect(() => {
    if (
      viewModel.synchronizationResult &&
      viewModel.synchronizationResult.failures.length === 0 &&
      viewModel.synchronizationResult.warnings.length === 0
    ) {
      // Thành công 100%, dùng Toast thay vì hiện MessageBar
      const { createdCount, updatedCount, deactivatedCount, skippedCount } = viewModel.synchronizationResult;
      let msg = 'Đồng bộ nhân sự thành công!';
      if (createdCount || updatedCount || deactivatedCount || skippedCount) {
        msg = `Đồng bộ thành công! (Tạo mới: ${createdCount}, Cập nhật: ${updatedCount}, Ngừng HĐ: ${deactivatedCount})`;
      }
      toast.success(msg);
      
      // Xóa kết quả ngay để không render MessageBar
      viewModel.clearSynchronizationFeedback();
      forceUpdate();
    }
  }, [viewModel.synchronizationResult, viewModel, toast]);



  const handleSearchChange = (_: unknown, newValue?: string) => {
    viewModel.setSearchQuery(newValue || '');
    setCurrentPage(1);
    forceUpdate();
  };


  const handleStatusChange = (_: unknown, option?: IDropdownOption) => {
    if (option) {
      viewModel.setStatusFilter(String(option.key));
      setCurrentPage(1);
      forceUpdate();
    }
  };

  const handleOpenSyncConfirmation = (): void => {
    if (!viewModel.isSynchronizing) {
      setIsSyncConfirmationOpen(true);
    }
  };

  const handleConfirmSynchronization = async (): Promise<void> => {
    const syncPromise = viewModel.synchronizeTssEmployees();
    forceUpdate(); // Force React to re-render immediately to show the loading state
    await syncPromise;
    setIsSyncConfirmationOpen(false);
    forceUpdate();
  };

  const handleRetrySynchronization = (): void => {
    viewModel.clearSynchronizationFeedback();
    setIsSyncConfirmationOpen(true);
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
        if (viewModel.errorMessage) {
          toast.error(viewModel.errorMessage, { title: 'Lỗi' });
        }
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
    [toast, viewModel]
  );





  const columns: Column<ITssEmployee>[] = React.useMemo(
    () => [
      {
        id: 'employeeId',
        title: 'Mã NV',
        width: '110px',
        render: (item: ITssEmployee) => (
          <span
            style={{
              fontSize: '13px',
              color: '#334155',
              fontFamily: 'monospace',
              whiteSpace: 'nowrap',
            }}
          >
            {item.employeeId}
          </span>
        ),
      },
      {
        id: 'employeeName',
        title: 'Họ và tên',
        width: '200px',
        render: (item: ITssEmployee) => (
          <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }}>
            <Icon iconName="ContactList" style={{ color: '#0078d4', fontSize: '14px', flexShrink: 0 }} />
            <span style={{ fontWeight: 600, color: '#0f172a', fontSize: '13px', lineHeight: '1.3' }}>
              {item.displayName || '---'}
            </span>
          </Stack>
        ),
      },
      {
        id: 'employeeEmail',
        title: 'Email',
        width: '220px',
        render: (item: ITssEmployee) => (
          <span style={{ color: '#64748b', fontSize: '13px', lineHeight: '1.3' }}>
            {item.email || '---'}
          </span>
        ),
      },
      {
        id: 'jobTitle',
        title: 'Chức danh',
        width: '150px',
        render: (item: ITssEmployee) => (
          <span style={{ color: '#334155', fontSize: '13px' }}>
            {item.jobTitle || '---'}
          </span>
        ),
      },

      {
        id: 'status',
        title: 'Trạng thái',
        width: '130px',
        render: (item: ITssEmployee) => {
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
        id: 'actions',
        title: 'Thao tác',
        width: '140px',
        sticky: 'right',
        render: (item: ITssEmployee) => {
          const isActive = item.status === 'Active';
          const targetId = item.id || item.employeeId;
          const isToggling = viewModel.togglingEmployeeId === targetId;

          return (
            <DefaultButton
              text={isActive ? 'Ngừng hoạt động' : 'Kích hoạt'}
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

  const [currentPage, setCurrentPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(10);

  const totalPages = Math.max(1, Math.ceil(viewModel.filteredEmployees.length / pageSize));
  const paginatedEmployees = React.useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return viewModel.filteredEmployees.slice(start, start + pageSize);
  }, [viewModel.filteredEmployees, currentPage, pageSize]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      <style>{SPIN_ANIMATION_STYLE}</style>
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
            Danh sách nhân sự đã được phân bổ vào TSS.
          </span>
        </div>
        {!isMobile && <PrimaryButton
          text={viewModel.isSynchronizing ? 'Đang đồng bộ...' : 'Đồng bộ'}
          ariaLabel="Đồng bộ toàn bộ nhân sự thuộc Trung tâm TK"
          disabled={viewModel.isSynchronizing}
          iconProps={{
            iconName: 'Sync',
            className: viewModel.isSynchronizing ? 'tss-spin-icon' : undefined,
          }}
          onClick={handleOpenSyncConfirmation}
          styles={{
            root: {
              borderRadius: '6px',
              height: '36px',
              backgroundColor: '#0078d4',
              borderColor: '#0078d4',
            },
          }}
        />}
      </div>

      {viewModel.synchronizationError && (
        <MessageBar
          messageBarType={MessageBarType.error}
          onDismiss={() => {
            viewModel.clearSynchronizationFeedback();
            forceUpdate();
          }}
        >
          {viewModel.synchronizationError}
          {!isMobile && <DefaultButton
            text="Thử lại"
            ariaLabel="Thử lại đồng bộ nhân sự"
            onClick={handleRetrySynchronization}
            styles={{ root: { marginLeft: '12px' } }}
          />}
        </MessageBar>
      )}

      {viewModel.synchronizationResult && (
        <MessageBar
          messageBarType={
            viewModel.synchronizationResult.failures.length > 0
              ? MessageBarType.error
              : viewModel.synchronizationResult.warnings.length > 0
              ? MessageBarType.warning
              : MessageBarType.success
          }
          isMultiline={true}
          onDismiss={() => {
            viewModel.clearSynchronizationFeedback();
            forceUpdate();
          }}
          styles={{
            root: { borderRadius: '8px', padding: '8px 0', border: 'none', boxShadow: '0 1px 2px rgba(0,0,0,0.05)', marginBottom: '16px' },
            content: { alignItems: 'flex-start' },
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div style={{ fontWeight: 600, fontSize: '14px', color: '#0f172a' }}>
              Kết quả đồng bộ:
              <span style={{ fontWeight: 400, marginLeft: '8px', color: '#334155' }}>
                Đã tạo <strong>{viewModel.synchronizationResult.createdCount}</strong> |{' '}
                Cập nhật <strong>{viewModel.synchronizationResult.updatedCount}</strong> |{' '}
                Ngừng HĐ <strong>{viewModel.synchronizationResult.deactivatedCount}</strong> |{' '}
                Bỏ qua <strong>{viewModel.synchronizationResult.skippedCount}</strong>
              </span>
            </div>

            {(viewModel.synchronizationResult.warnings.length > 0 || viewModel.synchronizationResult.failures.length > 0 || viewModel.synchronizationResult.infos.length > 0) && (
              <ul style={{ margin: '4px 0 0 0', paddingLeft: '20px', color: '#334155', fontSize: '13px', lineHeight: '1.5' }}>
                {viewModel.synchronizationResult.infos.map((issue, idx) => (
                  <li key={`info-${idx}-${issue.employeeId || ''}`} style={{ marginBottom: '4px', color: '#9a3412', fontWeight: 500 }}>
                    {issue.message}
                  </li>
                ))}
                {viewModel.synchronizationResult.warnings.map((issue, idx) => (
                  <li key={`warn-${idx}-${issue.employeeId || ''}`} style={{ marginBottom: '4px', color: '#9a3412', fontWeight: 500 }}>
                    {issue.message}
                  </li>
                ))}
                {viewModel.synchronizationResult.failures.map((issue, idx) => (
                  <li key={`fail-${idx}-${issue.employeeId || ''}`} style={{ marginBottom: '4px', color: '#b91c1c', fontWeight: 500 }}>
                    {issue.message}
                  </li>
                ))}
              </ul>
            )}

            {viewModel.synchronizationResult.failures.length > 0 && (
              <div style={{ marginTop: '8px' }}>
                {!isMobile && <PrimaryButton
                  text="Thử lại"
                  ariaLabel="Thử lại đồng bộ nhân sự"
                  iconProps={{ iconName: 'Refresh' }}
                  onClick={handleRetrySynchronization}
                  styles={{
                    root: {
                      height: '32px',
                      fontSize: '13px',
                      borderRadius: '6px',
                    },
                  }}
                />}
              </div>
            )}
          </div>
        </MessageBar>
      )}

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
            placeholder="Tìm theo Mã NV, Họ tên..."
            value={viewModel.searchQuery}
            onChange={handleSearchChange}
            styles={SEARCH_BOX_STYLES}
          />
        </div>

        <div style={{ width: '180px' }}>
          <Dropdown
            ariaLabel="Trạng thái"
            selectedKey={viewModel.statusFilter}
            options={STATUS_OPTIONS}
            onChange={handleStatusChange}
            styles={{
              root: { height: '36px' },
              title: {
                height: '36px',
                lineHeight: '34px',
                borderRadius: '8px',
                borderColor: '#cbd5e1',
                fontSize: '13.5px',
                color: '#1e293b',
                boxShadow: '0 1px 2px 0 rgba(15, 23, 42, 0.04)',
                transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                selectors: {
                  ':hover': {
                    borderColor: '#0078d4',
                  },
                },
              },
              caretDownWrapper: {
                height: '34px',
                lineHeight: '34px',
                color: '#0078d4',
              },
            }}
          />
        </div>
      </Stack>

      {/* Data Table */}
      {isMobile ? (
        <TssEmployeeCardList employees={viewModel.filteredEmployees} />
      ) : (
        <div style={{ border: '1px solid #e2e8f0', borderRadius: '8px', overflow: 'hidden' }}>
          <DataTable
            items={viewModel.filteredEmployees}
            columns={columns}
            loading={viewModel.isLoading}
            scrollMode="page"
            showPagination={true}
            pageSize={10}
          />
        </div>
      )}

      <ConfirmDialog
        open={isSyncConfirmationOpen}
        title="Xác nhận đồng bộ nhân sự TSS"
        subText="Hệ thống sẽ đối soát toàn bộ nhân sự thuộc Trung tâm/đơn vị TK từ TestSite. Nhân sự nghỉ, tạm vắng hoặc rời phạm vi TK có thể được chuyển ngừng hoạt động."
        confirmLabel={viewModel.isSynchronizing ? 'Đang đồng bộ...' : 'Đồng bộ'}
        cancelLabel="Hủy bỏ"
        confirmDisabled={viewModel.isSynchronizing}
        cancelDisabled={viewModel.isSynchronizing}
        isConfirmLoading={viewModel.isSynchronizing}
        onConfirm={handleConfirmSynchronization}
        onCancel={() => setIsSyncConfirmationOpen(false)}
      />
    </div>
  );
};

export default TssEmployeeListPanel;


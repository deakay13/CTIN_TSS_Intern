import * as React from 'react';
import {
  Panel,
  PanelType,
  Stack,
  MessageBar,
  MessageBarType,
  DetailsList,
  SelectionMode,
  IColumn,
  DefaultButton
} from '@fluentui/react';
import { DataScopeManagerViewModel } from '../viewmodels/DataScopeManagerViewModel';

export interface IDataScopePreviewPanelProps {
  isOpen: boolean;
  onDismiss: () => void;
  viewModel: DataScopeManagerViewModel;
}

export const DataScopePreviewPanel: React.FC<IDataScopePreviewPanelProps> = ({
  isOpen,
  onDismiss,
  viewModel
}) => {
  const [, forceUpdate] = React.useReducer(x => x + 1, 0);

  const filteredTickets = viewModel.getFilteredTickets();
  const odataFilter = viewModel.getODataFilterString();

  const columns: IColumn[] = [
    { key: 'ticketNumber', name: 'Mã Ticket', fieldName: 'ticketNumber', minWidth: 90, maxWidth: 110 },
    { key: 'region', name: 'Khu vực', fieldName: 'region', minWidth: 80, maxWidth: 100 },
    { key: 'projectKey', name: 'Dự án', fieldName: 'projectKey', minWidth: 100, maxWidth: 120 },
    { key: 'createdById', name: 'Người tạo', fieldName: 'createdById', minWidth: 120 }
  ];

  return (
    <Panel
      isOpen={isOpen}
      onDismiss={onDismiss}
      headerText="🔍 Xem trước Phễu Lọc Phạm vi Dữ liệu (Data Scope Preview)"
      type={PanelType.custom}
      customWidth="520px"
      className="data-scope-preview-panel"
      isBlocking={false}
      closeButtonAriaLabel="Đóng"
    >
      <style>{`
        .data-scope-preview-panel .ms-Panel-main {
          width: 520px !important;
        }
        @media (max-width: 768px) {
          .data-scope-preview-panel .ms-Panel-main {
            width: 100% !important;
          }
        }
        @media (min-width: 769px) and (max-width: 1024px) {
          .data-scope-preview-panel .ms-Panel-main {
            width: 60% !important;
          }
        }
        @media (min-width: 1025px) {
          .data-scope-preview-panel .ms-Panel-main {
            width: 520px !important;
          }
        }
      `}</style>

      <Stack tokens={{ childrenGap: 16 }} style={{ paddingTop: '12px' }}>
        <MessageBar messageBarType={MessageBarType.info}>
          Tài khoản kiểm thử: <strong>{viewModel.selectedUserContext.userEmail}</strong>
        </MessageBar>

        <div style={{ padding: '12px', backgroundColor: '#f3f2f1', borderRadius: '4px' }}>
          <h4 style={{ margin: '0 0 8px 0', fontSize: '13px', color: '#323130' }}>Chuỗi OData $filter sinh ra:</h4>
          <code style={{ fontSize: '12px', color: '#0078d4', wordBreak: 'break-all' }}>
            {odataFilter || '(Trống - Xem toàn bộ)'}
          </code>
        </div>

        <Stack tokens={{ childrenGap: 8 }}>
          <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 600 }}>
            Ticket hiển thị ({filteredTickets.length} / {viewModel.mockTickets.length})
          </h4>
          <DetailsList
            items={filteredTickets}
            columns={columns}
            selectionMode={SelectionMode.none}
            compact
          />
        </Stack>

        <DefaultButton text="Cập nhật" iconProps={{ iconName: 'Refresh' }} onClick={() => forceUpdate()} />
      </Stack>
    </Panel>
  );
};

export default DataScopePreviewPanel;

import * as React from 'react';
import {
  DetailsList,
  DetailsListLayoutMode,
  IColumn,
  MessageBar,
  MessageBarType,
  SelectionMode,
  Spinner,
} from '@fluentui/react';
import { SidePanel, SidePanelWidth } from '../SidePanel';
import { IAuditVersion } from '../../audit/models/IAuditVersion';

export interface IAuditHistoryState {
  isOpen: boolean;
  isLoading: boolean;
  versions: IAuditVersion[];
  errorMessage: string | null;
  entityTitle: string;
}

export interface IAuditHistoryPanelProps {
  state: IAuditHistoryState;
  onDismiss: () => void;
}

const formatDateTime = (date: Date | string | number | undefined): string => {
  if (!date) return '';
  const d = date instanceof Date ? date : new Date(date);
  if (isNaN(d.getTime())) return '';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${day}/${month}/${year} ${hours}:${minutes}`;
};

export const AuditHistoryPanel: React.FC<IAuditHistoryPanelProps> = ({
  state,
  onDismiss,
}) => {
  const [windowWidth, setWindowWidth] = React.useState<number>(
    typeof window !== 'undefined' ? window.innerWidth : 1024
  );

  React.useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const widthPreset: SidePanelWidth = React.useMemo(() => {
    if (windowWidth <= 768) {
      return 'narrow';
    }
    if (windowWidth <= 1024) {
      return 'wide';
    }
    return 'medium';
  }, [windowWidth]);

  const columns: IColumn[] = React.useMemo(() => {
    const cols: IColumn[] = [];

    if (windowWidth > 768) {
      cols.push({
        key: 'versionLabel',
        name: 'Phiên bản',
        fieldName: 'versionLabel',
        minWidth: 70,
        maxWidth: 90,
        isResizable: true,
      });
    }

    cols.push(
      {
        key: 'created',
        name: 'Thời gian',
        fieldName: 'created',
        minWidth: 120,
        maxWidth: 150,
        isResizable: true,
        onRender: (item: IAuditVersion) => (
          <span>{formatDateTime(item.created)}</span>
        ),
      },
      {
        key: 'createdByName',
        name: 'Người thực hiện',
        fieldName: 'createdByName',
        minWidth: 120,
        isResizable: true,
        onRender: (item: IAuditVersion) => (
          <span>{item.createdByName || '-'}</span>
        ),
      }
    );

    return cols;
  }, [windowWidth]);

  const panelTitle = state.entityTitle
    ? `${state.entityTitle} — Lịch sử thay đổi`
    : 'Lịch sử thay đổi';

  const renderContent = () => {
    if (state.isLoading) {
      return <Spinner label="Đang tải lịch sử thay đổi..." style={{ padding: '20px' }} />;
    }

    if (state.errorMessage) {
      return (
        <MessageBar messageBarType={MessageBarType.error}>
          {state.errorMessage}
        </MessageBar>
      );
    }

    if (!state.versions || state.versions.length === 0) {
      return (
        <MessageBar messageBarType={MessageBarType.info}>
          Chưa có lịch sử thay đổi cho mục này.
        </MessageBar>
      );
    }

    return (
      <DetailsList
        items={state.versions}
        columns={columns}
        layoutMode={DetailsListLayoutMode.justified}
        selectionMode={SelectionMode.none}
        isHeaderVisible={true}
      />
    );
  };

  return (
    <SidePanel
      isOpen={state.isOpen}
      onClose={onDismiss}
      title={panelTitle}
      headerIcon="History"
      width={widthPreset}
    >
      <div style={{ padding: '16px 0' }}>
        {renderContent()}
      </div>
    </SidePanel>
  );
};

export default AuditHistoryPanel;

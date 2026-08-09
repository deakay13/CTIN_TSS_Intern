import * as React from 'react';
import {
  DetailsList,
  DetailsListLayoutMode,
  IColumn,
  MessageBar,
  MessageBarType,
  SelectionMode,
  Spinner,
  TooltipHost,
  DirectionalHint,
  Icon,
} from '@fluentui/react';
import { SidePanel, SidePanelWidth } from '../SidePanel';
import { IAuditVersionViewModel, IAuditFieldChange } from '../../audit/models/IAuditVersion';

export interface IAuditHistoryState {
  isOpen: boolean;
  isLoading: boolean;
  versions: IAuditVersionViewModel[];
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

const formatFieldName = (name: string): string => {
  if (!name) return '';
  return name
    .replace(/^OData_/, '')
    .replace(/_x0020_/g, ' ')
    .replace(/_x003a_/g, ':')
    .replace(/_x0028_/g, '(')
    .replace(/_x0029_/g, ')');
};

const translateValue = (val: string | null | undefined): string => {
  if (val === 'true') return 'Có';
  if (val === 'false') return 'Không';
  return val || '(trống)';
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
        onRender: (item: IAuditVersionViewModel) => (
          <span>{formatDateTime(item.created)}</span>
        ),
      },
      {
        key: 'createdByName',
        name: 'Người thực hiện',
        fieldName: 'createdByName',
        minWidth: 120,
        isResizable: true,
        onRender: (item: IAuditVersionViewModel) => (
          <span>{item.createdByName || '-'}</span>
        ),
      },
      {
        key: 'changes',
        name: 'Nội dung thay đổi',
        fieldName: 'changes',
        minWidth: 250,
        isMultiline: true,
        onRender: (item: IAuditVersionViewModel) => {
          if (!item.changes || item.changes.length === 0) {
            return <span style={{ color: '#666', fontStyle: 'italic' }}>- Không đổi -</span>;
          }

          const changesHtml = item.changes.map((c: IAuditFieldChange, i: number) => {
            const label = formatFieldName(c.fieldLabel);
            return (
              <div key={i} style={{ marginBottom: 6, display: 'flex', alignItems: 'flex-start', gap: 6, lineHeight: '1.4' }}>
                <div style={{ fontWeight: 600, minWidth: 100, color: '#323130' }}>{label}:</div>
                <div style={{ flex: 1, display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, color: '#605e5c' }}>
                  <span style={{ 
                    textDecoration: 'line-through', 
                    backgroundColor: '#fde7e9', 
                    padding: '2px 4px', 
                    borderRadius: 2,
                    color: '#a4262c',
                    wordBreak: 'break-word'
                  }}>
                    {translateValue(c.oldValue)}
                  </span>
                  <Icon iconName="Forward" style={{ fontSize: 10, color: '#a19f9d', marginTop: 2 }} />
                  <span style={{ 
                    backgroundColor: '#dff6dd', 
                    padding: '2px 4px', 
                    borderRadius: 2, 
                    color: '#107c10',
                    wordBreak: 'break-word'
                  }}>
                    {translateValue(c.newValue)}
                  </span>
                </div>
              </div>
            );
          });

          return (
            <TooltipHost
              content={<div style={{ padding: 8, maxWidth: 500 }}>{changesHtml}</div>}
              directionalHint={DirectionalHint.bottomCenter}
            >
              <div
                style={{
                  display: '-webkit-box',
                  WebkitLineClamp: 3,
                  WebkitBoxOrient: 'vertical',
                  overflow: 'hidden',
                  cursor: 'pointer',
                  fontSize: 13
                }}
              >
                {changesHtml}
              </div>
            </TooltipHost>
          );
        },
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
      <div className="custom-scrollbar" style={{ overflowX: 'auto', width: '100%', paddingBottom: '8px' }}>
        <DetailsList
          items={state.versions}
          columns={columns}
          layoutMode={DetailsListLayoutMode.justified}
          selectionMode={SelectionMode.none}
          isHeaderVisible={true}
        />
      </div>
    );
  };

  return (
    <SidePanel
      isOpen={state.isOpen}
      onClose={onDismiss}
      title={panelTitle}
      headerIcon="History"
      width={widthPreset}
      allowFullscreen={true}
    >
      <div style={{ padding: '16px 0' }}>
        {renderContent()}
      </div>
    </SidePanel>
  );
};

export default AuditHistoryPanel;

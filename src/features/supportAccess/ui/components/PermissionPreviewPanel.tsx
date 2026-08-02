import * as React from 'react';
import { Panel, PanelType, TextField, PrimaryButton, Spinner, Stack, Icon, IconButton, MessageBar, MessageBarType } from '@fluentui/react';
import { PermissionMatrixTable } from './PermissionMatrixTable';
import { PermissionPreviewViewModel } from '../viewmodels/PermissionPreviewViewModel';
import { PermissionPreviewService } from '../../services';

export interface IPermissionPreviewPanelProps {
  isOpen: boolean;
  onDismiss: () => void;
  previewService: Pick<PermissionPreviewService, 'preview'>;
  viewerEmail?: string;
}

const PRIMARY_BUTTON_STYLES = {
  root: {
    borderRadius: '6px',
    height: '44px',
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

const FORM_TEXT_FIELD_STYLES = {
  fieldGroup: {
    borderRadius: '6px',
    border: '1px solid #d1d5db',
    height: '36px',
    transition: 'all 0.15s ease-in-out',
    selectors: {
      ':hover': {
        borderColor: '#9ca3af',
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
  field: {
    fontSize: '13px',
    color: '#1f2937',
  },
  subComponentStyles: {
    label: {
      root: {
        fontSize: '13px',
        fontWeight: '600' as const,
        color: '#374151',
      },
    },
  },
};

export const PermissionPreviewPanel: React.FC<IPermissionPreviewPanelProps> = ({
  isOpen,
  onDismiss,
  previewService,
  viewerEmail = '',
}) => {
  const [vm] = React.useState(() => new PermissionPreviewViewModel(previewService));
  const [emailInput, setEmailInput] = React.useState('agent@ctin.vn');
  const [loading, setLoading] = React.useState(false);
  const [isMaximized, setIsMaximized] = React.useState(false);
  const [, forceUpdate] = React.useReducer(x => x + 1, 0);
  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailInput.trim());

  const handleSearch = async (): Promise<void> => {
    if (!isEmailValid) {
      return;
    }
    setLoading(true);
    await vm.loadUserPreview(emailInput, viewerEmail);
    setLoading(false);
    forceUpdate();
  };

  const renderHeader = React.useCallback((): JSX.Element => {
    return (
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '16px 24px',
        borderBottom: '1px solid #e5e7eb',
        backgroundColor: '#ffffff'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={{
            width: '32px',
            height: '32px',
            borderRadius: '6px',
            backgroundColor: '#eff6ff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#0078d4'
          }}>
            <Icon iconName="Permissions" style={{ fontSize: '18px' }} />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: '16px', fontWeight: 600, color: '#111827' }}>
              Tra cứu Ma trận Phân quyền
            </h2>
            <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#6b7280' }}>
              Kiểm tra các quyền hiệu lực của người dùng theo Email/UPN
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <IconButton
            iconProps={{ iconName: isMaximized ? 'BackToWindow' : 'FullScreen' }}
            title={isMaximized ? 'Thu nhỏ' : 'Phóng to'}
            ariaLabel={isMaximized ? 'Thu nhỏ' : 'Phóng to'}
            onClick={() => setIsMaximized(!isMaximized)}
            styles={{ root: { color: '#6b7280' }, rootHovered: { color: '#111827', backgroundColor: '#f3f4f6' } }}
          />
          <IconButton
            iconProps={{ iconName: 'Cancel' }}
            title="Đóng"
            ariaLabel="Đóng"
            onClick={onDismiss}
            styles={{ root: { color: '#6b7280' }, rootHovered: { color: '#111827', backgroundColor: '#f3f4f6' } }}
          />
        </div>
      </div>
    );
  }, [isMaximized, onDismiss]);

  return (
    <Panel
      isOpen={isOpen}
      onDismiss={onDismiss}
      type={isMaximized ? PanelType.custom : PanelType.medium}
      customWidth={isMaximized ? '100vw' : '820px'}
      headerText=""
      onRenderHeader={renderHeader}
      hasCloseButton={false}
      isBlocking={false}
      styles={{
        main: {
          transition: 'all 0.25s cubic-bezier(0.4, 0, 0.2, 1)',
        },
        content: {
          padding: '20px 24px',
        }
      }}
    >
      <Stack tokens={{ childrenGap: 16 }}>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-end' }}>
          <div style={{ flex: 1 }}>
            <TextField
              label="Tra cứu Email Người dùng"
              type="email"
              value={emailInput}
              styles={FORM_TEXT_FIELD_STYLES}
              errorMessage={emailInput && !isEmailValid ? 'Email không đúng định dạng.' : undefined}
              onChange={(_, val) => setEmailInput(val || '')}
            />
          </div>
          <PrimaryButton text="Kiểm tra" onClick={handleSearch} disabled={loading || !isEmailValid} styles={PRIMARY_BUTTON_STYLES} />
        </div>

        {loading ? (
          <Spinner label="Đang tải dữ liệu phân quyền..." style={{ margin: '16px 0' }} />
        ) : (
          <>
            {vm.errorMessage && <MessageBar messageBarType={MessageBarType.error}>{vm.errorMessage}</MessageBar>}
            {vm.result?.coverageWarnings.map((warning) => (
              <MessageBar key={warning} messageBarType={MessageBarType.warning}>{warning}</MessageBar>
            ))}
            {vm.result && <div style={{ fontSize: '13px', color: '#334155' }}>
              <strong>{vm.result.targetUser.displayName}</strong> · {vm.result.targetUser.email}
            </div>}
            <PermissionMatrixTable result={vm.result} />
          </>
        )}
      </Stack>
    </Panel>
  );
};

export default PermissionPreviewPanel;

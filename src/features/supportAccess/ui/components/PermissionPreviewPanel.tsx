import * as React from 'react';
import { Panel, PanelType, TextField, PrimaryButton, Spinner, Stack, Icon, IconButton } from '@fluentui/react';
import { PermissionMatrixTable } from './PermissionMatrixTable';
import { PermissionPreviewViewModel } from '../viewmodels/PermissionPreviewViewModel';
import { AuthorizationService } from '../../services';

export interface IPermissionPreviewPanelProps {
  isOpen: boolean;
  onDismiss: () => void;
  authService: AuthorizationService;
}

const PRIMARY_BUTTON_STYLES = {
  root: {
    borderRadius: '6px',
    height: '36px',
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
  authService
}) => {
  const [vm] = React.useState(() => new PermissionPreviewViewModel(authService));
  const [emailInput, setEmailInput] = React.useState('agent@ctin.vn');
  const [loading, setLoading] = React.useState(false);
  const [isMaximized, setIsMaximized] = React.useState(false);
  const [, forceUpdate] = React.useReducer(x => x + 1, 0);

  const handleSearch = async (): Promise<void> => {
    setLoading(true);
    await vm.loadUserPreview(emailInput);
    setLoading(false);
    forceUpdate();
  };

  return (
    <Panel
      isOpen={isOpen}
      onDismiss={onDismiss}
      type={PanelType.custom}
      customWidth={isMaximized ? '96vw' : '760px'}
      className="permission-preview-panel"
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
              <Icon iconName="Permissions" style={{ fontSize: '18px' }} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 700, color: '#0f172a' }}>
                Xem trước Phân quyền RBAC
              </h2>
              <span style={{ fontSize: '12px', color: '#64748b' }}>
                Tra cứu ma trận tập quyền và giải trình nguồn gán phân quyền theo tài khoản.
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
              onClick={onDismiss}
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
        .permission-preview-panel .ms-Panel-main {
          width: ${isMaximized ? '96vw !important' : '760px !important'};
          max-width: 100vw !important;
        }
        @media (max-width: 768px) {
          .permission-preview-panel .ms-Panel-main {
            width: 100% !important;
          }
        }
        /* Custom Modern Sleek Scrollbar */
        .permission-preview-panel *::-webkit-scrollbar {
          height: 6px !important;
          width: 6px !important;
        }
        .permission-preview-panel *::-webkit-scrollbar-track {
          background: #f8fafc !important;
          border-radius: 4px !important;
        }
        .permission-preview-panel *::-webkit-scrollbar-thumb {
          background: #cbd5e1 !important;
          border-radius: 4px !important;
        }
        .permission-preview-panel *::-webkit-scrollbar-thumb:hover {
          background: #94a3b8 !important;
        }
      `}</style>

      <Stack tokens={{ childrenGap: 16 }} style={{ padding: '20px 24px' }}>
        <div style={{ display: 'flex', gap: '12px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
          <div style={{ flex: '1 1 250px' }}>
            <TextField
              label="Tra cứu Email Người dùng"
              value={emailInput}
              styles={FORM_TEXT_FIELD_STYLES}
              onChange={(_, val) => setEmailInput(val || '')}
            />
          </div>
          <PrimaryButton text="Kiểm tra" onClick={handleSearch} disabled={loading} styles={PRIMARY_BUTTON_STYLES} />
        </div>

        {loading ? (
          <Spinner label="Đang tải dữ liệu phân quyền..." style={{ margin: '16px 0' }} />
        ) : (
          <PermissionMatrixTable actionScopes={vm.actionScopes} />
        )}
      </Stack>
    </Panel>
  );
};

export default PermissionPreviewPanel;

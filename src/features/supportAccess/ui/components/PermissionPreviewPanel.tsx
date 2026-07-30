import * as React from 'react';
import { Panel, PanelType, TextField, PrimaryButton, Spinner } from '@fluentui/react';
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
      headerText="Xem trước Phân quyền (Permission Preview)"
      type={PanelType.large}
      closeButtonAriaLabel="Close"
    >
      <div style={{ padding: '16px 0', display: 'flex', gap: '12px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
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
        <Spinner label="Đang tải dữ liệu phân quyền..." />
      ) : (
        <PermissionMatrixTable actionScopes={vm.actionScopes} />
      )}
    </Panel>
  );
};

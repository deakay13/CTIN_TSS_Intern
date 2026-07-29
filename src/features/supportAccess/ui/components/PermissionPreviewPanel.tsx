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
            onChange={(_, val) => setEmailInput(val || '')}
          />
        </div>
        <PrimaryButton text="Kiểm tra" onClick={handleSearch} disabled={loading} />
      </div>

      {loading ? (
        <Spinner label="Đang tải dữ liệu phân quyền..." />
      ) : (
        <PermissionMatrixTable actionScopes={vm.actionScopes} />
      )}
    </Panel>
  );
};

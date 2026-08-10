import * as React from 'react';
import { Panel, PanelType, Spinner, Stack, Icon, IconButton, MessageBar, MessageBarType } from '@fluentui/react';
import { PermissionMatrixTable } from './PermissionMatrixTable';
import { PermissionPreviewViewModel } from '../viewmodels/PermissionPreviewViewModel';
import { PermissionPreviewService } from '../../services';
import { SearchableDropdown, SearchableOption } from '../../../../core/ui/SearchableDropdown/SearchableDropdown';

export interface IPermissionPreviewEmployee {
  displayName: string;
  email: string;
  jobTitle?: string;
}

export interface IPermissionPreviewPanelProps {
  isOpen: boolean;
  onDismiss: () => void;
  previewService: Pick<PermissionPreviewService, 'preview'>;
  viewerEmail?: string;
  loadEmployees?: () => Promise<IPermissionPreviewEmployee[]>;
}





export const PermissionPreviewPanel: React.FC<IPermissionPreviewPanelProps> = ({
  isOpen,
  onDismiss,
  previewService,
  viewerEmail = '',
  loadEmployees,
}) => {
  const [vm] = React.useState(() => new PermissionPreviewViewModel(previewService));
  const [emailInput, setEmailInput] = React.useState('');
  const [employees, setEmployees] = React.useState<IPermissionPreviewEmployee[]>([]);
  const [isEmployeesLoading, setIsEmployeesLoading] = React.useState(false);

  React.useEffect(() => {
    if (isOpen && loadEmployees) {
      setIsEmployeesLoading(true);
      loadEmployees()
        .then((data) => {
          setEmployees(data);
          setIsEmployeesLoading(false);
        })
        .catch((error) => {
          console.error('Lỗi khi tải danh sách nhân viên', error);
          setIsEmployeesLoading(false);
        });
    }
  }, [isOpen, loadEmployees]);

  const employeeOptions: SearchableOption[] = React.useMemo(() => {
    return employees.map(emp => ({
      label: emp.displayName,
      value: emp.email,
      subtitle: `${emp.email} ${emp.jobTitle ? `- ${emp.jobTitle}` : ''}`
    }));
  }, [employees]);
  const [loading, setLoading] = React.useState(false);
  const [isMaximized, setIsMaximized] = React.useState(false);
  const [, forceUpdate] = React.useReducer(x => x + 1, 0);
  const isEmailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailInput.trim());

  React.useEffect(() => {
    if (emailInput && isEmailValid) {
      setLoading(true);
      vm.loadUserPreview(emailInput, viewerEmail).finally(() => {
        setLoading(false);
        forceUpdate();
      });
    } else {
      vm.result = null;
      vm.errorMessage = undefined;
      forceUpdate();
    }
  }, [emailInput, isEmailValid, viewerEmail, vm]);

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
      isLightDismiss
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
            <SearchableDropdown
              label="Chọn Nhân viên tra cứu"
              placeholder={isEmployeesLoading ? 'Đang tải danh sách...' : 'Chọn hoặc gõ tên/email để tìm'}
              value={emailInput || null}
              options={employeeOptions}
              onChange={(val) => setEmailInput(val || '')}
              disabled={isEmployeesLoading || employees.length === 0}
              required={true}
              error={emailInput && !isEmailValid ? 'Vui lòng chọn nhân viên hợp lệ.' : undefined}
            />
          </div>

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

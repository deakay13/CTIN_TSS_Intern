import * as React from 'react';
import {
  Dialog,
  DialogType,
  DialogFooter,
  PrimaryButton,
  DefaultButton,
  Dropdown,
  IDropdownOption,
  TextField,
  Toggle,
  Stack
} from '@fluentui/react';
import { ITeamScope, ScopeType } from '../../domain/models/TeamScope';

export interface ITeamScopeFormDialogProps {
  isOpen: boolean;
  teamId: string;
  teamCode: string;
  initialScope?: ITeamScope;
  onDismiss: () => void;
  onSave: (scope: Omit<ITeamScope, 'id'> & { id?: string }) => void;
}

const SCOPE_TYPE_OPTIONS: IDropdownOption[] = [
  { key: 'Project', text: 'Project' },
  { key: 'Customer', text: 'Customer' },
  { key: 'Technology', text: 'Technology' },
  { key: 'Region', text: 'Region' },
  { key: 'SLA', text: 'SLA' },
  { key: 'Severity', text: 'Severity' },
  { key: 'Default', text: 'Default' },
];

export const TeamScopeFormDialog: React.FC<ITeamScopeFormDialogProps> = ({
  isOpen,
  teamId,
  teamCode,
  initialScope,
  onDismiss,
  onSave,
}) => {
  const [scopeType, setScopeType] = React.useState<ScopeType>('Project');
  const [scopeValueKey, setScopeValueKey] = React.useState<string>('');
  const [priority, setPriority] = React.useState<number>(10);
  const [isActive, setIsActive] = React.useState<boolean>(true);

  React.useEffect(() => {
    if (isOpen) {
      if (initialScope) {
        setScopeType(initialScope.scopeType);
        setScopeValueKey(initialScope.scopeValueKey || '');
        setPriority(initialScope.priority);
        setIsActive(initialScope.isActive);
      } else {
        setScopeType('Project');
        setScopeValueKey('');
        setPriority(10);
        setIsActive(true);
      }
    }
  }, [isOpen, initialScope]);

  const handleSave = () => {
    onSave({
      id: initialScope?.id,
      teamId,
      teamCode,
      scopeType,
      scopeValueKey: scopeType === 'Default' ? undefined : scopeValueKey.trim() || undefined,
      priority: Number(priority) || 0,
      isActive,
    });
  };

  return (
    <Dialog
      hidden={!isOpen}
      onDismiss={onDismiss}
      dialogContentProps={{
        type: DialogType.normal,
        title: initialScope ? 'Chỉnh sửa quy tắc Scope' : 'Thêm quy tắc Scope mới',
        subText: `Nhóm hỗ trợ: ${teamCode}`,
      }}
      modalProps={{ isBlocking: true }}
    >
      <Stack tokens={{ childrenGap: 12 }} style={{ paddingTop: '8px' }}>
        <Dropdown
          aria-label="Loại Scope"
          label="Loại Scope (Scope Type)"
          required
          selectedKey={scopeType}
          options={SCOPE_TYPE_OPTIONS}
          onChange={(_, option) => {
            if (option) {
              setScopeType(option.key as ScopeType);
            }
          }}
        />

        {scopeType !== 'Default' && (
          <TextField
            aria-label="Master Data Key"
            label="Master Data Key (scopeValueKey)"
            required
            value={scopeValueKey}
            placeholder="Nhập mã dự án, khách hàng, công nghệ..."
            onChange={(_, val) => setScopeValueKey(val || '')}
          />
        )}

        <TextField
          aria-label="Độ ưu tiên"
          label="Độ ưu tiên (Priority)"
          type="number"
          required
          value={String(priority)}
          onChange={(_, val) => setPriority(Number(val) || 0)}
        />

        <Toggle
          aria-label="Trạng thái kích hoạt"
          label="Trạng thái kích hoạt"
          inlineLabel
          checked={isActive}
          onChange={(_, checked) => setIsActive(!!checked)}
        />
      </Stack>

      <DialogFooter>
        <PrimaryButton aria-label="Lưu quy tắc" onClick={handleSave} text="Lưu quy tắc" />
        <DefaultButton aria-label="Hủy bỏ" onClick={onDismiss} text="Hủy bỏ" />
      </DialogFooter>
    </Dialog>
  );
};

export default TeamScopeFormDialog;

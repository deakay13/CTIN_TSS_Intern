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
  { key: 'Project', text: 'Theo dự án' },
  { key: 'Customer', text: 'Theo khách hàng' },
  { key: 'Technology', text: 'Theo công nghệ' },
  { key: 'Region', text: 'Theo khu vực' },
  { key: 'SLA', text: 'Theo SLA' },
  { key: 'Severity', text: 'Theo mức độ sự cố' },
  { key: 'Default', text: 'Mặc định' },
];

const PRIMARY_BUTTON_STYLES = {
  root: {
    borderRadius: '6px',
    height: '34px',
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

const CANCEL_BUTTON_STYLES = {
  root: {
    borderRadius: '6px',
    height: '34px',
    fontSize: '13px',
    borderColor: '#d1d5db',
    color: '#374151',
    fontWeight: 500 as const,
    transition: 'all 0.15s ease-in-out',
    selectors: {
      ':hover': {
        backgroundColor: '#f3f4f6',
        borderColor: '#9ca3af',
        color: '#111827',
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

const FORM_DROPDOWN_STYLES = {
  root: {
    width: '100%',
  },
  title: {
    borderRadius: '6px',
    border: '1px solid #d1d5db',
    height: '36px',
    lineHeight: '34px',
    backgroundColor: '#ffffff',
    fontSize: '13px',
    color: '#374151',
    boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
    transition: 'all 0.15s ease-in-out',
    selectors: {
      ':hover': {
        borderColor: '#0078d4',
        backgroundColor: '#f8fafc',
      },
      ':focus': {
        borderColor: '#0078d4',
        boxShadow: '0 0 0 2px rgba(0, 120, 212, 0.15)',
      },
    },
  },
  caretDownWrapper: {
    height: '34px',
    lineHeight: '34px',
    color: '#6b7280',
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
  dropdownOptionText: {
    fontSize: '13px',
  },
};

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
          styles={FORM_DROPDOWN_STYLES}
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
            styles={FORM_TEXT_FIELD_STYLES}
            onChange={(_, val) => setScopeValueKey(val || '')}
          />
        )}

        <TextField
          aria-label="Độ ưu tiên"
          label="Độ ưu tiên (Priority)"
          type="number"
          required
          value={String(priority)}
          styles={FORM_TEXT_FIELD_STYLES}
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
        <PrimaryButton aria-label="Lưu quy tắc" onClick={handleSave} text="Lưu quy tắc" styles={PRIMARY_BUTTON_STYLES} />
        <DefaultButton aria-label="Hủy bỏ" onClick={onDismiss} text="Hủy bỏ" styles={CANCEL_BUTTON_STYLES} />
      </DialogFooter>
    </Dialog>
  );
};

export default TeamScopeFormDialog;

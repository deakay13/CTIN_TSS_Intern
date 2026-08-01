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
  Stack,
  MessageBar,
  MessageBarType
} from '@fluentui/react';
import { GranularAccessPolicy } from '../../domain/policies/GranularAccessPolicy';

export interface IDataScopeFormDialogProps {
  isOpen: boolean;
  initialJson?: string;
  onDismiss: () => void;
  onSave: (dataScopeJson: string) => void;
}

const SCOPE_TYPE_OPTIONS: IDropdownOption[] = [
  { key: 'All', text: 'All (Toàn quyền)' },
  { key: 'Region', text: 'Region (Khu vực)' },
  { key: 'Team', text: 'Team (Đội/Nhóm HTKT cụ thể)' },
  { key: 'Project', text: 'Project (Dự án)' },
  { key: 'Customer', text: 'Customer (Khách hàng)' },
  { key: 'Technology', text: 'Technology (Công nghệ)' },
  { key: 'Own', text: 'Own (Ticket do tôi tạo)' },
  { key: 'Assigned', text: 'Assigned (Ticket gán cho tôi/team)' },
  { key: 'Participating', text: 'Participating (Ticket tôi tham gia)' }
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

export const DataScopeFormDialog: React.FC<IDataScopeFormDialogProps> = ({
  isOpen,
  initialJson,
  onDismiss,
  onSave
}) => {
  const [scopeType, setScopeType] = React.useState<string>('All');
  const [keysString, setKeysString] = React.useState<string>('');
  const [errorMsg, setErrorMsg] = React.useState<string | undefined>(undefined);

  React.useEffect(() => {
    if (isOpen) {
      setErrorMsg(undefined);
      if (initialJson) {
        try {
          const parsed = JSON.parse(initialJson);
          setScopeType(parsed.scopeType || 'All');
          setKeysString(Array.isArray(parsed.keys) ? parsed.keys.join(', ') : '');
        } catch (_err) {
          setScopeType('All');
          setKeysString('');
        }
      } else {
        setScopeType('All');
        setKeysString('');
      }
    }
  }, [isOpen, initialJson]);

  const handleSave = () => {
    const keysArray = keysString
      .split(',')
      .map(k => k.trim())
      .filter(k => k.length > 0);

    const scopeObj = {
      scopeType,
      keys: keysArray.length > 0 ? keysArray : undefined
    };

    const jsonString = JSON.stringify(scopeObj, null, 2);
    const valResult = GranularAccessPolicy.validateDataScopeJson(jsonString);
    if (!valResult.isValid) {
      setErrorMsg(valResult.errorMessage);
      return;
    }

    onSave(jsonString);
  };

  const isKeyedScope = ['Region', 'Team', 'Project', 'Customer', 'Technology', 'SLA', 'Severity'].includes(scopeType);

  return (
    <Dialog
      hidden={!isOpen}
      onDismiss={onDismiss}
      dialogContentProps={{
        type: DialogType.normal,
        title: 'Thiết lập Phạm vi Dữ liệu (DataScopeJson)',
        subText: 'Định nghĩa quy tắc lọc dữ liệu dòng (Row-level Security)'
      }}
      modalProps={{ isBlocking: true }}
    >
      <Stack tokens={{ childrenGap: 12 }} style={{ paddingTop: '8px' }}>
        {errorMsg && <MessageBar messageBarType={MessageBarType.error}>{errorMsg}</MessageBar>}

        <Dropdown
          aria-label="Loại Scope Phân quyền"
          label="Loại Scope (ScopeType)"
          required
          selectedKey={scopeType}
          options={SCOPE_TYPE_OPTIONS}
          styles={FORM_DROPDOWN_STYLES}
          onChange={(_, opt) => {
            if (opt) setScopeType(String(opt.key));
          }}
        />

        {isKeyedScope && (
          <TextField
            aria-label="Danh sách Keys phân quyền"
            label="Danh sách Keys (phân cách bằng dấu phẩy)"
            placeholder="Ví dụ: North, South hoặc PROJ-CRM"
            value={keysString}
            styles={FORM_TEXT_FIELD_STYLES}
            onChange={(_, val) => setKeysString(val || '')}
          />
        )}
      </Stack>

      <DialogFooter>
        <PrimaryButton aria-label="Lưu cấu hình" onClick={handleSave} text="Lưu cấu hình" styles={PRIMARY_BUTTON_STYLES} />
        <DefaultButton aria-label="Hủy bỏ" onClick={onDismiss} text="Hủy bỏ" styles={CANCEL_BUTTON_STYLES} />
      </DialogFooter>
    </Dialog>
  );
};

export default DataScopeFormDialog;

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
import { DataScopeConfigValidator } from '../../domain/policies/DataScopeConfigValidator';
import { DATA_SCOPE_DROPDOWN_OPTIONS } from '../dataScopeOptions';
import { DATA_SCOPE_TYPES, KEYED_DATA_SCOPE_TYPES, type DataScopeType } from '../../constants';

export interface IDataScopeFormDialogProps {
  isOpen: boolean;
  initialJson?: string;
  onDismiss: () => void;
  onSave: (dataScopeJson: string) => void;
}

const SCOPE_TYPE_OPTIONS: IDropdownOption[] = DATA_SCOPE_DROPDOWN_OPTIONS;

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
  const [scopeType, setScopeType] = React.useState<DataScopeType>(DATA_SCOPE_TYPES.ALL);
  const [keysString, setKeysString] = React.useState<string>('');
  const [errorMsg, setErrorMsg] = React.useState<string | undefined>(undefined);

  React.useEffect(() => {
    if (isOpen) {
      setErrorMsg(undefined);
      if (initialJson) {
        try {
          const validation = DataScopeConfigValidator.parse(initialJson);
          setScopeType(validation.isValid ? validation.config.scopeType : DATA_SCOPE_TYPES.ALL);
          const parsed = validation.isValid ? validation.config : JSON.parse(initialJson);
          setKeysString(Array.isArray(parsed.keys) ? parsed.keys.join(', ') : '');
        } catch (_err) {
          setScopeType(DATA_SCOPE_TYPES.ALL);
          setKeysString('');
        }
      } else {
        setScopeType(DATA_SCOPE_TYPES.ALL);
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

    const jsonString = JSON.stringify(scopeObj);
    const valResult = DataScopeConfigValidator.parse(jsonString);
    if (!valResult.isValid) {
      setErrorMsg((valResult as { issue: { message: string } }).issue.message);
      return;
    }

    onSave(JSON.stringify(valResult.config));
  };

  const isKeyedScope = (KEYED_DATA_SCOPE_TYPES as readonly string[]).includes(scopeType);

  return (
    <Dialog
      hidden={!isOpen}
      onDismiss={onDismiss}
      dialogContentProps={{
        type: DialogType.normal,
        title: 'Thiết lập phạm vi dữ liệu',
        subText: 'Định nghĩa quy tắc lọc dữ liệu theo từng bản ghi.'
      }}
      modalProps={{ isBlocking: true }}
    >
      <Stack tokens={{ childrenGap: 12 }} style={{ paddingTop: '8px' }}>
        {errorMsg && <MessageBar messageBarType={MessageBarType.error}>{errorMsg}</MessageBar>}

        <Dropdown
          aria-label="Loại phạm vi dữ liệu"
          label="Loại phạm vi dữ liệu"
          required
          selectedKey={scopeType}
          options={SCOPE_TYPE_OPTIONS}
          styles={FORM_DROPDOWN_STYLES}
          onChange={(_, opt) => {
            if (opt) setScopeType(String(opt.key) as DataScopeType);
          }}
        />

        {isKeyedScope && (
          <TextField
            aria-label="Danh sách khóa phân quyền"
            label="Danh sách khóa phân quyền"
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

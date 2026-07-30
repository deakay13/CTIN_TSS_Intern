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
  { key: 'Project', text: 'Project (Dự án)' },
  { key: 'Customer', text: 'Customer (Khách hàng)' },
  { key: 'Technology', text: 'Technology (Công nghệ)' },
  { key: 'Own', text: 'Own (Ticket do tôi tạo)' },
  { key: 'Assigned', text: 'Assigned (Ticket gán cho tôi/team)' },
  { key: 'Participating', text: 'Participating (Ticket tôi tham gia)' }
];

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

  const isKeyedScope = ['Region', 'Project', 'Customer', 'Technology', 'SLA', 'Severity'].includes(scopeType);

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
            onChange={(_, val) => setKeysString(val || '')}
          />
        )}
      </Stack>

      <DialogFooter>
        <PrimaryButton aria-label="Lưu cấu hình" onClick={handleSave} text="Lưu cấu hình" />
        <DefaultButton aria-label="Hủy bỏ" onClick={onDismiss} text="Hủy bỏ" />
      </DialogFooter>
    </Dialog>
  );
};

export default DataScopeFormDialog;

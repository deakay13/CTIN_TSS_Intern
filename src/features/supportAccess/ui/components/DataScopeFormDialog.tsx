import * as React from 'react';
import {
  Dialog,
  DialogType,
  DialogFooter,
  PrimaryButton,
  DefaultButton,
  Dropdown,
  IDropdownOption,
  Stack,
  MessageBar,
  MessageBarType
} from '@fluentui/react';
import { DataScopeConfigValidator } from '../../domain/policies/DataScopeConfigValidator';
import { DATA_SCOPE_DROPDOWN_OPTIONS } from '../dataScopeOptions';
import { DATA_SCOPE_TYPES, KEYED_DATA_SCOPE_TYPES, type DataScopeType } from '../../constants';
import type {
  IDataScopeCatalogOption,
  IDataScopeCatalogSearchProvider,
  KeyedDataScopeType,
} from '../../services/IDataScopeCatalogSearchProvider';
import { DataScopeCatalogPicker } from './DataScopeCatalogPicker';
import {
  isSupportDataAccessError,
  toSupportDataAccessMessage,
} from '@features/supportCore';

export interface IDataScopeFormDialogProps {
  isOpen: boolean;
  initialJson?: string;
  onDismiss: () => void;
  onSave: (dataScopeJson: string) => void;
  dataScopeCatalogProvider: IDataScopeCatalogSearchProvider;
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
  onSave,
  dataScopeCatalogProvider,
}) => {
  const [scopeType, setScopeType] = React.useState<DataScopeType>(DATA_SCOPE_TYPES.ALL);
  const [selectedOptions, setSelectedOptions] = React.useState<IDataScopeCatalogOption[]>([]);
  const [errorMsg, setErrorMsg] = React.useState<string | undefined>(undefined);

  React.useEffect(() => {
    if (!isOpen) return;

    let isCurrent = true;
    setErrorMsg(undefined);
    setSelectedOptions([]);
    const validation = initialJson
      ? DataScopeConfigValidator.parse(initialJson)
      : DataScopeConfigValidator.parse('{"scopeType":"All"}');
    const nextScopeType = validation.isValid ? validation.config.scopeType : DATA_SCOPE_TYPES.ALL;
    setScopeType(nextScopeType);

    if (
      validation.isValid &&
      (KEYED_DATA_SCOPE_TYPES as readonly string[]).includes(nextScopeType) &&
      validation.config.keys
    ) {
      void dataScopeCatalogProvider
        .resolveKeys(nextScopeType as KeyedDataScopeType, validation.config.keys)
        .then((resolution) => {
          if (!isCurrent) return;
          setSelectedOptions(resolution.items);
          if (resolution.unavailableKeys.length > 0) {
            setErrorMsg(`${resolution.unavailableKeys.join(', ')} không còn khả dụng.`);
          }
        })
        .catch((error) => {
          if (isCurrent) {
            setErrorMsg(isSupportDataAccessError(error)
              ? toSupportDataAccessMessage(
                error,
                'Không thể tải dữ liệu đã chọn. Vui lòng thử lại.',
                'Phạm vi dữ liệu',
              )
              : 'Không thể tải dữ liệu đã chọn. Vui lòng thử lại.');
          }
        });
    }

    return () => { isCurrent = false; };
  }, [dataScopeCatalogProvider, initialJson, isOpen]);

  const handleSave = async (): Promise<void> => {
    const scopeObj = (KEYED_DATA_SCOPE_TYPES as readonly string[]).includes(scopeType)
      ? { scopeType, keys: selectedOptions.map((option) => option.key) }
      : { scopeType };
    const jsonString = JSON.stringify(scopeObj);
    const valResult = DataScopeConfigValidator.parse(jsonString);
    if (!valResult.isValid) {
      setErrorMsg((valResult as { issue: { message: string } }).issue.message);
      return;
    }

    if ((KEYED_DATA_SCOPE_TYPES as readonly string[]).includes(valResult.config.scopeType)) {
      const resolution = await dataScopeCatalogProvider.resolveKeys(
        valResult.config.scopeType as KeyedDataScopeType,
        valResult.config.keys || [],
      );
      if (resolution.unavailableKeys.length > 0) {
        setErrorMsg(`${resolution.unavailableKeys.join(', ')} không còn khả dụng.`);
        return;
      }
      onSave(JSON.stringify({
        scopeType: valResult.config.scopeType,
        keys: resolution.items.map((item) => item.key),
      }));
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
        <style>{`
          .adm-dropdown-callout,
          .adm-dropdown-callout *,
          .adm-dropdown-callout [data-is-scrollable="true"],
          .adm-dropdown-callout .ms-Dropdown-items {
            scrollbar-width: thin !important;
            scrollbar-color: #cbd5e1 transparent !important;
          }
          .adm-dropdown-callout::-webkit-scrollbar,
          .adm-dropdown-callout *::-webkit-scrollbar {
            width: 6px !important;
            height: 6px !important;
          }
          .adm-dropdown-callout::-webkit-scrollbar-button,
          .adm-dropdown-callout *::-webkit-scrollbar-button {
            display: none !important;
            height: 0 !important;
            width: 0 !important;
          }
          .adm-dropdown-callout::-webkit-scrollbar-track,
          .adm-dropdown-callout *::-webkit-scrollbar-track {
            background: transparent !important;
            border-radius: 4px !important;
          }
          .adm-dropdown-callout::-webkit-scrollbar-thumb,
          .adm-dropdown-callout *::-webkit-scrollbar-thumb {
            background: #cbd5e1 !important;
            border-radius: 4px !important;
            transition: background 0.2s ease !important;
          }
          .adm-dropdown-callout::-webkit-scrollbar-thumb:hover,
          .adm-dropdown-callout *::-webkit-scrollbar-thumb:hover {
            background: #0078d4 !important;
          }
        `}</style>
        {errorMsg && <MessageBar messageBarType={MessageBarType.error}>{errorMsg}</MessageBar>}

        <Dropdown
          aria-label="Loại phạm vi dữ liệu"
          label="Loại phạm vi dữ liệu"
          required
          selectedKey={scopeType}
          options={SCOPE_TYPE_OPTIONS}
          calloutProps={{ className: "adm-dropdown-callout" }}
          styles={FORM_DROPDOWN_STYLES}
          onChange={(_, opt) => {
            if (!opt) return;
            setScopeType(String(opt.key) as DataScopeType);
            setSelectedOptions([]);
            setErrorMsg(undefined);
          }}
        />

        {isKeyedScope && (
          <DataScopeCatalogPicker
            scopeType={scopeType as KeyedDataScopeType}
            label={getScopeLabel(scopeType as KeyedDataScopeType)}
            helperText={getScopeHelperText(scopeType as KeyedDataScopeType)}
            selectedOptions={selectedOptions}
            provider={dataScopeCatalogProvider}
            onSelectedOptionsChange={setSelectedOptions}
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

function getScopeLabel(scopeType: KeyedDataScopeType): string {
  switch (scopeType) {
    case 'Region': return 'Chọn khu vực';
    case 'Team': return 'Chọn Đội HTKT';
    case 'Project': return 'Chọn dự án';
    case 'Customer': return 'Chọn khách hàng';
  }
}

function getScopeHelperText(scopeType: KeyedDataScopeType): string {
  switch (scopeType) {
    case 'Region': return 'Chọn một hoặc nhiều khu vực áp dụng.';
    case 'Team': return 'Tìm theo tên hoặc mã đội.';
    case 'Project': return 'Tìm theo tên hoặc mã dự án.';
    case 'Customer': return 'Tìm theo tên hoặc mã khách hàng.';
  }
}

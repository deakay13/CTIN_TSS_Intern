import * as React from 'react';
import {
  Dropdown,
  IDropdownOption,
  TextField,
  Toggle,
  Stack,
  MessageBar,
  MessageBarType
} from '@fluentui/react';
import { Modal, ModalPrimaryButton, ModalSecondaryButton } from '@core/ui';
import { ITeamScope, ScopeType } from '../../domain/models/TeamScope';

export interface ITeamScopeFormDialogProps {
  isOpen: boolean;
  teamId: string;
  teamCode: string;
  initialScope?: ITeamScope;
  onDismiss: () => void;
  onSave: (scope: Omit<ITeamScope, 'id'> & { id?: string }) => Promise<void> | void;
}

const SCOPE_TYPE_OPTIONS: IDropdownOption[] = [
  { key: 'Project', text: 'Theo dự án (Project)' },
  { key: 'Customer', text: 'Theo khách hàng (Customer)' },
  { key: 'Technology', text: 'Theo công nghệ (Technology)' },
  { key: 'Region', text: 'Theo khu vực (Region)' },
  { key: 'SLA', text: 'Theo SLA' },
  { key: 'Severity', text: 'Theo mức độ sự cố (Severity)' },
  { key: 'Default', text: 'Mặc định (Default Fallback)' },
];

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

const PLACEHOLDER_BY_SCOPE: Record<ScopeType, string> = {
  Project: 'Ví dụ: PRJ-01, PRJ-EVN...',
  Customer: 'Ví dụ: CUST-VNPT, CUST-MB...',
  Technology: 'Ví dụ: React, SPFx, Networking...',
  Region: 'Ví dụ: NORTH, CENTRAL, SOUTH, ALL...',
  SLA: 'Ví dụ: SLA-247, SLA-BASIC...',
  Severity: 'Ví dụ: SEV1, SEV2, CRITICAL...',
  Default: 'Quy tắc mặc định không cần nhập giá trị',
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
  const [isSubmitting, setIsSubmitting] = React.useState<boolean>(false);
  const [errorMessage, setErrorMessage] = React.useState<string | undefined>(undefined);

  React.useEffect(() => {
    if (isOpen) {
      setErrorMessage(undefined);
      setIsSubmitting(false);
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

  const handleSave = async () => {
    setErrorMessage(undefined);
    if (scopeType !== 'Default' && !scopeValueKey.trim()) {
      setErrorMessage('Vui lòng nhập Mã giá trị cho loại phạm vi đã chọn.');
      return;
    }

    try {
      setIsSubmitting(true);
      await onSave({
        id: initialScope?.id,
        teamId,
        teamCode,
        scopeType,
        scopeValueKey: scopeType === 'Default' ? undefined : scopeValueKey.trim(),
        priority: Number(priority) || 1,
        isActive,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onDismiss}
      title={initialScope ? 'Chỉnh sửa quy tắc phạm vi' : 'Thêm quy tắc phạm vi mới'}
      headerIcon="Filter"
      size="medium"
      closeOnOverlayClick={!isSubmitting}
      closeOnEscape={!isSubmitting}
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', width: '100%' }}>
          <ModalSecondaryButton onClick={onDismiss} disabled={isSubmitting}>
            Hủy bỏ
          </ModalSecondaryButton>
          <ModalPrimaryButton loading={isSubmitting} onClick={handleSave}>
            {initialScope ? 'Cập nhật' : 'Lưu quy tắc'}
          </ModalPrimaryButton>
        </div>
      }
    >
      <Stack tokens={{ childrenGap: 16 }} style={{ paddingTop: '4px' }}>
        <div style={{ background: '#f8fafc', padding: '10px 14px', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
          <span style={{ fontSize: '12px', color: '#64748b' }}>Đang áp dụng cho Nhóm hỗ trợ: </span>
          <strong style={{ fontSize: '13px', color: '#0f172a' }}>{teamCode}</strong>
        </div>

        {errorMessage && (
          <MessageBar messageBarType={MessageBarType.error} onDismiss={() => setErrorMessage(undefined)}>
            {errorMessage}
          </MessageBar>
        )}

        <Dropdown
          aria-label="Loại phạm vi"
          label="Loại phạm vi (Scope Type)"
          required
          selectedKey={scopeType}
          options={SCOPE_TYPE_OPTIONS}
          styles={FORM_DROPDOWN_STYLES}
          onChange={(_, option) => {
            if (option) {
              const newType = option.key as ScopeType;
              setScopeType(newType);
              if (newType === 'Default') {
                setScopeValueKey('');
              }
            }
          }}
        />

        {scopeType !== 'Default' ? (
          <div>
            <TextField
              aria-label="Mã giá trị phạm vi"
              label="Mã giá trị (scopeValueKey)"
              required
              value={scopeValueKey}
              placeholder={PLACEHOLDER_BY_SCOPE[scopeType]}
              styles={FORM_TEXT_FIELD_STYLES}
              onChange={(_, val) => setScopeValueKey(val || '')}
            />
            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
              💡 Nhập mã định danh tương ứng từ dữ liệu danh mục master data.
            </div>
          </div>
        ) : (
          <div style={{ background: '#f1f5f9', padding: '10px 12px', borderRadius: '6px', fontSize: '12px', color: '#475569' }}>
            ℹ️ <strong>Quy tắc Mặc định (Default Fallback):</strong> Tự động áp dụng cho mọi Ticket khi không khớp bất kỳ scope cụ thể nào. Không cần nhập mã giá trị.
          </div>
        )}

        <div>
          <TextField
            aria-label="Độ ưu tiên"
            label="Độ ưu tiên (Priority)"
            type="number"
            required
            value={String(priority)}
            styles={FORM_TEXT_FIELD_STYLES}
            onChange={(_, val) => setPriority(Number(val) || 1)}
          />
          <div style={{ fontSize: '11px', color: '#64748b', marginTop: '4px' }}>
            💡 Chỉ số ưu tiên: <strong>Số nhỏ hơn thể hiện ưu tiên cao hơn</strong> (ví dụ: 1 là ưu tiên hàng đầu, 100 là ưu tiên thấp).
          </div>
        </div>

        <div style={{ borderTop: '1px dashed #e2e8f0', paddingTop: '12px' }}>
          <Toggle
            aria-label="Trạng thái kích hoạt"
            label="Trạng thái kích hoạt"
            inlineLabel
            onText="Kích hoạt"
            offText="Tắt"
            checked={isActive}
            onChange={(_, checked) => setIsActive(!!checked)}
          />
        </div>
      </Stack>
    </Modal>
  );
};

export default TeamScopeFormDialog;


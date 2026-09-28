import * as React from 'react';
import {
  Dropdown,
  IDropdownOption,
  DropdownMenuItemType,
  TextField,
  Toggle,
  Stack,
  MessageBar,
  MessageBarType,
  Icon,
  ComboBox,
  IComboBox,
  IComboBoxOption,
  IComboBoxStyles,
  Spinner,
  SpinnerSize,
  DefaultButton,
} from '@fluentui/react';
import { Modal, ModalPrimaryButton, ModalSecondaryButton, useToast } from '@core/ui';
import { ROUTING_PRIORITY_SUGGESTIONS } from '../../constants';
import { ITeamScope, ScopeType } from '../../domain/models/TeamScope';
import { RoutingPriorityPolicy } from '../../domain/policies/RoutingPriorityPolicy';
import { TeamScopeTaxonomyPolicy } from '../../domain/policies/TeamScopeTaxonomyPolicy';
import { useTeamScopeReferenceData } from '../hooks/useTeamScopeReferenceData';
import { TeamScopeTaxonomyFields } from './TeamScopeTaxonomyFields';
import type { TeamScopeReferenceService } from '../../services/TeamScopeReferenceService';
import { toSupportDataAccessMessage } from '@features/supportCore';

export interface ITeamScopeFormDialogProps {
  isOpen: boolean;
  teamId: string;
  teamCode: string;
  initialScope?: ITeamScope;
  referenceService?: TeamScopeReferenceService;
  onDismiss: () => void;
  onSave: (scope: Omit<ITeamScope, 'id'> & { id?: string }) => Promise<void> | void;
}

const SCOPE_TYPE_OPTIONS: IDropdownOption[] = [
  { key: 'Project', text: 'Theo dự án', data: { iconName: 'ProjectCollection' } },
  { key: 'Customer', text: 'Theo khách hàng', data: { iconName: 'Contact' } },
  { key: 'DomainRouting', text: 'Theo Lĩnh vực / Chuyên môn / Công nghệ', data: { iconName: 'BulletedList' } },
  { key: 'Region', text: 'Theo khu vực địa lý', data: { iconName: 'Globe' } },
  { key: 'SLA', text: 'Theo cam kết SLA', data: { iconName: 'Clock' } },
  { key: 'Severity', text: 'Theo mức độ sự cố', data: { iconName: 'Warning' } },
  { key: 'divider_1', text: '-', itemType: DropdownMenuItemType.Divider },
  { key: 'Default', text: 'Quy tắc mặc định (Dự phòng)', data: { iconName: 'ShieldAlert' } },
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
  dropdownItemsWrapper: {
    maxHeight: '280px',
    overflowY: 'auto',
    overflowX: 'hidden',
    scrollbarWidth: 'thin',
    scrollbarColor: '#cbd5e1 transparent',
    selectors: {
      '::-webkit-scrollbar': {
        width: '5px',
        height: '5px',
      },
      '::-webkit-scrollbar-button': {
        display: 'none',
        width: 0,
        height: 0,
      },
      '::-webkit-scrollbar-track': {
        background: 'transparent',
        borderRadius: '4px',
      },
      '::-webkit-scrollbar-thumb': {
        background: '#cbd5e1',
        borderRadius: '4px',
        transition: 'background 0.2s ease',
      },
      '::-webkit-scrollbar-thumb:hover': {
        background: '#0078d4',
      },
    },
  },
  dropdownItems: {
    overflowY: 'visible',
    overflowX: 'hidden',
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

const SCOPE_ICON_MAP: Record<ScopeType, string> = {
  Project: 'ProjectCollection',
  Customer: 'Contact',
  Technology: 'Code',
  Specialization: 'DependencyAdd',
  Domain: 'BulletedList',
  DomainRouting: 'BulletedList',
  Region: 'Globe',
  SLA: 'Clock',
  Severity: 'Warning',
  Default: 'ShieldAlert',
};

const FORM_COMBO_BOX_STYLES: Partial<IComboBoxStyles> = {
  root: {
    borderRadius: '6px',
    border: '1px solid #d1d5db',
    height: '36px',
    backgroundColor: '#ffffff',
    boxShadow: '0 1px 2px rgba(0, 0, 0, 0.03)',
    transition: 'all 0.15s ease-in-out',
    selectors: {
      ':hover': {
        borderColor: '#0078d4',
        backgroundColor: '#f8fafc',
      },
      ':focus-within': {
        borderColor: '#0078d4',
        boxShadow: '0 0 0 2px rgba(0, 120, 212, 0.15)',
      },
    },
  },
  input: {
    height: '34px',
    fontSize: '13px',
    color: '#374151',
    backgroundColor: 'transparent',
  },
  callout: {
    borderRadius: '8px',
    boxShadow: '0 4px 20px rgba(0, 0, 0, 0.12)',
    border: '1px solid #e2e8f0',
  },
  optionsContainerWrapper: {
    maxHeight: '280px',
    overflowY: 'auto',
    overflowX: 'hidden',
    scrollbarWidth: 'thin',
    scrollbarColor: '#cbd5e1 transparent',
    selectors: {
      '::-webkit-scrollbar': {
        width: '5px',
        height: '5px',
      },
      '::-webkit-scrollbar-button': {
        display: 'none',
        width: 0,
        height: 0,
      },
      '::-webkit-scrollbar-track': {
        background: 'transparent',
        borderRadius: '4px',
      },
      '::-webkit-scrollbar-thumb': {
        background: '#cbd5e1',
        borderRadius: '4px',
        transition: 'background 0.2s ease',
      },
      '::-webkit-scrollbar-thumb:hover': {
        background: '#0078d4',
      },
    },
  },
  optionsContainer: {
    overflowY: 'visible',
    overflowX: 'hidden',
  },
};

const PLACEHOLDER_BY_SCOPE: Record<ScopeType, string> = {
  Project: 'Ví dụ: PRJ-01, PRJ-EVN...',
  Customer: 'Ví dụ: CUST-VNPT, CUST-MB...',
  Technology: 'Chọn công nghệ từ danh mục ADM',
  Specialization: 'Chọn chuyên môn từ danh mục ADM',
  Domain: 'Chọn lĩnh vực từ danh mục ADM',
  DomainRouting: 'Chọn Lĩnh vực, Chuyên môn và Công nghệ từ danh mục ADM',
  Region: 'Ví dụ: NORTH, CENTRAL, SOUTH, ALL...',
  SLA: 'Ví dụ: SLA-247, SLA-BASIC...',
  Severity: 'Ví dụ: SEV1, SEV2, CRITICAL...',
  Default: 'Quy tắc mặc định không cần nhập giá trị',
};

const suggestTaxonomyPriority = (specializationKey: string, technologyKey: string): number => {
  if (technologyKey) return ROUTING_PRIORITY_SUGGESTIONS.Technology;
  if (specializationKey) return ROUTING_PRIORITY_SUGGESTIONS.Specialization;
  return ROUTING_PRIORITY_SUGGESTIONS.DomainRouting;
};

export const TeamScopeFormDialog: React.FC<ITeamScopeFormDialogProps> = ({
  isOpen,
  teamId,
  teamCode,
  initialScope,
  referenceService,
  onDismiss,
  onSave,
}) => {
  const [scopeType, setScopeType] = React.useState<ScopeType>('Project');
  const [scopeValueKey, setScopeValueKey] = React.useState<string>('');
  const [scopeValueError, setScopeValueError] = React.useState<string | undefined>();
  const [domainKey, setDomainKey] = React.useState<string>('');
  const [specializationKey, setSpecializationKey] = React.useState<string>('');
  const [technologyKey, setTechnologyKey] = React.useState<string>('');
  const [taxonomyValidationError, setTaxonomyValidationError] = React.useState<string | undefined>();
  const [priorityInput, setPriorityInput] = React.useState<string>('10');
  const [priorityError, setPriorityError] = React.useState<string | undefined>();
  const priorityWasEditedRef = React.useRef<boolean>(false);
  const [isActive, setIsActive] = React.useState<boolean>(true);
  const [isSubmitting, setIsSubmitting] = React.useState<boolean>(false);
  const [saveError, setSaveError] = React.useState<string | undefined>();
  const scopeValueComboBoxRef = React.useRef<IComboBox>(null);
  const openGenerationRef = React.useRef<number>(0);
  const hydratedScopeIdRef = React.useRef<string | undefined>(undefined);

  const toast = useToast();

  const { options, taxonomy, isLoading, error: fetchError, reload } = useTeamScopeReferenceData(scopeType, referenceService);
  const isTechnicalMode = scopeType === 'DomainRouting';

  React.useEffect(() => {
    if (!isOpen) return;
    setPriorityError(undefined);
    setScopeValueError(undefined);
    setTaxonomyValidationError(undefined);
    setSaveError(undefined);
    setIsSubmitting(false);
    // Every open (including reopening the same record id) starts a new
    // generation so a late result from a previous session is never applied.
    openGenerationRef.current += 1;

    if (initialScope) {
      priorityWasEditedRef.current = true;
      setPriorityInput(String(initialScope.priority));
      setIsActive(initialScope.isActive);
      setDomainKey('');
      setSpecializationKey('');
      setTechnologyKey('');
      if (TeamScopeTaxonomyPolicy.isTechnical(initialScope.scopeType)) {
        setScopeType('DomainRouting');
        setScopeValueKey('');
        hydratedScopeIdRef.current = undefined;
      } else {
        setScopeType(initialScope.scopeType);
        setScopeValueKey(initialScope.scopeValueKey || '');
      }
    } else {
      setScopeType('Project');
      setScopeValueKey('');
      setDomainKey('');
      setSpecializationKey('');
      setTechnologyKey('');
      priorityWasEditedRef.current = false;
      setPriorityInput(String(ROUTING_PRIORITY_SUGGESTIONS.Project));
      setIsActive(true);
      hydratedScopeIdRef.current = undefined;
    }
  }, [isOpen, initialScope, teamId]);

  // Restores the full Domain/Specialization/Technology chain for an existing
  // technical record only after the taxonomy is ready, and only once per
  // record so a slow fetch never re-applies stale values.
  React.useEffect(() => {
    if (!isOpen || !initialScope || !taxonomy) return;
    if (!TeamScopeTaxonomyPolicy.isTechnical(initialScope.scopeType)) return;
    if (hydratedScopeIdRef.current === initialScope.id) return;

    try {
      const selection = TeamScopeTaxonomyPolicy.hydrateSelection(initialScope, taxonomy);
      setDomainKey(selection.domainKey);
      setSpecializationKey(selection.specializationKey);
      setTechnologyKey(selection.technologyKey);
      setTaxonomyValidationError(undefined);
      // Only lock on success; a failed hydration retries automatically the
      // next time a fresh taxonomy snapshot arrives (e.g. after Tải lại).
      hydratedScopeIdRef.current = initialScope.id;
    } catch (err) {
      setDomainKey('');
      setSpecializationKey('');
      setTechnologyKey('');
      setTaxonomyValidationError(err instanceof Error ? err.message : String(err));
    }
  }, [isOpen, initialScope, taxonomy]);

  const handleDomainChange = (key: string) => {
    setDomainKey(key);
    setSpecializationKey('');
    setTechnologyKey('');
    setTaxonomyValidationError(undefined);
    setSaveError(undefined);
    if (!priorityWasEditedRef.current) {
      setPriorityInput(String(suggestTaxonomyPriority('', '')));
    }
  };

  const handleSpecializationChange = (key: string) => {
    setSpecializationKey(key);
    setTechnologyKey('');
    setTaxonomyValidationError(undefined);
    setSaveError(undefined);
    if (!priorityWasEditedRef.current) {
      setPriorityInput(String(suggestTaxonomyPriority(key, '')));
    }
  };

  const handleTechnologyChange = (key: string) => {
    setTechnologyKey(key);
    setTaxonomyValidationError(undefined);
    setSaveError(undefined);
    if (!priorityWasEditedRef.current) {
      setPriorityInput(String(suggestTaxonomyPriority(specializationKey, key)));
    }
  };

  const handleSave = async () => {
    if (isSubmitting) return;
    const savingGeneration = openGenerationRef.current;
    setSaveError(undefined);

    const parsedPriority = Number(priorityInput);
    const nextPriorityError = RoutingPriorityPolicy.getError(parsedPriority);
    const errors: string[] = [];

    if (nextPriorityError) {
      setPriorityError(nextPriorityError);
      errors.push(nextPriorityError);
    } else {
      setPriorityError(undefined);
    }

    let resolvedTaxonomy: { scopeType: ScopeType; scopeValueKey: string } | undefined;

    if (isTechnicalMode) {
      setScopeValueError(undefined);
      if (isLoading) {
        const msg = 'Danh mục đang tải. Vui lòng đợi trước khi lưu.';
        setTaxonomyValidationError(msg);
        errors.push(msg);
      } else if (fetchError) {
        const msg = 'Không thể tải danh mục. Vui lòng thử lại trước khi lưu.';
        setTaxonomyValidationError(msg);
        errors.push(msg);
      } else if (!taxonomy || taxonomy.domains.length === 0) {
        const msg = 'Danh mục Lĩnh vực/Chuyên môn/Công nghệ đang trống. Vui lòng bổ sung danh mục trước khi lưu.';
        setTaxonomyValidationError(msg);
        errors.push(msg);
      } else {
        try {
          resolvedTaxonomy = TeamScopeTaxonomyPolicy.resolveSelection({ domainKey, specializationKey, technologyKey }, taxonomy);
          setTaxonomyValidationError(undefined);
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          setTaxonomyValidationError(msg);
          errors.push(msg);
        }
      }
    } else {
      setTaxonomyValidationError(undefined);
      if (scopeType !== 'Default' && (isLoading || fetchError)) {
        const msg = 'Danh mục đang tải hoặc lỗi. Vui lòng thử lại trước khi lưu.';
        setScopeValueError(msg);
        errors.push(msg);
      } else if (scopeType !== 'Default' && !scopeValueKey.trim()) {
        const msg = 'Vui lòng nhập Mã giá trị cho loại phạm vi đã chọn.';
        setScopeValueError(msg);
        errors.push(msg);
      } else {
        setScopeValueError(undefined);
      }
    }

    if (errors.length > 0) {
      setSaveError(errors.length > 1
        ? `Vui lòng sửa ${errors.length} lỗi: ${errors.join(' ')}`
        : errors[0]);
      return;
    }

    try {
      setIsSubmitting(true);
      await onSave({
        id: initialScope?.id,
        teamId,
        teamCode,
        scopeType: resolvedTaxonomy ? resolvedTaxonomy.scopeType : scopeType,
        scopeValueKey: scopeType === 'Default'
          ? undefined
          : resolvedTaxonomy
            ? resolvedTaxonomy.scopeValueKey
            : scopeValueKey.trim(),
        priority: parsedPriority,
        isActive,
      });
    } catch (err) {
      if (openGenerationRef.current !== savingGeneration) return;
      const msg = toSupportDataAccessMessage(err, 'Không thể lưu phạm vi nhóm hỗ trợ.', 'Nhóm và năng lực');
      setSaveError(msg);
      toast.error(msg, { title: 'Lỗi' });
    } finally {
      if (openGenerationRef.current === savingGeneration) setIsSubmitting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={() => { if (!isSubmitting) onDismiss(); }}
      title={initialScope ? 'Chỉnh sửa quy tắc phạm vi' : 'Thêm quy tắc phạm vi mới'}
      headerIcon="Filter"
      size="medium"
      closeOnOverlayClick={!isSubmitting}
      closeOnEscape={!isSubmitting}
      showCloseButton={!isSubmitting}
      footer={
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', width: '100%' }}>
          <ModalSecondaryButton onClick={onDismiss} disabled={isSubmitting}>
            Hủy bỏ
          </ModalSecondaryButton>
          <ModalPrimaryButton
            loading={isSubmitting}
            disabled={
              isSubmitting ||
              (scopeType !== 'Default' && (isLoading || Boolean(fetchError))) ||
              (isTechnicalMode && (Boolean(taxonomyValidationError) || !taxonomy?.domains.length))
            }
            onClick={handleSave}
          >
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

        {saveError && (
          <MessageBar messageBarType={MessageBarType.error} aria-label="Lỗi lưu quy tắc phạm vi">
            {saveError}
          </MessageBar>
        )}

        <Dropdown
          aria-label="Loại phạm vi"
          label="Loại phạm vi"
          required
          disabled={isSubmitting}
          selectedKey={scopeType}
          options={SCOPE_TYPE_OPTIONS}
          styles={FORM_DROPDOWN_STYLES}
          calloutProps={{
            className: 'custom-scrollbar',
            directionalHintFixed: true,
            styles: {
              calloutMain: {
                overflow: 'hidden',
              },
            },
          }}
          onRenderOption={(option) => {
            if (!option || option.itemType === DropdownMenuItemType.Divider) {
              return null;
            }
            const iconName = option.data?.iconName;
            const isDefault = option.key === 'Default';
            return (
              <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }} style={{ width: '100%', padding: '2px 0' }}>
                {iconName && (
                  <Icon
                    iconName={iconName}
                    style={{ fontSize: 14, color: isDefault ? '#0284c7' : '#0078d4' }}
                  />
                )}
                <span style={{ fontWeight: isDefault ? 600 : 400, color: isDefault ? '#0284c7' : 'inherit' }}>
                  {option.text}
                </span>
              </Stack>
            );
          }}
          onRenderTitle={(options) => {
            const option = options?.[0];
            if (!option) return null;
            const iconName = option.data?.iconName;
            return (
              <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }}>
                {iconName && <Icon iconName={iconName} style={{ fontSize: 14, color: '#0078d4' }} />}
                <span>{option.text}</span>
              </Stack>
            );
          }}
          onChange={(_, option) => {
            if (option) {
              const newType = option.key as ScopeType;
              setScopeType(newType);
              setScopeValueError(undefined);
              setTaxonomyValidationError(undefined);
              if (!priorityWasEditedRef.current) {
                setPriorityInput(String(ROUTING_PRIORITY_SUGGESTIONS[newType]));
              }
              if (newType === 'Default' || newType === 'DomainRouting') {
                setScopeValueKey('');
              }
              setDomainKey('');
              setSpecializationKey('');
              setTechnologyKey('');
            }
          }}
        />

        {scopeType === 'DomainRouting' ? (
          <TeamScopeTaxonomyFields
            taxonomy={taxonomy}
            isLoading={isLoading}
            error={fetchError}
            onReload={reload}
            domainKey={domainKey}
            specializationKey={specializationKey}
            technologyKey={technologyKey}
            validationError={taxonomyValidationError}
            disabled={isSubmitting}
            comboBoxStyles={FORM_COMBO_BOX_STYLES}
            onDomainChange={handleDomainChange}
            onSpecializationChange={handleSpecializationChange}
            onTechnologyChange={handleTechnologyChange}
          />
        ) : scopeType !== 'Default' ? (
          <div>
            <ComboBox
              aria-label="Mã giá trị phạm vi"
              label="Mã giá trị"
              required
              componentRef={scopeValueComboBoxRef}
              allowFreeform
              autoComplete="on"
              options={options}
              useComboBoxAsMenuWidth={true}
              calloutProps={{
                className: 'custom-scrollbar',
                directionalHintFixed: true,
                styles: {
                  calloutMain: {
                    overflow: 'hidden',
                  },
                },
              }}
              styles={FORM_COMBO_BOX_STYLES}
              selectedKey={scopeValueKey || undefined}
              errorMessage={scopeValueError}
              placeholder={isLoading ? "Đang tải dữ liệu..." : PLACEHOLDER_BY_SCOPE[scopeType]}
              disabled={isSubmitting || isLoading || !!fetchError}
              onClick={() => {
                if (!isLoading && !fetchError) {
                  scopeValueComboBoxRef.current?.focus(true);
                }
              }}
              onChange={(_, option, _index, value) => {
                const nextValue = option ? String(option.key) : (value || '');
                setScopeValueKey(nextValue);
                if (scopeValueError) setScopeValueError(undefined);
              }}
              onRenderLabel={() => (
                <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 8 }}>
                  <span>Mã giá trị</span>
                  <span style={{ color: "#d14343" }}>*</span>
                  {isLoading && <Spinner size={SpinnerSize.small} />}
                </Stack>
              )}
              onRenderOption={(option) => {
                if (!option) return null;
                const { code, name } = option.data || { code: option.text, name: '' };
                const iconName = SCOPE_ICON_MAP[scopeType];

                return (
                  <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 10 }} style={{ padding: '6px 0', width: '100%' }}>
                    {iconName && (
                      <Icon
                        iconName={iconName}
                        style={{ fontSize: 14, color: '#0078d4', flexShrink: 0 }}
                      />
                    )}
                    <Stack tokens={{ childrenGap: 1 }} style={{ flexGrow: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 600, fontSize: '13px', color: '#0f172a', lineHeight: '18px' }}>
                        {code}
                      </div>
                      {name && name !== code && (
                        <div style={{ 
                          fontSize: '11.5px', 
                          color: '#64748b', 
                          lineHeight: '15px',
                          whiteSpace: 'nowrap', 
                          overflow: 'hidden', 
                          textOverflow: 'ellipsis',
                          maxWidth: '100%' 
                        }}>
                          {name}
                        </div>
                      )}
                    </Stack>
                  </Stack>
                );
              }}
            />
            {fetchError && (
              <MessageBar messageBarType={MessageBarType.error} style={{ marginTop: '8px' }}>
                Không thể tải danh mục. Vui lòng thử lại.
                <DefaultButton text="Tải lại" onClick={reload} styles={{ root: { marginLeft: 8 } }} />
              </MessageBar>
            )}
            {!fetchError && (
              <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 4 }} style={{ marginTop: '4px' }}>
                <Icon iconName="Lightbulb" style={{ fontSize: 12, color: '#d97706' }} />
                <span style={{ fontSize: '11px', color: '#64748b' }}>
                  Chọn mã định danh tương ứng từ dữ liệu danh mục gốc.
                </span>
              </Stack>
            )}
          </div>
        ) : (
          <Stack horizontal verticalAlign="start" tokens={{ childrenGap: 8 }} style={{ background: '#f1f5f9', padding: '10px 12px', borderRadius: '6px', fontSize: '12px', color: '#475569' }}>
            <Icon iconName="Info" style={{ fontSize: 14, color: '#0284c7', marginTop: '2px' }} />
            <div>
              <strong>Quy tắc mặc định:</strong> Tự động áp dụng cho mọi Ticket khi không khớp bất kỳ phạm vi cụ thể nào. Không cần nhập mã giá trị.
            </div>
          </Stack>
        )}

        <div>
          <TextField
            aria-label="Độ ưu tiên"
            label="Độ ưu tiên"
            type="number"
            required
            value={priorityInput}
            min={1}
            max={999}
            step={1}
            disabled={isSubmitting}
            errorMessage={priorityError}
            styles={FORM_TEXT_FIELD_STYLES}
            onChange={(_, val) => {
              priorityWasEditedRef.current = true;
              setPriorityInput(val || '');
              setPriorityError(undefined);
            }}
          />
          <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 4 }} style={{ marginTop: '4px' }}>
            <Icon iconName="Lightbulb" style={{ fontSize: 12, color: '#d97706' }} />
            <span style={{ fontSize: '11px', color: '#64748b' }}>
              Số nhỏ hơn có ưu tiên cao hơn. Giá trị này có thể ghi đè thứ tự mặc định của loại phạm vi.
            </span>
          </Stack>
        </div>

        <div style={{ borderTop: '1px dashed #e2e8f0', paddingTop: '12px' }}>
          <Toggle
            aria-label="Trạng thái kích hoạt"
            label="Trạng thái kích hoạt"
            inlineLabel
            onText="Kích hoạt"
            offText="Tắt"
            checked={isActive}
            disabled={isSubmitting}
            onChange={(_, checked) => setIsActive(!!checked)}
          />
        </div>
      </Stack>
    </Modal>
  );
};

export default TeamScopeFormDialog;

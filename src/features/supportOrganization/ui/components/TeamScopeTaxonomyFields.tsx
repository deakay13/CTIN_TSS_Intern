import * as React from 'react';
import {
  ComboBox,
  IComboBox,
  ICalloutProps,
  IComboBoxOption,
  IComboBoxStyles,
  DefaultButton,
  Icon,
  MessageBar,
  MessageBarType,
  Spinner,
  SpinnerSize,
  Stack,
} from '@fluentui/react';
import type { ITeamScopeTaxonomySnapshot } from '../../domain/models/TeamScopeReference';

const UNRESTRICTED_OPTION_KEY = '';
const UNRESTRICTED_OPTION_TEXT = 'Không giới hạn';

const SCOPE_ICON_MAP = {
  Domain: 'BulletedList',
  Specialization: 'DependencyAdd',
  Technology: 'Code',
} as const;

const TAXONOMY_CALLOUT_PROPS: ICalloutProps = {
  className: 'custom-scrollbar',
  directionalHintFixed: true,
  styles: {
    calloutMain: {
      overflow: 'hidden',
    },
  },
};

const renderTaxonomyOption = (option?: IComboBoxOption): JSX.Element | null => {
  if (!option) return null;

  const isUnrestricted = !option.key || option.key === UNRESTRICTED_OPTION_KEY;
  const { code, name, iconName } = (option.data || {}) as {
    code?: string;
    name?: string;
    iconName?: string;
  };

  const effectiveIcon = isUnrestricted ? (iconName || 'ClearFilter') : iconName;
  const iconColor = isUnrestricted ? '#64748b' : '#0078d4';
  const displayCode = isUnrestricted ? UNRESTRICTED_OPTION_TEXT : (code || option.text);
  const displayName = isUnrestricted ? '' : (name || '');

  return (
    <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 10 }} style={{ padding: '6px 0', width: '100%' }}>
      {effectiveIcon && (
        <Icon
          iconName={effectiveIcon}
          style={{ fontSize: 14, color: iconColor, flexShrink: 0 }}
        />
      )}
      <Stack tokens={{ childrenGap: 1 }} style={{ flexGrow: 1, minWidth: 0 }}>
        <div style={{ 
          fontWeight: 600, 
          fontSize: '13px', 
          color: '#0f172a', 
          lineHeight: '18px',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          maxWidth: '100%',
        }}>
          {displayCode}
        </div>
        {displayName && displayName !== displayCode && (
          <div style={{ 
            fontSize: '11.5px', 
            color: '#64748b', 
            lineHeight: '15px',
            whiteSpace: 'nowrap', 
            overflow: 'hidden', 
            textOverflow: 'ellipsis',
            maxWidth: '100%' 
          }}>
            {displayName}
          </div>
        )}
      </Stack>
    </Stack>
  );
};

export interface ITeamScopeTaxonomyFieldsProps {
  taxonomy?: ITeamScopeTaxonomySnapshot;
  isLoading: boolean;
  error?: Error;
  onReload: () => void;
  domainKey: string;
  specializationKey: string;
  technologyKey: string;
  validationError?: string;
  disabled?: boolean;
  comboBoxStyles?: Partial<IComboBoxStyles>;
  onDomainChange: (key: string) => void;
  onSpecializationChange: (key: string) => void;
  onTechnologyChange: (key: string) => void;
}

/** Render-only cascading Domain/Specialization/Technology selection; all business rules live in TeamScopeTaxonomyPolicy. */
export const TeamScopeTaxonomyFields: React.FC<ITeamScopeTaxonomyFieldsProps> = ({
  taxonomy,
  isLoading,
  error,
  onReload,
  domainKey,
  specializationKey,
  technologyKey,
  validationError,
  disabled,
  comboBoxStyles,
  onDomainChange,
  onSpecializationChange,
  onTechnologyChange,
}) => {
  const domainComboBoxRef = React.useRef<IComboBox>(null);
  const specializationComboBoxRef = React.useRef<IComboBox>(null);
  const technologyComboBoxRef = React.useRef<IComboBox>(null);

  if (error) {
    return (
      <MessageBar messageBarType={MessageBarType.error}>
        Không thể tải danh mục Lĩnh vực/Chuyên môn/Công nghệ. Vui lòng thử lại.
        <DefaultButton text="Tải lại" onClick={onReload} styles={{ root: { marginLeft: 8 } }} />
      </MessageBar>
    );
  }

  if (!isLoading && (!taxonomy || taxonomy.domains.length === 0)) {
    return (
      <MessageBar messageBarType={MessageBarType.warning}>
        Danh mục Lĩnh vực/Chuyên môn/Công nghệ đang trống. Vui lòng bổ sung danh mục ADM trước khi lưu quy tắc này.
        <DefaultButton text="Tải lại" onClick={onReload} styles={{ root: { marginLeft: 8 } }} />
      </MessageBar>
    );
  }

  const domainOptions: IComboBoxOption[] = (taxonomy?.domains || []).map((item) => ({
    key: item.key,
    text: item.text,
    data: {
      code: item.key,
      name: item.text,
      iconName: SCOPE_ICON_MAP.Domain,
    },
  }));

  const selectedDomain = taxonomy?.domains.find((item) => item.key === domainKey);
  const specializationOptions: IComboBoxOption[] = [
    {
      key: UNRESTRICTED_OPTION_KEY,
      text: UNRESTRICTED_OPTION_TEXT,
      data: {
        code: UNRESTRICTED_OPTION_TEXT,
        name: '',
        iconName: 'ClearFilter',
      },
    },
    ...(taxonomy?.specializations || [])
      .filter((item) => !selectedDomain || item.domainId === selectedDomain.id)
      .map((item) => ({
        key: item.key,
        text: item.text,
        data: {
          code: item.key,
          name: item.text,
          iconName: SCOPE_ICON_MAP.Specialization,
        },
      })),
  ];

  const selectedSpecialization = taxonomy?.specializations.find((item) => item.key === specializationKey);
  const technologyOptions: IComboBoxOption[] = [
    {
      key: UNRESTRICTED_OPTION_KEY,
      text: UNRESTRICTED_OPTION_TEXT,
      data: {
        code: UNRESTRICTED_OPTION_TEXT,
        name: '',
        iconName: 'ClearFilter',
      },
    },
    ...(taxonomy?.technologies || [])
      .filter((item) => !selectedSpecialization || item.specializationId === selectedSpecialization.id)
      .map((item) => ({
        key: item.key,
        text: item.text,
        data: {
          code: item.key,
          name: item.text,
          iconName: SCOPE_ICON_MAP.Technology,
        },
      })),
  ];

  return (
    <Stack tokens={{ childrenGap: 12 }}>
      {isLoading && <Spinner size={SpinnerSize.small} label="Đang tải danh mục..." />}
      <ComboBox
        aria-label="Lĩnh vực"
        label="Lĩnh vực"
        required
        componentRef={domainComboBoxRef}
        allowFreeform={false}
        autoComplete="on"
        options={domainOptions}
        useComboBoxAsMenuWidth={true}
        calloutProps={TAXONOMY_CALLOUT_PROPS}
        selectedKey={domainKey || undefined}
        placeholder={isLoading ? 'Đang tải dữ liệu...' : 'Chọn Lĩnh vực từ danh mục ADM'}
        disabled={disabled || isLoading}
        styles={comboBoxStyles}
        errorMessage={!domainKey ? validationError : undefined}
        onClick={() => {
          if (!disabled && !isLoading) {
            domainComboBoxRef.current?.focus(true);
          }
        }}
        onChange={(_, option) => onDomainChange(option ? String(option.key) : '')}
        onRenderOption={renderTaxonomyOption}
      />
      <ComboBox
        aria-label="Chuyên môn"
        label="Chuyên môn (tùy chọn)"
        componentRef={specializationComboBoxRef}
        allowFreeform={false}
        autoComplete="on"
        options={specializationOptions}
        useComboBoxAsMenuWidth={true}
        calloutProps={TAXONOMY_CALLOUT_PROPS}
        selectedKey={specializationKey || UNRESTRICTED_OPTION_KEY}
        placeholder={UNRESTRICTED_OPTION_TEXT}
        disabled={disabled || isLoading || !domainKey}
        styles={comboBoxStyles}
        onClick={() => {
          if (!disabled && !isLoading && !!domainKey) {
            specializationComboBoxRef.current?.focus(true);
          }
        }}
        onChange={(_, option) => onSpecializationChange(option ? String(option.key) : '')}
        onRenderOption={renderTaxonomyOption}
      />
      <ComboBox
        aria-label="Công nghệ"
        label="Công nghệ (tùy chọn)"
        componentRef={technologyComboBoxRef}
        allowFreeform={false}
        autoComplete="on"
        options={technologyOptions}
        useComboBoxAsMenuWidth={true}
        calloutProps={TAXONOMY_CALLOUT_PROPS}
        selectedKey={technologyKey || UNRESTRICTED_OPTION_KEY}
        placeholder={UNRESTRICTED_OPTION_TEXT}
        disabled={disabled || isLoading || !specializationKey}
        styles={comboBoxStyles}
        onClick={() => {
          if (!disabled && !isLoading && !!specializationKey) {
            technologyComboBoxRef.current?.focus(true);
          }
        }}
        onChange={(_, option) => onTechnologyChange(option ? String(option.key) : '')}
        onRenderOption={renderTaxonomyOption}
      />
      <Stack horizontal verticalAlign="start" tokens={{ childrenGap: 6 }} style={{ fontSize: '11px', color: '#64748b' }}>
        <Icon iconName="Lightbulb" style={{ fontSize: 12, color: '#d97706', marginTop: '2px' }} />
        <span>
          Quy tắc chỉ ưu tiên các nhóm đang có nhân sự đủ năng lực. Để trống Chuyên môn/Công nghệ nghĩa là phạm vi rộng hơn, không phải năng lực chưa khai báo.
        </span>
      </Stack>
      {validationError && (
        <MessageBar messageBarType={MessageBarType.error}>{validationError}</MessageBar>
      )}
    </Stack>
  );
};

export default TeamScopeTaxonomyFields;

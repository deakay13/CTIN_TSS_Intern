import * as React from 'react';
import {
  ChoiceGroup,
  DefaultButton,
  DetailsList,
  DetailsListLayoutMode,
  Dropdown,
  DropdownMenuItemType,
  Icon,
  IconButton,
  IChoiceGroupOption,
  IColumn,
  IDropdownOption,
  MessageBar,
  MessageBarType,
  Panel,
  PanelType,
  PrimaryButton,
  SelectionMode,
  Spinner,
  SpinnerSize,
  Stack,
  TextField,
} from '@fluentui/react';
import {
  MANUAL_ROUTING_PRESET_KEY,
  ManualRoutingScopeType,
  RoutingSimulationMode,
  RoutingSimulatorViewModel,
} from '../viewModels/RoutingSimulatorViewModel';
import { ITeamMatchScore, ITicketRoutingContext } from '../../domain/models/RoutingContext';
import { ITeamScope, ScopeType, SCOPE_TYPE_LABELS } from '../../domain/models/TeamScope';
import { ROUTING_SCOPE_WEIGHTS, TEAM_REGIONS } from '../../constants';

export interface IRoutingSimulatorPanelProps {
  isOpen: boolean;
  onDismiss: () => void;
  viewModel: RoutingSimulatorViewModel;
}

const REGION_OPTIONS: IDropdownOption[] = [
  { key: '', text: 'Chưa chọn' },
  { key: TEAM_REGIONS.NORTH, text: 'Miền Bắc' },
  { key: TEAM_REGIONS.CENTRAL, text: 'Miền Trung' },
  { key: TEAM_REGIONS.SOUTH, text: 'Miền Nam' },
  { key: TEAM_REGIONS.ALL, text: 'Toàn quốc' },
];

const MANUAL_SCOPE_OPTIONS: IDropdownOption[] = [
  { key: 'Project', text: 'Dự án' },
  { key: 'Customer', text: 'Khách hàng' },
  { key: 'Technology', text: 'Công nghệ' },
  { key: 'Specialization', text: 'Chuyên môn' },
  { key: 'Domain', text: 'Lĩnh vực' },
  { key: 'Region', text: 'Khu vực' },
  { key: 'SLA', text: 'Cam kết dịch vụ' },
  { key: 'Severity', text: 'Mức độ sự cố' },
];

const MODE_OPTIONS: IChoiceGroupOption[] = [
  {
    key: 'singleScope',
    text: 'Kiểm tra theo quy tắc đã cấu hình',
    ariaLabel: 'Kiểm tra theo quy tắc đã cấu hình',
  },
  {
    key: 'fullContext',
    text: 'Ngữ cảnh Ticket đầy đủ',
    ariaLabel: 'Ngữ cảnh Ticket đầy đủ',
  },
];

const CONTEXT_LABELS: Array<{ key: keyof ITicketRoutingContext; label: string }> = [
  { key: 'projectKey', label: 'Mã dự án' },
  { key: 'customerKey', label: 'Mã khách hàng' },
  { key: 'technologyKey', label: 'Công nghệ' },
  { key: 'domainKey', label: 'Lĩnh vực' },
  { key: 'specializationKey', label: 'Chuyên môn' },
  { key: 'region', label: 'Khu vực' },
  { key: 'slaKey', label: 'Mức cam kết dịch vụ' },
  { key: 'severity', label: 'Mức độ sự cố' },
];

const PRIMARY_BUTTON_STYLES = {
  root: {
    borderRadius: '6px',
    minHeight: '44px',
    fontSize: '13px',
    fontWeight: '600' as const,
    boxShadow: '0 2px 4px rgba(0, 120, 212, 0.2)',
  },
};

const SECONDARY_BUTTON_STYLES = {
  root: {
    borderRadius: '6px',
    minHeight: '44px',
    fontSize: '13px',
    borderColor: '#94a3b8',
    color: '#334155',
    fontWeight: '600' as const,
  },
};

const FORM_TEXT_FIELD_STYLES = {
  fieldGroup: {
    borderRadius: '6px',
    border: '1px solid #cbd5e1',
    minHeight: '40px',
    selectors: {
      ':focus-within': {
        borderColor: '#0078d4',
        boxShadow: '0 0 0 2px rgba(0, 120, 212, 0.15)',
      },
    },
  },
  label: { fontSize: '13px', fontWeight: '600' as const, color: '#334155' },
};

const FORM_DROPDOWN_STYLES = {
  title: {
    borderRadius: '6px',
    border: '1px solid #cbd5e1',
    minHeight: '40px',
    lineHeight: '38px',
  },
  label: { fontSize: '13px', fontWeight: '600' as const, color: '#334155' },
};

const BADGE_STYLE: React.CSSProperties = {
  display: 'inline-block',
  borderRadius: '999px',
  backgroundColor: '#e0f2fe',
  color: '#075985',
  padding: '3px 8px',
  fontSize: '12px',
  fontWeight: 600,
};

const scopeValuePlaceholderByType: Record<ManualRoutingScopeType, string> = {
  Project: 'Ví dụ: PRJ01',
  Customer: 'Ví dụ: CUST-EVN',
  Technology: 'Chọn công nghệ đang hoạt động',
  Specialization: 'Chọn chuyên môn đang hoạt động',
  Domain: 'Chọn lĩnh vực đang hoạt động',
  DomainRouting: 'Chọn lĩnh vực đang hoạt động',
  Region: 'Chọn khu vực',
  SLA: 'Ví dụ: SLA-24H',
  Severity: 'Ví dụ: High',
};

const getPresetOptions = (viewModel: RoutingSimulatorViewModel): IDropdownOption[] => {
  const systemPresets = viewModel.presets.filter(
    preset => preset.kind === 'defaultFallback' || preset.kind === 'noMatch'
  );
  const scopePresets = viewModel.presets.filter(preset => preset.kind === 'scope');
  const manualPreset = viewModel.presets.find(preset => preset.key === MANUAL_ROUTING_PRESET_KEY);

  const options: IDropdownOption[] = [
    { key: 'preset-system-header', text: 'Kịch bản hệ thống', itemType: DropdownMenuItemType.Header },
    ...systemPresets.map(preset => ({ key: preset.key, text: preset.text })),
  ];

  if (scopePresets.length) {
    options.push(
      { key: 'preset-scope-divider', text: '', itemType: DropdownMenuItemType.Divider },
      { key: 'preset-scope-header', text: 'Quy tắc cụ thể đang hoạt động', itemType: DropdownMenuItemType.Header },
      ...scopePresets.map(preset => ({ key: preset.key, text: preset.text }))
    );
  }

  if (manualPreset) {
    options.push(
      { key: 'preset-manual-divider', text: '', itemType: DropdownMenuItemType.Divider },
      { key: manualPreset.key, text: manualPreset.text }
    );
  }

  return options;
};

const getContextEntries = (context: ITicketRoutingContext): Array<{ label: string; value: string }> =>
  CONTEXT_LABELS
    .map(field => ({ label: field.label, value: context[field.key] || '' }))
    .filter(field => Boolean(field.value));

const formatMatchedScope = (scope: ITeamScope): string => {
  const value = scope.scopeType === 'Default' ? 'Dự phòng' : scope.scopeValueKey || 'Chưa có mã';
  const points = scope.scopeType === 'Default' ? 0 : ROUTING_SCOPE_WEIGHTS[scope.scopeType] || 0;
  return `${SCOPE_TYPE_LABELS[scope.scopeType]}: ${value} · ${points} điểm · ưu tiên ${scope.priority}`;
};

const renderMatchExplanation = (item: ITeamMatchScore): React.ReactNode => {
  const capabilityReasons = item.matchReasons.filter((reason) =>
    reason.startsWith('Cần thành viên') || reason.startsWith('Có '),
  );
  if (item.matchedScopes.length) {
    return (
      <div>
        <ul style={{ margin: 0, paddingLeft: '16px', fontSize: '12px' }}>
          {item.matchedScopes.map((scope, index) => <li key={`${scope.id}-${index}`}>{formatMatchedScope(scope)}</li>)}
        </ul>
        {capabilityReasons.length > 0 && (
          <ul style={{ margin: '4px 0 0', paddingLeft: '16px', fontSize: '12px', color: '#075985' }}>
            {capabilityReasons.map((reason) => <li key={reason}>{reason}</li>)}
          </ul>
        )}
      </div>
    );
  }

  return <span style={{ fontSize: '12px' }}>{item.matchReasons.join('; ') || 'Chưa có quy tắc khớp'}</span>;
};

export const RoutingSimulatorPanel: React.FC<IRoutingSimulatorPanelProps> = ({
  isOpen,
  onDismiss,
  viewModel,
}) => {
  const [, forceUpdate] = React.useReducer((value: number) => value + 1, 0);
  const [isMaximized, setIsMaximized] = React.useState<boolean>(false);
  const [isMobile, setIsMobile] = React.useState<boolean>(() =>
    typeof window !== 'undefined' && window.innerWidth > 0 && window.innerWidth <= 768
  );

  React.useEffect(() => {
    const updateViewport = (): void => setIsMobile(window.innerWidth > 0 && window.innerWidth <= 768);
    window.addEventListener('resize', updateViewport);
    updateViewport();
    return () => window.removeEventListener('resize', updateViewport);
  }, []);

  React.useLayoutEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    viewModel.beginSimulationSession();
    let isDisposed = false;
    void (async () => {
      const loadPresets = viewModel.loadPresets();
      forceUpdate();
      await loadPresets;
      if (!isDisposed) {
        forceUpdate();
      }
    })();

    return () => { isDisposed = true; };
  }, [isOpen, viewModel]);

  const handleRunSimulation = async (): Promise<void> => {
    if (!viewModel.canRunSimulation) {
      return;
    }
    await viewModel.runSimulation();
    forceUpdate();
  };

  const handleReset = (): void => {
    viewModel.resetContext();
    forceUpdate();
  };

  const handleModeChange = (_event?: React.FormEvent<HTMLElement | HTMLInputElement>, option?: IChoiceGroupOption): void => {
    if (!option) {
      return;
    }
    viewModel.setSimulationMode(option.key as RoutingSimulationMode);
    forceUpdate();
  };

  const renderManualScopeInput = (): React.ReactNode => {
    if (!viewModel.isManualSingleScope) {
      return null;
    }

    if (viewModel.manualScopeType === 'Region') {
      return (
        <Dropdown
          label="Giá trị phạm vi"
          ariaLabel="Giá trị phạm vi"
          selectedKey={viewModel.manualScopeValue}
          options={REGION_OPTIONS}
          styles={FORM_DROPDOWN_STYLES}
          onChange={(_event, option) => {
            viewModel.setManualScopeValue(option?.key ? String(option.key) : '');
            forceUpdate();
          }}
        />
      );
    }

    if (viewModel.manualScopeType === 'Domain' || viewModel.manualScopeType === 'Technology' || viewModel.manualScopeType === 'Specialization') {
      return (
        <Dropdown
          label="Giá trị phạm vi"
          ariaLabel="Giá trị phạm vi"
          placeholder={viewModel.isReferenceLoading ? 'Đang tải danh mục...' : scopeValuePlaceholderByType[viewModel.manualScopeType]}
          selectedKey={viewModel.manualScopeValue || undefined}
          options={viewModel.getOptionsForManualScope(viewModel.manualScopeType).map((option) => ({ key: option.key, text: `${option.key} · ${option.text}` }))}
          disabled={viewModel.isReferenceLoading || Boolean(viewModel.referenceErrorMessage)}
          styles={FORM_DROPDOWN_STYLES}
          onChange={(_event, option) => {
            viewModel.setManualScopeValue(option?.key ? String(option.key) : '');
            forceUpdate();
          }}
        />
      );
    }

    return (
      <TextField
        label="Giá trị phạm vi"
        ariaLabel="Giá trị phạm vi"
        placeholder={scopeValuePlaceholderByType[viewModel.manualScopeType]}
        value={viewModel.manualScopeValue}
        styles={FORM_TEXT_FIELD_STYLES}
        onChange={(_event, value) => {
          viewModel.setManualScopeValue(value || '');
          forceUpdate();
        }}
      />
    );
  };

  const renderFullContextFields = (): React.ReactNode => (
    <Stack tokens={{ childrenGap: 10 }}>
      <span style={{ color: '#64748b', fontSize: '12px' }}>
        Khu vực, Lĩnh vực và Chuyên môn là bắt buộc; các thuộc tính còn lại dùng để xếp hạng bổ sung.
      </span>
      <TextField label="Mã dự án" placeholder="Ví dụ: PRJ01" value={viewModel.context.projectKey || ''} styles={FORM_TEXT_FIELD_STYLES} onChange={(_event, value) => { viewModel.setContext({ projectKey: value || undefined }); forceUpdate(); }} />
      <TextField label="Mã khách hàng" placeholder="Ví dụ: CUST-EVN" value={viewModel.context.customerKey || ''} styles={FORM_TEXT_FIELD_STYLES} onChange={(_event, value) => { viewModel.setContext({ customerKey: value || undefined }); forceUpdate(); }} />
      <Dropdown label="Khu vực" required selectedKey={viewModel.context.region || ''} options={REGION_OPTIONS} styles={FORM_DROPDOWN_STYLES} onChange={(_event, option) => { viewModel.setContext({ region: option?.key ? String(option.key) : undefined }); forceUpdate(); }} />
      <Dropdown label="Lĩnh vực" required placeholder={viewModel.isReferenceLoading ? 'Đang tải danh mục...' : 'Chọn lĩnh vực đang hoạt động'} selectedKey={viewModel.context.domainKey || undefined} options={viewModel.domainOptions.map((option) => ({ key: option.key, text: `${option.key} · ${option.text}` }))} disabled={viewModel.isReferenceLoading || Boolean(viewModel.referenceErrorMessage)} styles={FORM_DROPDOWN_STYLES} onChange={(_event, option) => { viewModel.setContext({ domainKey: option?.key ? String(option.key) : undefined, specializationKey: undefined }); forceUpdate(); }} />
      <Dropdown label="Chuyên môn" required placeholder={viewModel.context.domainKey ? 'Chọn chuyên môn đang hoạt động' : 'Chọn Lĩnh vực trước'} selectedKey={viewModel.context.specializationKey || undefined} options={viewModel.specializationTaxonomy.filter((option) => option.domainCode.toLocaleLowerCase() === (viewModel.context.domainKey || '').toLocaleLowerCase()).map((option) => ({ key: option.key, text: `${option.key} · ${option.text}` }))} disabled={viewModel.isReferenceLoading || Boolean(viewModel.referenceErrorMessage) || !viewModel.context.domainKey} styles={FORM_DROPDOWN_STYLES} onChange={(_event, option) => { viewModel.setContext({ specializationKey: option?.key ? String(option.key) : undefined }); forceUpdate(); }} />
      {!viewModel.canRunSimulation && (
        <MessageBar messageBarType={MessageBarType.info}>
          Chọn đủ Khu vực, Lĩnh vực và Chuyên môn để chạy mô phỏng định tuyến.
        </MessageBar>
      )}
      <TextField label="Mức cam kết dịch vụ" placeholder="Ví dụ: SLA-24H" value={viewModel.context.slaKey || ''} styles={FORM_TEXT_FIELD_STYLES} onChange={(_event, value) => { viewModel.setContext({ slaKey: value || undefined }); forceUpdate(); }} />
      <TextField label="Mức độ sự cố" placeholder="Ví dụ: High" value={viewModel.context.severity || ''} styles={FORM_TEXT_FIELD_STYLES} onChange={(_event, value) => { viewModel.setContext({ severity: value || undefined }); forceUpdate(); }} />
    </Stack>
  );

  const selectedPreset = viewModel.presets.find(preset => preset.key === viewModel.selectedPresetKey);
  const suggestedTeam = viewModel.result?.suggestedTeam;
  const rankedTeams = viewModel.result?.rankedTeams || [];
  const checkedContext = getContextEntries(viewModel.context);
  const isDefaultFallback = Boolean(suggestedTeam?.matchedScopes.some(scope => scope.scopeType === 'Default'));

  const rankedColumns: IColumn[] = [
    { key: 'rank', name: 'Hạng', minWidth: 44, maxWidth: 52, onRender: (_item, index) => <span>#{(index || 0) + 1}</span> },
    { key: 'teamCode', name: 'Mã nhóm', fieldName: 'teamCode', minWidth: 88, maxWidth: 110, onRender: (item: ITeamMatchScore) => <span style={{ fontWeight: 600, color: '#0078d4' }}>{item.teamCode}</span> },
    { key: 'teamName', name: 'Tên nhóm', fieldName: 'teamName', minWidth: 125, maxWidth: 180 },
    { key: 'totalScore', name: 'Tổng điểm', fieldName: 'totalScore', minWidth: 76, maxWidth: 88 },
    { key: 'highestPriority', name: 'Độ ưu tiên hiệu lực', fieldName: 'highestPriority', minWidth: 132, maxWidth: 150 },
    { key: 'matchReasons', name: 'Lý do khớp', minWidth: 210, onRender: (item: ITeamMatchScore) => renderMatchExplanation(item) },
  ];

  return (
    <Panel
      isOpen={isOpen}
      onDismiss={onDismiss}
      type={PanelType.custom}
      customWidth={isMaximized ? '96vw' : '880px'}
      className="routing-simulator-panel"
      isLightDismiss
      hasCloseButton={false}
      onRenderHeader={() => (
        <Stack horizontal horizontalAlign="space-between" verticalAlign="center" style={{ padding: '18px 24px', borderBottom: '1px solid #e2e8f0' }}>
          <Stack horizontal verticalAlign="center" tokens={{ childrenGap: 10 }}>
            <div style={{ width: 34, height: 34, borderRadius: 8, backgroundColor: '#eff6fc', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#0078d4' }}><Icon iconName="BranchMerge" /></div>
            <div>
              <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700, color: '#0f172a' }}>Mô phỏng Gợi ý Nhóm</h2>
              <span style={{ fontSize: 12, color: '#64748b' }}>Nhập dữ liệu mô phỏng; không đọc, phân công hay cập nhật Ticket.</span>
            </div>
          </Stack>
          <Stack horizontal tokens={{ childrenGap: 4 }}>
            <IconButton iconProps={{ iconName: isMaximized ? 'BackToWindow' : 'FullWidth' }} title={isMaximized ? 'Thu nhỏ' : 'Phóng to'} ariaLabel={isMaximized ? 'Thu nhỏ' : 'Phóng to'} onClick={() => setIsMaximized(value => !value)} />
            <IconButton iconProps={{ iconName: 'Cancel' }} title="Đóng" ariaLabel="Đóng" onClick={onDismiss} />
          </Stack>
        </Stack>
      )}
    >
      <style>{`
        .routing-simulator-panel .ms-Panel-main { width: ${isMaximized ? '96vw' : '540px'} !important; }
        .routing-result-card { border: 1px solid #dbeafe; border-radius: 8px; padding: 12px; background: #f8fbff; }

        /* Custom Modern Sleek Scrollbar */
        .routing-simulator-panel::-webkit-scrollbar,
        .routing-simulator-panel *::-webkit-scrollbar,
        .custom-scrollbar::-webkit-scrollbar,
        .custom-scrollbar *::-webkit-scrollbar {
          width: 6px !important;
          height: 6px !important;
        }
        .routing-simulator-panel::-webkit-scrollbar-button,
        .routing-simulator-panel *::-webkit-scrollbar-button,
        .custom-scrollbar::-webkit-scrollbar-button,
        .custom-scrollbar *::-webkit-scrollbar-button {
          display: none !important;
          width: 0 !important;
          height: 0 !important;
        }
        .routing-simulator-panel::-webkit-scrollbar-track,
        .routing-simulator-panel *::-webkit-scrollbar-track,
        .custom-scrollbar::-webkit-scrollbar-track,
        .custom-scrollbar *::-webkit-scrollbar-track {
          background: #f1f5f9 !important;
          border-radius: 4px !important;
        }
        .routing-simulator-panel::-webkit-scrollbar-thumb,
        .routing-simulator-panel *::-webkit-scrollbar-thumb,
        .custom-scrollbar::-webkit-scrollbar-thumb,
        .custom-scrollbar *::-webkit-scrollbar-thumb {
          background: #cbd5e1 !important;
          border-radius: 4px !important;
          transition: background 0.2s ease !important;
        }
        .routing-simulator-panel::-webkit-scrollbar-thumb:hover,
        .routing-simulator-panel *::-webkit-scrollbar-thumb:hover,
        .custom-scrollbar::-webkit-scrollbar-thumb:hover,
        .custom-scrollbar *::-webkit-scrollbar-thumb:hover {
          background: #0078d4 !important;
        }
        .routing-simulator-panel,
        .routing-simulator-panel *,
        .custom-scrollbar,
        .custom-scrollbar * {
          scrollbar-width: thin !important;
          scrollbar-color: #cbd5e1 #f1f5f9 !important;
        }

        @media (max-width: 768px) {
          .routing-simulator-panel .ms-Panel-main { width: 100% !important; }
          .routing-simulator-panel .routing-mode .ms-ChoiceField { display: block; margin: 0 0 10px; }
          .routing-simulator-panel .routing-actions { flex-direction: column; }
          .routing-simulator-panel .routing-actions .ms-Button { width: 100%; min-height: 44px; }
        }
      `}</style>

      <Stack tokens={{ childrenGap: 16 }} style={{ paddingTop: 12 }}>
        <div>
          <h4 style={{ margin: '0 0 8px', fontSize: 14, fontWeight: 600 }}>Cách mô phỏng</h4>
          <ChoiceGroup className="routing-mode" selectedKey={viewModel.simulationMode} options={MODE_OPTIONS} onChange={handleModeChange} />
        </div>

        {viewModel.simulationMode === 'singleScope' ? (
          <Stack tokens={{ childrenGap: 10 }}>
            <Dropdown
              label="Mẫu kiểm tra nhanh"
              placeholder="Chọn kịch bản hoặc quy tắc đang hoạt động"
              selectedKey={viewModel.selectedPresetKey}
              options={getPresetOptions(viewModel)}
              styles={FORM_DROPDOWN_STYLES}
              onChange={(_event, option) => {
                if (!option?.key) return;
                viewModel.applyPreset(String(option.key));
                forceUpdate();
              }}
            />
            {viewModel.isPresetLoading && <Spinner label="Đang tải mẫu kiểm tra" size={SpinnerSize.small} />}
            {viewModel.presetErrorMessage && <MessageBar messageBarType={MessageBarType.warning}>{viewModel.presetErrorMessage} Bạn vẫn có thể tự nhập quy tắc.</MessageBar>}
            {viewModel.referenceErrorMessage && <MessageBar messageBarType={MessageBarType.warning}> {viewModel.referenceErrorMessage} <DefaultButton text="Tải lại" onClick={() => { void viewModel.loadReferenceOptions().then(() => forceUpdate()); }} /> </MessageBar>}

            {selectedPreset?.summary && (
              <div className="routing-result-card" aria-label="Tóm tắt quy tắc đã chọn">
                <Stack tokens={{ childrenGap: 6 }}>
                  <span style={BADGE_STYLE}>Nhóm: {selectedPreset.summary.teamName || selectedPreset.summary.teamCode || selectedPreset.summary.teamId}</span>
                  <span style={BADGE_STYLE}>Loại phạm vi: {SCOPE_TYPE_LABELS[selectedPreset.summary.scopeType]}</span>
                  <span style={BADGE_STYLE}>Mã giá trị: {selectedPreset.summary.scopeValueKey}</span>
                  <span style={BADGE_STYLE}>Độ ưu tiên: {selectedPreset.summary.priority}</span>
                </Stack>
              </div>
            )}

            {viewModel.isManualSingleScope && (
              <>
                <Dropdown label="Loại phạm vi" selectedKey={viewModel.manualScopeType} options={MANUAL_SCOPE_OPTIONS} styles={FORM_DROPDOWN_STYLES} onChange={(_event, option) => { if (!option?.key) return; viewModel.setManualScopeType(option.key as ManualRoutingScopeType); forceUpdate(); }} />
                {renderManualScopeInput()}
              </>
            )}
          </Stack>
        ) : renderFullContextFields()}

        <Stack horizontal={!isMobile} className="routing-actions" tokens={{ childrenGap: 10 }}>
          <PrimaryButton text="Chạy mô phỏng" iconProps={{ iconName: 'Play' }} disabled={!viewModel.canRunSimulation || viewModel.isLoading} onClick={handleRunSimulation} styles={PRIMARY_BUTTON_STYLES} />
          <DefaultButton text="Làm mới" iconProps={{ iconName: 'Refresh' }} onClick={handleReset} styles={SECONDARY_BUTTON_STYLES} />
        </Stack>

        {viewModel.errorMessage && <MessageBar messageBarType={MessageBarType.error}>{viewModel.errorMessage}</MessageBar>}

        {viewModel.result && (
          <Stack tokens={{ childrenGap: 12 }}>
            <div>
              <h4 style={{ margin: '0 0 6px', fontSize: 14 }}>Ngữ cảnh đã kiểm tra</h4>
              {checkedContext.length ? (
                <Stack horizontal wrap tokens={{ childrenGap: 6 }}>
                  {checkedContext.map(field => <span key={field.label} style={BADGE_STYLE}>{field.label}: {field.value}</span>)}
                </Stack>
              ) : <span style={{ color: '#64748b', fontSize: 12 }}>Không có thuộc tính nào được nhập.</span>}
            </div>

            {viewModel.result.isConflict && <MessageBar messageBarType={MessageBarType.warning}>{viewModel.result.conflictReason || 'Có nhiều nhóm cùng mức ưu tiên. Cần điều phối và xác nhận thủ công.'}</MessageBar>}
            {viewModel.result.requiresManualDispatch && !viewModel.result.isConflict && !isDefaultFallback && <MessageBar messageBarType={MessageBarType.warning}>Kết quả này cần điều phối và xác nhận thủ công.</MessageBar>}
            {isDefaultFallback && <MessageBar messageBarType={MessageBarType.warning} styles={{ content: { alignItems: 'center' } }}>Không có quy tắc cụ thể phù hợp; hệ thống đang đề xuất Nhóm dự phòng và yêu cầu xác nhận thủ công.</MessageBar>}

            {suggestedTeam ? (
              <div className="routing-result-card">
                <h4 style={{ margin: '0 0 8px', fontSize: 14 }}>Nhóm được gợi ý</h4>
                <Stack tokens={{ childrenGap: 6 }}>
                  <div><strong>Mã nhóm:</strong> {suggestedTeam.teamCode}</div>
                  <div><strong>Tên nhóm:</strong> {suggestedTeam.teamName}</div>
                  <Stack horizontal wrap tokens={{ childrenGap: 6 }}>
                    <span style={BADGE_STYLE}>Độ ưu tiên hiệu lực: {suggestedTeam.highestPriority}</span>
                    <span style={BADGE_STYLE}>Tổng điểm: {suggestedTeam.totalScore}</span>
                    {suggestedTeam.eligibleMemberCount !== undefined && (
                      <span style={BADGE_STYLE}>Nhân sự đúng Chuyên môn: {suggestedTeam.eligibleMemberCount}</span>
                    )}
                  </Stack>
                  <div><strong>Lý do khớp:</strong> {renderMatchExplanation(suggestedTeam)}</div>
                </Stack>
              </div>
            ) : <MessageBar messageBarType={MessageBarType.warning} styles={{ content: { alignItems: 'center' } }}>Chưa có nhóm nào được gợi ý từ ngữ cảnh này.</MessageBar>}

            {rankedTeams.length > 0 && (
              <div>
                <h4 style={{ margin: '0 0 8px', fontSize: 14 }}>Xếp hạng nhóm phù hợp</h4>
                {isMobile ? (
                  <Stack tokens={{ childrenGap: 8 }}>
                    {rankedTeams.map((team, index) => (
                      <div className="routing-result-card" key={team.teamId}>
                        <strong>#{index + 1} · {team.teamCode}</strong>
                        <div>{team.teamName}</div>
                        <Stack horizontal wrap tokens={{ childrenGap: 6 }} style={{ marginTop: 6 }}>
                          <span style={BADGE_STYLE}>Tổng điểm: {team.totalScore}</span>
                          <span style={BADGE_STYLE}>Độ ưu tiên hiệu lực: {team.highestPriority}</span>
                          {team.eligibleMemberCount !== undefined && (
                            <span style={BADGE_STYLE}>Đúng Chuyên môn: {team.eligibleMemberCount}</span>
                          )}
                        </Stack>
                        <div style={{ marginTop: 6 }}><strong>Lý do khớp:</strong> {renderMatchExplanation(team)}</div>
                      </div>
                    ))}
                  </Stack>
                ) : (
                  <div className="custom-scrollbar" style={{ overflowX: 'auto', width: '100%', maxWidth: '100%', boxSizing: 'border-box', WebkitOverflowScrolling: 'touch' }}>
                    <DetailsList items={rankedTeams} columns={rankedColumns} layoutMode={DetailsListLayoutMode.justified} selectionMode={SelectionMode.none} />
                  </div>
                )}
              </div>
            )}
          </Stack>
        )}
      </Stack>
    </Panel>
  );
};
